import { contextBridge, ipcRenderer } from 'electron'
import type { PathwerkApi } from './api'

// Nur ausgewählte Funktionen an die Oberfläche weitergeben (kein direkter Node-Zugriff)
const api: PathwerkApi = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? '',
  },
  projects: {
    startInfo: () => ipcRenderer.invoke('projects:start-info'),
    chooseFolder: (defaultPath) => ipcRenderer.invoke('projects:choose-folder', defaultPath),
    freeSpace: (path) => ipcRenderer.invoke('projects:free-space', path),
    previewDir: (parentDir, name) => ipcRenderer.invoke('projects:preview-dir', parentDir, name),
    create: (request) => ipcRenderer.invoke('projects:create', request),
    openWithDialog: () => ipcRenderer.invoke('projects:open-dialog'),
    open: (dir) => ipcRenderer.invoke('projects:open', dir),
    save: (dir, project) => ipcRenderer.invoke('projects:save', dir, project),
    listBackups: (dir) => ipcRenderer.invoke('projects:list-backups', dir),
    restoreBackup: (dir, name) => ipcRenderer.invoke('projects:restore-backup', dir, name),
    removeRecent: (path) => ipcRenderer.invoke('projects:remove-recent', path),
    showInFolder: (dir) => ipcRenderer.invoke('projects:show-in-folder', dir),
  },
  window: {
    setDirty: (dirty) => ipcRenderer.send('window:set-dirty', dirty),
    onCloseRequested: (callback) => {
      const listener = (): void => callback()
      ipcRenderer.on('window:close-requested', listener)
      return () => ipcRenderer.off('window:close-requested', listener)
    },
    closeNow: () => ipcRenderer.send('window:close-now'),
    setTitle: (title) => ipcRenderer.send('window:set-title', title),
  },
}

contextBridge.exposeInMainWorld('pathwerk', api)
