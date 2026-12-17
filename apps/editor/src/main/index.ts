import { join } from 'node:path'
import { app, BrowserWindow, shell } from 'electron'
import { AppStateStore } from './app-state'
import { guardClose, registerIpc } from './ipc'
import { registerMediaIpc, registerMediaScheme } from './media-ipc'
import { closeTestWindow, registerTestIpc } from './test-window'
import { APP_ICON } from './app-icon'

// Hintergrundfarbe vor dem ersten Zeichnen = dunkles Design (kein weißes Aufblitzen)
const DARK_BACKGROUND = '#16171A'

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    icon: APP_ICON,
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'Pathwerk',
    backgroundColor: DARK_BACKGROUND,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })

  // Davids Wunsch: Pathwerk startet immer bildschirmfüllend (maximiert, Taskleiste bleibt sichtbar)
  window.once('ready-to-show', () => {
    window.maximize()
    window.show()
  })
  guardClose(window)
  // Mit dem Editor schließt auch das Test-Fenster
  window.on('closed', () => closeTestWindow())

  // Links nach außen im normalen Browser öffnen, nie im Pathwerk-Fenster
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  // Automatische Tests: ohne Pathwerk-Intro starten
  const query = process.env['PATHWERK_USER_DATA'] ? '?intro=0' : ''
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(`${devServerUrl}${query}`)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'), {
      query: query ? { intro: '0' } : {},
    })
  }
  return window
}

// Eigenes Adress-Schema für die Medien-Vorschau (muss vor dem Start angemeldet werden)
registerMediaScheme()

// Für automatische Tests: eigener, leerer Daten-Ordner
const testUserData = process.env['PATHWERK_USER_DATA']
if (testUserData) app.setPath('userData', testUserData)

void app.whenReady().then(async () => {
  const appState = new AppStateStore(app.getPath('userData'))
  await appState.load()
  registerIpc(appState)
  registerMediaIpc()
  registerTestIpc()
  createMainWindow()
  app.on('activate', () => {
    // macOS: Fenster neu öffnen, wenn man auf das Dock-Symbol klickt
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
