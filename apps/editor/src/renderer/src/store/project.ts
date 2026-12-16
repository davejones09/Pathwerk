import {
  createAchievementFile,
  CommandHistory,
  addAsset,
  onProject,
  type Command,
  type Id,
  type MediaKind,
  type MediaRegistry,
  type Project,
  type ProjectData,
} from '@pathwerk/core'
import { create } from 'zustand'
import { useEditorUi } from './editor-ui'
import type {
  ImportErrorCode,
  ImportRequestItem,
  MediaEvent,
  OpenedProject,
  ProjectErrorCode,
} from '../../../preload/api'

export type SaveStatus = 'idle' | 'saving' | 'error'

export interface ImportJobState {
  jobId: string
  dir: string
  name: string
  kind: MediaKind
  percent: number
  status: 'waiting' | 'running' | 'done' | 'duplicate' | 'failed'
  error?: ImportErrorCode
  converted?: boolean
}

interface ProjectState {
  dir: string | null
  data: ProjectData | null
  /** Abkürzungen für data.project / data.media */
  project: Project | null
  media: MediaRegistry | null
  dirty: boolean
  canUndo: boolean
  canRedo: boolean
  undoLabelKey: string | null
  redoLabelKey: string | null
  saveStatus: SaveStatus
  saveError: ProjectErrorCode | null
  lastSavedAt: Date | null
  /** Medien, deren Datei beim letzten Speichern fehlte */
  missingMedia: string[]
  migratedFrom: number | null
  selectedAssetId: Id | null
  jobs: ImportJobState[]

  openSession(opened: OpenedProject): void
  closeSession(): void
  execute(command: Command<ProjectData> | null): void
  /** Automatische Folge-Änderung an den letzten Schritt anhängen (z. B. Texthöhe) */
  amend(command: Command<ProjectData> | null): void
  executeOnProject(command: Command<Project>): void
  undo(): void
  redo(): void
  save(): Promise<boolean>
  selectAsset(id: Id | null): void
  startImport(items: ImportRequestItem[], keepOriginals: boolean): Promise<void>
  handleMediaEvent(event: MediaEvent): void
  clearFinishedJobs(): void
}

// Der Verlauf gehört zum geöffneten Projekt und wird beim Öffnen/Schließen geleert
const history = new CommandHistory<ProjectData>()

function historyFlags(): Pick<
  ProjectState,
  'dirty' | 'canUndo' | 'canRedo' | 'undoLabelKey' | 'redoLabelKey'
> {
  return {
    dirty: history.isDirty,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undoLabelKey: history.undoLabelKey,
    redoLabelKey: history.redoLabelKey,
  }
}

function withData(data: ProjectData | null) {
  return { data, project: data?.project ?? null, media: data?.media ?? null }
}

function reportDirty(dirty: boolean): void {
  window.pathwerk?.window.setDirty(dirty)
}

