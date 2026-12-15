import { contextBridge } from 'electron'
import type { PathwerkApi } from './api'

// Nur ausgewählte, ungefährliche Infos an die Oberfläche weitergeben (kein Node-Zugriff)
const api: PathwerkApi = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? '',
  },
}

contextBridge.exposeInMainWorld('pathwerk', api)
