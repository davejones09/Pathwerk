import type { Command } from './commands'
import type { PageElement } from './elements'
import type { Id } from './ids'
import type { Page, PageBackground } from './pages'
import type { ProjectData } from './project-data'

/** Befehle für Seiten und Elemente. Alle lassen sich rückgängig machen (Grundregel 6). */

function mapPage(data: ProjectData, pageId: Id, change: (page: Page) => Page): ProjectData {
  return { ...data, pages: data.pages.map((p) => (p.id === pageId ? change(p) : p)) }
}

// ---------------------------------------------------------------------------
// Seiten
// ---------------------------------------------------------------------------

export function addPage(
  data: ProjectData,
  page: Page,
  index = data.pages.length,
): Command<ProjectData> {
  return {
    labelKey: 'commands.addPage',
    apply: (state) => {
      const pages = [...state.pages]
      pages.splice(Math.min(index, pages.length), 0, page)
      // Gibt es noch keine Startseite, wird die neue Seite automatisch Startseite
      const hasStart = state.pages.some((p) => p.id === state.project.startPageId)
      const project = hasStart ? state.project : { ...state.project, startPageId: page.id }
      return { ...state, project, pages }
    },
    revert: (state) => ({
      ...state,
      project:
        state.project.startPageId === page.id
          ? { ...state.project, startPageId: data.project.startPageId }
          : state.project,
      pages: state.pages.filter((p) => p.id !== page.id),
    }),
  }
}

export type PageChange = Partial<Pick<Page, 'name' | 'folder' | 'height'>> & {
  background?: Partial<PageBackground>
}

export function updatePage(
  data: ProjectData,
  pageId: Id,
  change: PageChange,
  labelKey = 'commands.updatePage',
): Command<ProjectData> | null {
  const before = data.pages.find((p) => p.id === pageId)
  if (!before) return null
  const after: Page = {
    ...before,
    ...(change.name !== undefined ? { name: change.name.trim() || before.name } : {}),
    ...(change.folder !== undefined ? { folder: change.folder.trim() } : {}),
    ...(change.height !== undefined ? { height: change.height } : {}),
    background: { ...before.background, ...change.background },
  }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return {
    labelKey,
    apply: (state) => mapPage(state, pageId, () => after),
    revert: (state) => mapPage(state, pageId, () => before),
  }
}

export function deletePage(data: ProjectData, pageId: Id): Command<ProjectData> | null {
  const index = data.pages.findIndex((p) => p.id === pageId)
  const page = data.pages[index]
  if (!page) return null
  return {
    labelKey: 'commands.deletePage',
    apply: (state) => ({ ...state, pages: state.pages.filter((p) => p.id !== pageId) }),
    revert: (state) => {
      const pages = [...state.pages]
      pages.splice(Math.min(index, pages.length), 0, page)
      return { ...state, pages }
    },
  }
}

/** Seite an eine neue Stelle der Liste schieben (optional in einen anderen Ordner). */
export function movePage(
  data: ProjectData,
  pageId: Id,
  toIndex: number,
  folder?: string,
): Command<ProjectData> | null {
  const from = data.pages.findIndex((p) => p.id === pageId)
  const page = data.pages[from]
  if (!page) return null
  const target = Math.max(0, Math.min(toIndex, data.pages.length - 1))
  const newFolder = folder ?? page.folder
  if (target === from && newFolder === page.folder) return null
  const move = (state: ProjectData, to: number, f: string): ProjectData => {
    const current = state.pages.find((p) => p.id === pageId)
    if (!current) return state
    const pages = state.pages.filter((p) => p.id !== pageId)
    pages.splice(to, 0, { ...current, folder: f })
    return { ...state, pages }
  }
  return {
    labelKey: 'commands.movePage',
    apply: (state) => move(state, target, newFolder),
    revert: (state) => move(state, from, page.folder),
  }
}

// ---------------------------------------------------------------------------
// Elemente
// ---------------------------------------------------------------------------

export function addElements(
  data: ProjectData,
  pageId: Id,
  elements: PageElement[],
  labelKey = 'commands.addElement',
): Command<ProjectData> | null {
  if (elements.length === 0 || !data.pages.some((p) => p.id === pageId)) return null
  const ids = new Set<string>(elements.map((e) => e.id))
  return {
    labelKey,
    apply: (state) =>
      mapPage(state, pageId, (p) => ({ ...p, elements: [...p.elements, ...elements] })),
    revert: (state) =>
      mapPage(state, pageId, (p) => ({ ...p, elements: p.elements.filter((e) => !ids.has(e.id)) })),
  }
}

/** Änderung an einem Element: alles außer ID und Art; `props` werden zusammengeführt. */
export type ElementChange = Partial<
  Pick<PageElement, 'name' | 'opacity' | 'hidden' | 'locked' | 'groupId' | 'visibleIf'>
> & {
  anchor?: Partial<PageElement['anchor']>
  frame?: Partial<PageElement['frame']>
  props?: Record<string, unknown>
}

