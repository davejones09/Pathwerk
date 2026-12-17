import { join } from 'node:path'
import { BrowserWindow, app, ipcMain, shell } from 'electron'
import type { ProjectData } from '@pathwerk/core'
import type { TestSession } from '../preload/api'
import { APP_ICON } from './app-icon'

/**
 * ▶ Testen läuft in einem eigenen Fenster. Der Editor schickt den aktuellen (auch ungespeicherten)
 * Stand; jede weitere Änderung im Editor wird ins Test-Fenster nachgereicht.
 */

let testWindow: BrowserWindow | null = null
let session: TestSession | null = null
let editorWindow: BrowserWindow | null = null

function createTestWindow(): BrowserWindow {
  const window = new BrowserWindow({
    icon: APP_ICON,
    width: 1280,
    height: 760,
    minWidth: 480,
    minHeight: 320,
    show: false,
    title: 'Pathwerk – Test',
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  // Automatische Tests: ohne Pathwerk-Intro vor dem Spiel
  const noIntro = Boolean(process.env['PATHWERK_USER_DATA'])
  if (!app.isPackaged && devServerUrl)
    void window.loadURL(`${devServerUrl}${noIntro ? '?intro=0' : ''}#test`)
  else
    void window.loadFile(join(__dirname, '../renderer/index.html'), {
      hash: 'test',
      query: noIntro ? { intro: '0' } : {},
    })

  window.on('closed', () => {
    testWindow = null
    if (editorWindow && !editorWindow.isDestroyed()) editorWindow.webContents.send('test:closed')
  })
  return window
}

export function closeTestWindow(): void {
  if (testWindow && !testWindow.isDestroyed()) testWindow.close()
}

export function registerTestIpc(): void {
  ipcMain.handle('test:open', (event, next: TestSession) => {
    editorWindow = BrowserWindow.fromWebContents(event.sender)
    session = next
    if (testWindow && !testWindow.isDestroyed()) {
      testWindow.webContents.send('test:restart', next)
      if (testWindow.isMinimized()) testWindow.restore()
      testWindow.focus()
      return
    }
    testWindow = createTestWindow()
  })

  ipcMain.handle('test:init', () => session)

  ipcMain.on('test:update', (_event, data: ProjectData) => {
    if (!session) return
    session = { ...session, data }
    if (testWindow && !testWindow.isDestroyed()) testWindow.webContents.send('test:data', data)
  })

  ipcMain.on('test:close', () => closeTestWindow())

  ipcMain.on('test:fullscreen', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    window?.setFullScreen(!window.isFullScreen())
  })
}
