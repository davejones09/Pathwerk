import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { MediaEvent, PathwerkApi } from './api'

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
    save: (dir, data) => ipcRenderer.invoke('projects:save', dir, data),
    listBackups: (dir) => ipcRenderer.invoke('projects:list-backups', dir),
    restoreBackup: (dir, name) => ipcRenderer.invoke('projects:restore-backup', dir, name),
    removeRecent: (path) => ipcRenderer.invoke('projects:remove-recent', path),
    showInFolder: (dir) => ipcRenderer.invoke('projects:show-in-folder', dir),
  },
  media: {
    pickFiles: () => ipcRenderer.invoke('media:pick-files'),
    inspect: (paths) => ipcRenderer.invoke('media:inspect', paths),
    pathForFile: (file) => webUtils.getPathForFile(file),
    start: (dir, items, options) => ipcRenderer.invoke('media:start', dir, items, options),
    onEvent: (callback) => {
      const listener = (_e: unknown, event: MediaEvent): void => callback(event)
      ipcRenderer.on('media:event', listener)
      return () => ipcRenderer.off('media:event', listener)
    },
    ffmpegStatus: () => ipcRenderer.invoke('media:ffmpeg-status'),
    previewUrl: (dir, id) => `pwmedia://asset/${id}?dir=${encodeURIComponent(dir)}`,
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
