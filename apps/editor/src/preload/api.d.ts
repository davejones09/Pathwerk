import type { Language, Orientation, Project } from '@pathwerk/core'

export interface RecentProject {
  path: string
  name: string
  openedAt: string
  /** Liegt das Projekt noch an dieser Stelle? */
  exists: boolean
}

export interface StartInfo {
  lastFolder: string | null
  /** Vorschlag, falls noch nie ein Ordner gewählt wurde (Benutzerordner) */
  homeFolder: string
  recent: RecentProject[]
}

export interface NewProjectRequest {
  parentDir: string
  name: string
  mainLanguage: Language
  languages: Language[]
  orientation: Orientation
}

export type ProjectErrorCode =
  | 'folder-exists'
  | 'not-a-project'
  | 'invalid'
  | 'too-new'
  | 'missing-migration'
  | 'backup-not-found'
  | 'write-failed'
  | 'unknown'

export type Result<T> = ({ ok: true } & T) | { ok: false; error: ProjectErrorCode }

export interface OpenedProject {
  dir: string
  project: Project
  migratedFrom: number | null
}

export interface ProjectsApi {
  startInfo(): Promise<StartInfo>
  chooseFolder(defaultPath?: string): Promise<string | null>
  freeSpace(path: string): Promise<number | null>
  previewDir(parentDir: string, name: string): Promise<string>
  create(request: NewProjectRequest): Promise<Result<OpenedProject>>
  /** Zeigt den Ordner-Dialog. `null` = abgebrochen. */
  openWithDialog(): Promise<Result<OpenedProject> | null>
  open(dir: string): Promise<Result<OpenedProject>>
  save(dir: string, project: Project): Promise<Result<{ project: Project }>>
  listBackups(dir: string): Promise<string[]>
  restoreBackup(dir: string, name: string): Promise<Result<OpenedProject>>
  removeRecent(path: string): Promise<void>
  showInFolder(dir: string): Promise<void>
}

export interface WindowApi {
  /** Sagt dem Fenster, ob es ungespeicherte Änderungen gibt (fürs Schließen). */
  setDirty(dirty: boolean): void
  /** Wird aufgerufen, wenn der Nutzer das Fenster mit ungespeicherten Änderungen schließen will. */
  onCloseRequested(callback: () => void): () => void
  /** Fenster jetzt wirklich schließen. */
  closeNow(): void
  setTitle(title: string): void
}

export interface PathwerkApi {
  platform: string
  versions: { electron: string; chrome: string; node: string }
  projects: ProjectsApi
  window: WindowApi
}

declare global {
  interface Window {
    pathwerk?: PathwerkApi
  }
}
