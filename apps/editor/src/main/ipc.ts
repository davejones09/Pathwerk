import { homedir } from 'node:os'
import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { createMediaRegistry, createProject, type ProjectData } from '@pathwerk/core'
import type { NewProjectRequest, OpenedProject, ProjectErrorCode, Result } from '../preload/api'
import type { AppStateStore } from './app-state'
import { reconcileMedia, withMediaLock } from './media-files'
import { openedProjectDirs } from './media-ipc'
import {
  createProjectOnDisk,
  freeDiskSpace,
  listBackups,
  ProjectError,
  projectDirFor,
  readProject,
  restoreBackup,
  saveProject,
} from './project-store'

// Für automatische Oberflächen-Tests: Ordner-Dialoge werden übersprungen
const E2E_FOLDER = process.env['PATHWERK_E2E_FOLDER'] ?? null

function errorCode(error: unknown): ProjectErrorCode {
  if (error instanceof ProjectError) return error.code
  console.error(error)
  return 'unknown'
}

async function attempt<T extends object>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await work()) }
  } catch (error) {
    return { ok: false, error: errorCode(error) }
  }
}

async function pickFolder(event: IpcMainInvokeEvent, defaultPath?: string): Promise<string | null> {
  if (E2E_FOLDER) return E2E_FOLDER
  const window = BrowserWindow.fromWebContents(event.sender)
  const options: Electron.OpenDialogOptions = {
    properties: ['openDirectory', 'createDirectory'],
    ...(defaultPath ? { defaultPath } : {}),
  }
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options)
  return result.canceled ? null : (result.filePaths[0] ?? null)
}

export function registerIpc(appState: AppStateStore): void {
  async function opened(dir: string, loaded: Omit<OpenedProject, 'dir'>): Promise<OpenedProject> {
    await appState.addRecent(dir, loaded.project.name)
    openedProjectDirs.add(dir)
    return { dir, ...loaded }
  }

  ipcMain.handle('projects:start-info', async () => ({
    lastFolder: appState.lastFolder,
    homeFolder: homedir(),
    recent: await appState.recentWithStatus(),
  }))

  ipcMain.handle('projects:choose-folder', (event, defaultPath?: string) =>
    pickFolder(event, defaultPath),
  )

  ipcMain.handle('projects:free-space', (_e, path: string) => freeDiskSpace(path))

  ipcMain.handle('projects:preview-dir', (_e, parentDir: string, name: string) =>
    projectDirFor(parentDir, name),
  )

  ipcMain.handle('projects:create', (_e, req: NewProjectRequest) =>
    attempt(async () => {
      const project = createProject(req)
      const dir = await createProjectOnDisk(req.parentDir, project)
      await appState.setLastFolder(req.parentDir)
      return opened(dir, { project, media: createMediaRegistry(), pages: [], migratedFrom: null })
    }),
  )

  ipcMain.handle('projects:open-dialog', async (event) => {
    const dir = await pickFolder(event, appState.lastFolder ?? undefined)
    if (!dir) return null
    return attempt(async () => opened(dir, await readProject(dir)))
  })

  ipcMain.handle('projects:open', (_e, dir: string) =>
    attempt(async () => opened(dir, await readProject(dir))),
  )

  ipcMain.handle('projects:save', (_e, dir: string, data: ProjectData) =>
    attempt(async () => {
      let missingMedia: string[] = []
      const saved = await saveProject(dir, data, new Date(), async (media) => {
        // Mediendateien an ihren richtigen Platz bringen (umbenannt, verschoben, gelöscht)
        const result = await withMediaLock(dir, () => reconcileMedia(dir, media))
        missingMedia = result.missing
      })
      await appState.addRecent(dir, saved.name)
      return { project: saved, missingMedia }
    }),
  )

  ipcMain.handle('projects:list-backups', (_e, dir: string) => listBackups(dir))

  ipcMain.handle('projects:restore-backup', (_e, dir: string, name: string) =>
    attempt(async () => opened(dir, await restoreBackup(dir, name))),
  )

  ipcMain.handle('projects:remove-recent', (_e, path: string) => appState.removeRecent(path))

  ipcMain.handle('projects:show-in-folder', (_e, dir: string) => shell.openPath(dir))

  ipcMain.on('window:set-dirty', (event, dirty: boolean) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (dirty) dirtyWindows.add(window)
    else dirtyWindows.delete(window)
  })

  ipcMain.on('window:close-now', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    forceClose.add(window)
    window.close()
  })

  ipcMain.on('window:set-title', (event, title: string) => {
    BrowserWindow.fromWebContents(event.sender)?.setTitle(title)
  })
}

// Fenster: Schließen mit ungespeicherten Änderungen abfangen
const dirtyWindows = new WeakSet<BrowserWindow>()
const forceClose = new WeakSet<BrowserWindow>()

/** Fragt beim Schließen nach, wenn es ungespeicherte Änderungen gibt (der Dialog kommt von der Oberfläche). */
export function guardClose(window: BrowserWindow): void {
  window.on('close', (event) => {
    if (dirtyWindows.has(window) && !forceClose.has(window)) {
      event.preventDefault()
      window.webContents.send('window:close-requested')
    }
  })
}