export function applyElementChange(el: PageElement, change: ElementChange): PageElement {
  return {
    ...el,
    ...(change.name !== undefined ? { name: change.name } : {}),
    ...(change.opacity !== undefined ? { opacity: Math.max(0, Math.min(1, change.opacity)) } : {}),
    ...(change.hidden !== undefined ? { hidden: change.hidden } : {}),
    ...(change.locked !== undefined ? { locked: change.locked } : {}),
    ...(change.groupId !== undefined ? { groupId: change.groupId } : {}),
    ...(change.visibleIf !== undefined ? { visibleIf: change.visibleIf } : {}),
    anchor: { ...el.anchor, ...change.anchor },
    frame: { ...el.frame, ...change.frame },
    props: change.props ? { ...el.props, ...change.props } : el.props,
  }
}

/** Mehrere Elemente auf einmal ändern – z. B. nach dem Verschieben einer Auswahl. Ein einziger Rückgängig-Schritt. */
export function updateElements(
  data: ProjectData,
  pageId: Id,
  changes: { id: Id; change: ElementChange }[],
  labelKey = 'commands.updateElement',
): Command<ProjectData> | null {
  const page = data.pages.find((p) => p.id === pageId)
  if (!page) return null
  const before = new Map<string, PageElement>()
  const after = new Map<string, PageElement>()
  for (const { id, change } of changes) {
    const el = page.elements.find((e) => e.id === id)
    if (!el) continue
    const next = applyElementChange(el, change)
    if (JSON.stringify(next) === JSON.stringify(el)) continue
    before.set(id, el)
    after.set(id, next)
  }
  if (after.size === 0) return null
  const swap = (state: ProjectData, map: Map<string, PageElement>): ProjectData =>
    mapPage(state, pageId, (p) => ({ ...p, elements: p.elements.map((e) => map.get(e.id) ?? e) }))
  return {
    labelKey,
    apply: (state) => swap(state, after),
    revert: (state) => swap(state, before),
  }
}

export function deleteElements(
  data: ProjectData,
  pageId: Id,
  ids: Id[],
): Command<ProjectData> | null {
  const page = data.pages.find((p) => p.id === pageId)
  if (!page) return null
  const removed = page.elements
    .map((e, index) => ({ e, index }))
    .filter(({ e }) => ids.includes(e.id))
  if (removed.length === 0) return null
  const gone = new Set<string>(removed.map(({ e }) => e.id))
  return {
    labelKey: 'commands.deleteElement',
    apply: (state) =>
      mapPage(state, pageId, (p) => ({
        ...p,
        elements: p.elements.filter((e) => !gone.has(e.id)),
      })),
    revert: (state) =>
      mapPage(state, pageId, (p) => {
        const elements = [...p.elements]
        for (const { e, index } of removed) elements.splice(Math.min(index, elements.length), 0, e)
        return { ...p, elements }
      }),
  }
}

export type OrderMove = 'front' | 'back' | 'forward' | 'backward'

/** Neue Stapel-Reihenfolge berechnen (für Ebenen und „Nach vorne/hinten“). */
export function reorderIds(order: readonly Id[], selected: readonly Id[], move: OrderMove): Id[] {
  const sel = new Set(selected)
  const picked = order.filter((id) => sel.has(id))
  const rest = order.filter((id) => !sel.has(id))
  if (move === 'front') return [...rest, ...picked]
  if (move === 'back') return [...picked, ...rest]
  const result = [...order]
  if (move === 'forward') {
    for (let i = result.length - 2; i >= 0; i--) {
      if (sel.has(result[i]!) && !sel.has(result[i + 1]!))
        [result[i], result[i + 1]] = [result[i + 1]!, result[i]!]
    }
  } else {
    for (let i = 1; i < result.length; i++) {
      if (sel.has(result[i]!) && !sel.has(result[i - 1]!))
        [result[i], result[i - 1]] = [result[i - 1]!, result[i]!]
    }
  }
  return result
}

/** Elemente in eine neue Reihenfolge bringen (Liste aller IDs, hinten → vorne). */
export function setElementOrder(
  data: ProjectData,
  pageId: Id,
  order: Id[],
): Command<ProjectData> | null {
  const page = data.pages.find((p) => p.id === pageId)
  if (!page) return null
  const before = page.elements.map((e) => e.id)
  if (before.join() === order.join() || before.length !== order.length) return null
  const arrange = (state: ProjectData, ids: Id[]): ProjectData =>
    mapPage(state, pageId, (p) => {
      const byId = new Map<string, PageElement>(p.elements.map((e) => [e.id, e]))
      return {
        ...p,
        elements: ids.map((id) => byId.get(id)).filter((e): e is PageElement => e !== undefined),
      }
    })
  return {
    labelKey: 'commands.reorderElements',
    apply: (state) => arrange(state, order),
    revert: (state) => arrange(state, before),
  }
}
