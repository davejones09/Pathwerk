import type {
  CalendarFile,
  LogicNode,
  Rule,
  Template,
  StyleFile,
  ColorFile,
  FlowLayout,
  Id,
  VideoCut,
  Language,
  MediaAsset,
  MediaKind,
  MediaRegistry,
  Orientation,
  Page,
  Project,
  ProjectData,
  SourceKind,
  VariableFile,
  GameObject,
  Character,
  AchievementFile,
  ObjectType,
} from '@pathwerk/core'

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
  media: MediaRegistry
  pages: Page[]
  colors: ColorFile
  flow: FlowLayout
  variables: VariableFile
  calendar: CalendarFile
  nodes: LogicNode[]
  rules: Rule[]
  templates: Template[]
  styles: StyleFile
  objectTypes: ObjectType[]
  objects: GameObject[]
  characters: Character[]
  achievements: AchievementFile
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
  save(
    dir: string,
    data: ProjectData,
  ): Promise<Result<{ project: Project; missingMedia: string[] }>>
  listBackups(dir: string): Promise<string[]>
  restoreBackup(dir: string, name: string): Promise<Result<OpenedProject>>
  removeRecent(path: string): Promise<void>
  showInFolder(dir: string): Promise<void>
}

export interface PickedFile {
  path: string
  name: string
  bytes: number
  /** `null` = Dateiart wird nicht unterstützt */
  source: SourceKind | null
}

export interface ImportRequestItem {
  path: string
  kind: MediaKind
  category: string
  /** Etappe 5d: Video stabilisieren */
  stabilize?: boolean
  /** Etappe 5d: geschnittene Fassung eines vorhandenen Videos */
  fromAssetId?: Id
  cut?: VideoCut | null
  /** Name der neuen Datei (ohne Endung) */
  name?: string
}

export type ImportErrorCode = 'unsupported' | 'ffmpeg-missing' | 'convert-failed' | 'read-failed'

export type MediaEvent =
  | { type: 'progress'; jobId: string; percent: number }
  | { type: 'done'; jobId: string; asset: Omit<MediaAsset, 'file'>; converted: boolean }
  | { type: 'duplicate'; jobId: string; hash: string }
  | { type: 'failed'; jobId: string; error: ImportErrorCode }

export interface ImportJob {
  jobId: string
  path: string
  name: string
  kind: MediaKind
}

export interface FfmpegStatus {
  available: boolean
  videoEncoder: string | null
}

export interface MediaApi {
  /** Datei-Dialog: mehrere Medien auswählen */
  pickFiles(): Promise<PickedFile[]>
  /** Infos zu Dateien, die per Ziehen & Ablegen kamen */
  inspect(paths: string[]): Promise<PickedFile[]>
  /** Pfad einer hineingezogenen Datei */
  pathForFile(file: File): string
  start(
    dir: string,
    items: ImportRequestItem[],
    options: { keepOriginals: boolean; knownHashes: string[] },
  ): Promise<ImportJob[]>
  onEvent(callback: (event: MediaEvent) => void): () => void
  ffmpegStatus(): Promise<FfmpegStatus>
  /** Adresse für die Vorschau im Editor */
  previewUrl(dir: string, id: string): string
}

export interface TestSession {
  dir: string
  data: ProjectData
  /** Ab welcher Seite getestet wird – `null` = ab Spielstart */
  startPageId: Id | null
}

export interface TestApi {
  /** Test-Fenster öffnen (oder neu starten, falls schon offen) */
  open(session: TestSession): Promise<void>
  /** Aktuellen Stand aus dem Editor nachreichen */
  update(data: ProjectData): void
  /** Im Test-Fenster: Anfangsdaten holen */
  init(): Promise<TestSession | null>
  onData(callback: (data: ProjectData) => void): () => void
  onRestart(callback: (session: TestSession) => void): () => void
  /** Im Editor: Test-Fenster wurde geschlossen */
  onClosed(callback: () => void): () => void
  close(): void
  toggleFullscreen(): void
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
  media: MediaApi
  test: TestApi
  window: WindowApi
}

declare global {
  interface Window {
    pathwerk?: PathwerkApi
  }
}
