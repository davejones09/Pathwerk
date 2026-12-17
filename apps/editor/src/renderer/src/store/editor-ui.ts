import type { ButtonState, Id, Language, PageElement } from '@pathwerk/core'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type BottomTab =
  'media' | 'variables' | 'objects' | 'characters' | 'achievements' | 'calendar' | 'rules'

/** Zustand der Bearbeitung, der nicht ins Projekt gespeichert wird (aktuelle Seite, Auswahl, Ansicht). */
interface EditorUiState {
  currentPageId: Id | null
  selectedIds: Id[]
  /** Ausgewählter Logik-Kasten im Ablauf (zeigt seine Eigenschaften rechts) */
  selectedNodeId: Id | null
  /** Element, dessen Text gerade direkt auf der Seite bearbeitet wird */
  editingTextId: Id | null
  /** Sprache, in der die Seite angezeigt und bearbeitet wird – `null` = Hauptsprache des Projekts */
  contentLanguage: Language | null
  zoom: number
  pan: { x: number; y: number }
  /** Wird beim nächsten Zeichnen auf „Einpassen“ gesetzt */
  fitRequest: number
  clipboard: PageElement[]
  collapsedFolders: string[]
  rightTab: 'properties' | 'project'
  /** Welcher Button-Zustand auf der Arbeitsfläche gezeigt wird (nur Ansicht) */
  buttonPreview: Record<string, ButtonState>
  previewOpen: boolean
  /** Bildschirmformat, mit dem die Vorschau öffnet */
  previewScreen: string
  /** Reiter unten (Medien, Variablen, Kalender, Regeln …) */
  bottomTab: BottomTab
  /** Eintrag, zu dem gesprungen werden soll (Regel oder Ereignis) */
  focus: { kind: 'rule' | 'event' | 'object' | 'achievement'; id: Id } | null
  /** Wert, dessen Verwendung gerade hervorgehoben wird (z. B. aus der Variablenliste) */
  highlightName: string | null
  /** Bereich, der zuletzt angeklickt wurde – Tastenkürzel wirken nur dort */
  activeArea: 'canvas' | 'flow'
  /** Kapitel (Tab), das im Ablauf gerade angezeigt wird – `null` = erstes */
  flowTab: string | null
  // Gemerkte Vorlieben
  /** Mitte: nur Seite, nur Ablauf oder beides nebeneinander */
  centerMode: 'page' | 'flow' | 'split'
  showGrid: boolean
  snap: boolean
  gridSize: number

  setPage(id: Id | null): void
  select(ids: Id[]): void
  selectNode(id: Id | null): void
  setEditingText(id: Id | null): void
  setContentLanguage(lang: Language | null): void
  setView(zoom: number, pan: { x: number; y: number }): void
  requestFit(): void
  setClipboard(elements: PageElement[]): void
  toggleFolder(folder: string): void
  setRightTab(tab: 'properties' | 'project'): void
  setButtonPreview(id: Id, state: ButtonState): void
  setPreviewOpen(open: boolean, screen?: string): void
  setActiveArea(area: 'canvas' | 'flow'): void
  setBottomTab(tab: BottomTab): void
  setFocus(focus: { kind: 'rule' | 'event' | 'object' | 'achievement'; id: Id } | null): void
  setHighlightName(name: string | null): void
  setFlowTab(tab: string | null): void
  setCenterMode(mode: 'page' | 'flow' | 'split'): void
  setGrid(change: Partial<Pick<EditorUiState, 'showGrid' | 'snap' | 'gridSize'>>): void
  reset(): void
}

export const ZOOM_MIN = 0.05
export const ZOOM_MAX = 4

export const useEditorUi = create<EditorUiState>()(
  persist(
    (set) => ({
      currentPageId: null,
      selectedIds: [],
      selectedNodeId: null,
      editingTextId: null,
      contentLanguage: null,
      zoom: 0.5,
      pan: { x: 0, y: 0 },
      fitRequest: 0,
      clipboard: [],
      collapsedFolders: [],
      rightTab: 'properties',
      buttonPreview: {},
      previewOpen: false,
      previewScreen: 'board',
      activeArea: 'canvas',
      bottomTab: 'media',
      focus: null,
      highlightName: null,
      flowTab: null,
      centerMode: 'page',
      showGrid: false,
      snap: true,
      gridSize: 40,

      setPage: (id) =>
        set({ currentPageId: id, selectedIds: [], selectedNodeId: null, editingTextId: null }),
      select: (ids) =>
        set({
          selectedIds: ids,
          selectedNodeId: null,
          editingTextId: null,
          rightTab: 'properties',
        }),
      selectNode: (id) =>
        set({ selectedNodeId: id, selectedIds: [], editingTextId: null, rightTab: 'properties' }),
      setEditingText: (id) => set({ editingTextId: id }),
      setContentLanguage: (lang) => set({ contentLanguage: lang }),
      setView: (zoom, pan) => set({ zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)), pan }),
      requestFit: () => set((s) => ({ fitRequest: s.fitRequest + 1 })),
      setClipboard: (elements) => set({ clipboard: elements }),
      toggleFolder: (folder) =>
        set((s) => ({
          collapsedFolders: s.collapsedFolders.includes(folder)
            ? s.collapsedFolders.filter((f) => f !== folder)
            : [...s.collapsedFolders, folder],
        })),
      setRightTab: (tab) => set({ rightTab: tab }),
      setButtonPreview: (id, state) =>
        set((s) => ({ buttonPreview: { ...s.buttonPreview, [id]: state } })),
      setPreviewOpen: (open, screen) =>
        set((s) => ({ previewOpen: open, previewScreen: screen ?? s.previewScreen })),
      setActiveArea: (area) => set({ activeArea: area }),
      setBottomTab: (tab) => set({ bottomTab: tab }),
      setFocus: (focus) => set({ focus }),
      setHighlightName: (name) => set({ highlightName: name }),
      setFlowTab: (tab) => set({ flowTab: tab }),
      setCenterMode: (mode) =>
        set({ centerMode: mode, activeArea: mode === 'flow' ? 'flow' : 'canvas' }),
      setGrid: (change) => set(change),
      reset: () =>
        set((s) => ({
          currentPageId: null,
          selectedIds: [],
          selectedNodeId: null,
          editingTextId: null,
          contentLanguage: null,
          fitRequest: s.fitRequest + 1,
          collapsedFolders: [],
          rightTab: 'properties',
          buttonPreview: {},
          previewOpen: false,
          focus: null,
          highlightName: null,
          flowTab: null,
        })),
    }),
    {
      name: 'pathwerk.editor',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (s) => ({
        showGrid: s.showGrid,
        snap: s.snap,
        gridSize: s.gridSize,
        centerMode: s.centerMode,
      }),
    },
  ),
)