export const useProject = create<ProjectState>()((set, get) => {
  /** Neuen Stand übernehmen; ein ausgewähltes Medium, das es nicht mehr gibt, wird abgewählt. */
  function apply(next: ProjectData): void {
    const selected = get().selectedAssetId
    const stillThere = selected && next.media.assets.some((a) => a.id === selected)
    set({ ...withData(next), ...historyFlags(), selectedAssetId: stillThere ? selected : null })
    reportDirty(history.isDirty)
  }

  function updateJob(jobId: string, change: Partial<ImportJobState>): void {
    set({ jobs: get().jobs.map((j) => (j.jobId === jobId ? { ...j, ...change } : j)) })
  }

  return {
    dir: null,
    ...withData(null),
    dirty: false,
    canUndo: false,
    canRedo: false,
    undoLabelKey: null,
    redoLabelKey: null,
    saveStatus: 'idle',
    saveError: null,
    lastSavedAt: null,
    missingMedia: [],
    migratedFrom: null,
    selectedAssetId: null,
    jobs: [],

    openSession({
      dir,
      project,
      media,
      pages,
      colors,
      flow,
      variables,
      calendar,
      nodes,
      rules,
      templates,
      styles,
      objectTypes,
      objects,
      characters,
      achievements,
      migratedFrom,
    }) {
      history.clear()
      useEditorUi.getState().reset()
      set({
        dir,
        ...withData({
          project,
          media,
          pages,
          colors,
          flow,
          variables,
          calendar,
          nodes,
          rules,
          templates,
          styles,
          objectTypes,
          objects,
          characters: characters ?? [],
          achievements: achievements ?? createAchievementFile(),
        }),
        migratedFrom,
        saveStatus: 'idle',
        saveError: null,
        lastSavedAt: null,
        missingMedia: [],
        selectedAssetId: null,
        jobs: get().jobs.filter((j) => j.dir === dir),
        ...historyFlags(),
      })
      reportDirty(false)
    },

    closeSession() {
      history.clear()
      useEditorUi.getState().reset()
      set({
        dir: null,
        ...withData(null),
        migratedFrom: null,
        selectedAssetId: null,
        ...historyFlags(),
      })
      reportDirty(false)
    },

    execute(command) {
      const { data } = get()
      if (!data || !command) return
      apply(history.execute(data, command))
    },

    amend(command) {
      const { data } = get()
      if (!data || !command) return
      apply(history.amend(data, command))
    },

    executeOnProject(command) {
      get().execute(onProject(command))
    },

    undo() {
      const { data } = get()
      if (data && history.canUndo) apply(history.undo(data))
    },

    redo() {
      const { data } = get()
      if (data && history.canRedo) apply(history.redo(data))
    },

    async save() {
      const { dir, data, saveStatus } = get()
      const api = window.pathwerk
      if (!dir || !data || !api || saveStatus === 'saving') return false
      set({ saveStatus: 'saving' })
      const result = await api.projects.save(dir, data)
      if (!result.ok) {
        set({ saveStatus: 'error', saveError: result.error })
        return false
      }
      // Wurde während des Speicherns weiter bearbeitet, bleibt der Stand „ungespeichert“
      const current = get().data
      if (current === data) history.markSaved()
      const next = current
        ? { ...current, project: { ...current.project, updatedAt: result.project.updatedAt } }
        : current
      set({
        ...withData(next),
        saveStatus: 'idle',
        saveError: null,
        lastSavedAt: new Date(),
        missingMedia: result.missingMedia,
        ...historyFlags(),
      })
      reportDirty(history.isDirty)
      return true
    },

    selectAsset(id) {
      set({ selectedAssetId: id })
      if (id) useEditorUi.getState().select([])
    },

    async startImport(items, keepOriginals) {
      const { dir, media } = get()
      const api = window.pathwerk?.media
      if (!dir || !media || !api || items.length === 0) return
      const jobs = await api.start(dir, items, {
        keepOriginals,
        knownHashes: media.assets.map((a) => a.hash),
      })
      set({
        jobs: [
          ...get().jobs,
          ...jobs.map((j) => ({ ...j, dir, percent: 0, status: 'waiting' as const })),
        ],
      })
    },

    handleMediaEvent(event) {
      const job = get().jobs.find((j) => j.jobId === event.jobId)
      if (event.type === 'progress') {
        updateJob(event.jobId, { status: 'running', percent: event.percent })
      } else if (event.type === 'done') {
        updateJob(event.jobId, { status: 'done', percent: 100, converted: event.converted })
        const { data, dir } = get()
        // Nur ins Projekt übernehmen, wenn es noch geöffnet ist
        if (data && job && job.dir === dir) get().execute(addAsset(data, event.asset))
      } else if (event.type === 'duplicate') {
        updateJob(event.jobId, { status: 'duplicate', percent: 100 })
      } else {
        updateJob(event.jobId, { status: 'failed', error: event.error })
      }
    },

    clearFinishedJobs() {
      set({ jobs: get().jobs.filter((j) => j.status === 'waiting' || j.status === 'running') })
    },
  }
})
