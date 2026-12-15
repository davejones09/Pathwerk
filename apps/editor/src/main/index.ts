import { join } from 'node:path'
import { app, BrowserWindow, shell } from 'electron'

// Hintergrundfarbe vor dem ersten Zeichnen = dunkles Design (kein weißes Aufblitzen)
const DARK_BACKGROUND = '#16171A'

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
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

  window.once('ready-to-show', () => window.show())

  // Links nach außen im normalen Browser öffnen, nie im Pathwerk-Fenster
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return window
}

void app.whenReady().then(() => {
  createMainWindow()
  app.on('activate', () => {
    // macOS: Fenster neu öffnen, wenn man auf das Dock-Symbol klickt
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
