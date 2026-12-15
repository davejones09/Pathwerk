import { CommandHistory, type Command, type Project } from '@pathwerk/core'
import { create } from 'zustand'
import type { OpenedProject, ProjectErrorCode } from '../../../preload/api'

export type SaveStatus = 'idle' | 'saving' | 'error'

interface ProjectState {
  dir: string | null
  project: Project | null
  dirty: boolean
  canUndo: boolean
  canRedo: boolean
  undoLabelKey: string | null
  redoLabelKey: string | null
  saveStatus: SaveStatus
  saveError: ProjectErrorCode | null
  lastSavedAt: Date | null
  /** Hinweis nach dem Öffnen, z. B. „Projekt wurde auf das neue Format umgestellt“ */
  migratedFrom: number | null

  openSession(opened: OpenedProject): void
  closeSession(): void
  execute(command: Command<Project>): void
  undo(): void
  redo(): void
  save(): Promise<boolean>
}

// Der Verlauf gehört zum geöffneten Projekt und wird beim Öffnen/Schließen geleert
const history = new CommandHistory<Project>()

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

function reportDirty(dirty: boolean): void {
  window.pathwerk?.window.setDirty(dirty)
}

export const useProject = create<ProjectState>()((set, get) => ({
  dir: null,
  project: null,
  dirty: false,
  canUndo: false,
  canRedo: false,
  undoLabelKey: null,
  redoLabelKey: null,
  saveStatus: 'idle',
  saveError: null,
  lastSavedAt: null,
  migratedFrom: null,

  openSession({ dir, project, migratedFrom }) {
    history.clear()
    set({
      dir,
      project,
      migratedFrom,
      saveStatus: 'idle',
      saveError: null,
      lastSavedAt: null,
      ...historyFlags(),
    })
    reportDirty(false)
  },

  closeSession() {
    history.clear()
    set({ dir: null, project: null, migratedFrom: null, ...historyFlags() })
    reportDirty(false)
  },

  execute(command) {
    const { project } = get()
    if (!project) return
    set({ project: history.execute(project, command), ...historyFlags() })
    reportDirty(history.isDirty)
  },

  undo() {
    const { project } = get()
    if (!project || !history.canUndo) return
    set({ project: history.undo(project), ...historyFlags() })
    reportDirty(history.isDirty)
  },

  redo() {
    const { project } = get()
    if (!project || !history.canRedo) return
    set({ project: history.redo(project), ...historyFlags() })
    reportDirty(history.isDirty)
  },

  async save() {
    const { dir, project, saveStatus } = get()
    const api = window.pathwerk
    if (!dir || !project || !api || saveStatus === 'saving') return false
    set({ saveStatus: 'saving' })
    const result = await api.projects.save(dir, project)
    if (!result.ok) {
      set({ saveStatus: 'error', saveError: result.error })
      return false
    }
    // Nur den Zeitstempel übernehmen – falls während des Speicherns weiter bearbeitet wurde
    const current = get().project
    if (current === project) history.markSaved()
    set({
      project: current ? { ...current, updatedAt: result.project.updatedAt } : current,
      saveStatus: 'idle',
      saveError: null,
      lastSavedAt: new Date(),
      ...historyFlags(),
    })
    reportDirty(history.isDirty)
    return true
  },
}))
