import type { Command } from './commands'
import type { PageElement } from './elements'
import { FORMAT_VERSIONS } from './format'
import { migrateFile, PAGE_MIGRATIONS } from './migrations'
import { createId, isId, type Id } from './ids'
import { validateBoard, type Page } from './pages'
import type { ProjectData } from './project-data'
import { defaultPageMusic } from './music'

/**
 * Etappe 4½: Layout-Vorlagen – wie der Folienmaster in PowerPoint.
 *
 * Eine Vorlage hat Hintergrund und Elemente (z. B. Statusleiste, Logo). Bekommt eine Seite eine Vorlage,
 * werden die Elemente als **gesperrte Kopien** auf die Seite gelegt (`fromTemplate`). Solange eine Kopie
 * nicht auf der Seite geändert wurde, folgt sie der Vorlage: Jede Änderung an der Vorlage wird sofort auf
 * alle Seiten übertragen. Ändert man eine Kopie auf der Seite (nach dem Entsperren), gilt das nur dort
 * (`detached`). Ziele von Buttons legt jede Seite selbst fest – die Vorlage gibt nur das Aussehen vor.
 *
 * Weil die Kopien echte Seiten-Elemente sind, brauchen Player, Ablauf und Prüfen nichts Besonderes.
 */

export const TEMPLATES_FOLDER = 'vorlagen'

/** Eine Vorlage hat dieselbe Form wie eine Seite (so kann der Editor sie gleich bearbeiten). */
export interface Template extends Page {
  /** Neue Seiten bekommen automatisch diese Vorlage (höchstens eine pro Projekt) */
  isDefault: boolean
}

export function isTemplateId(id: string | null | undefined): boolean {
  return isId(id, 'template')
}

export function createTemplate(name: string): Template {
  return {
    formatVersion: FORMAT_VERSIONS.template,
    id: createId('template'),
    name: name.trim(),
    folder: '',
    background: { color: '#202227', assetId: null, fit: 'cover' },
    elements: [],
    alternateLayout: null,
    height: null,
    templateId: null,
    backgroundLinked: false,
    music: defaultPageMusic(),
    isDefault: false,
  }
}

/** Seitenformat, auf dem die Vorlagen eingeführt wurden (Etappe 4½) */
const TEMPLATE_BASE_PAGE_FORMAT = 8

/**
 * Vorlagen enthalten Elemente wie Seiten. Damit sie nach Änderungen am Seitenformat (neue
 * Element-Felder) gültig bleiben, merkt sich jede Vorlage `pageFormat` und durchläuft beim Öffnen
 * dieselben Migrationen wie Seiten.
 */
export function migrateTemplate(raw: Record<string, unknown>): Record<string, unknown> {
  const from = typeof raw['pageFormat'] === 'number' ? raw['pageFormat'] : TEMPLATE_BASE_PAGE_FORMAT
  if (from >= FORMAT_VERSIONS.page) return { ...raw, pageFormat: FORMAT_VERSIONS.page }
  const result = migrateFile({ ...raw, formatVersion: from }, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
  if (!result.ok) return raw
  return { ...result.data, formatVersion: raw['formatVersion'], pageFormat: FORMAT_VERSIONS.page }
}

export function validateTemplate(data: unknown): string[] {
  const errors = validateBoard(data, 'template', FORMAT_VERSIONS.template)
  if (errors[0] === 'not-an-object') return errors
  const t = data as Record<string, unknown>
  if (typeof t['isDefault'] !== 'boolean') errors.push('isDefault')
  if (t['templateId'] !== null) errors.push('templateId')
  return errors
}

// ---------------------------------------------------------------------------
// Seiten und Vorlagen gemeinsam ansprechen („Zeichenflächen“)
// ---------------------------------------------------------------------------

/** Seite oder Vorlage mit dieser ID */
export function findBoard(data: Pick<ProjectData, 'pages' | 'templates'>, id: Id | null) {
  if (!id) return undefined
  return isTemplateId(id)
    ? (data.templates ?? []).find((t) => t.id === id)
    : data.pages.find((p) => p.id === id)
}

/** Seite oder Vorlage ändern */
export function mapBoard(data: ProjectData, id: Id, change: (board: Page) => Page): ProjectData {
  if (isTemplateId(id)) {
    return {
      ...data,
      templates: data.templates.map((t) => (t.id === id ? (change(t) as Template) : t)),
    }
  }
  return { ...data, pages: data.pages.map((p) => (p.id === id ? change(p) : p)) }
}

export function defaultTemplate(data: Pick<ProjectData, 'templates'>): Template | undefined {
  return (data.templates ?? []).find((t) => t.isDefault)
}

// ---------------------------------------------------------------------------
// Abgleich Vorlage → Seiten
// ---------------------------------------------------------------------------

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/**
 * Kopie eines Vorlagen-Elements für eine Seite. Seiteneigenes (ID, Schloss, Ziel) bleibt.
 * „Ausgeblendet“ folgt der Vorlage, solange es auf der Seite nicht anders eingestellt wurde
 * (`previous` = Stand des Vorlagen-Elements vor der Änderung).
 */
export function linkedCopy(
  source: PageElement,
  existing?: PageElement,
  previous?: PageElement,
): PageElement {
  const copy = clone(source)
  const props: Record<string, unknown> = { ...copy.props }
  if ('target' in props) props['target'] = existing ? (existing.props['target'] ?? null) : null
  return {
    ...copy,
    id: existing?.id ?? createId('element'),
    locked: existing ? existing.locked : true,
    hidden:
      existing && (!previous || existing.hidden !== previous.hidden)
        ? existing.hidden
        : copy.hidden,
    fromTemplate: { id: source.id, detached: false },
    props,
  }
}

const isLinked = (el: PageElement): boolean => !!el.fromTemplate && !el.fromTemplate.detached

/** Eine Seite an den neuen Stand ihrer Vorlage anpassen. `after = null` = Vorlage gelöscht. */
export function syncPageWithTemplate(
  page: Page,
  before: Template | undefined,
  after: Template | undefined,
): Page {
  const templateId = before?.id ?? after?.id
  if (!templateId || page.templateId !== templateId) return page

  if (!after) {
    // Vorlage gelöscht: unveränderte Kopien verschwinden, geänderte bleiben als normale Elemente
    return {
      ...page,
      templateId: null,
      backgroundLinked: false,
      elements: page.elements
        .filter((el) => !isLinked(el))
        .map((el) => (el.fromTemplate ? { ...el, fromTemplate: null } : el)),
    }
  }

  const source = new Map(after.elements.map((el) => [el.id, el]))
  const previous = new Map((before?.elements ?? []).map((el) => [el.id, el]))
  const hadBefore = new Set(previous.keys())
  const present = new Set(page.elements.map((el) => el.fromTemplate?.id).filter(Boolean))

  // 1. Bestehende Kopien aktualisieren bzw. entfernen
  let elements: PageElement[] = []
  for (const el of page.elements) {
    if (!el.fromTemplate) {
      elements.push(el)
      continue
    }
    const src = source.get(el.fromTemplate.id)
    if (el.fromTemplate.detached) elements.push(src ? el : { ...el, fromTemplate: null })
    else if (src) elements.push(linkedCopy(src, el, previous.get(el.fromTemplate.id)))
  }

  // 2. Reihenfolge der unveränderten Kopien wie in der Vorlage (sie behalten ihre Plätze im Stapel)
  const order = new Map(after.elements.map((el, i) => [el.id, i]))
  const slots = elements.map((el, i) => (isLinked(el) ? i : -1)).filter((i) => i >= 0)
  const sorted = slots
    .map((i) => elements[i]!)
    .sort((a, b) => order.get(a.fromTemplate!.id)! - order.get(b.fromTemplate!.id)!)
  slots.forEach((slot, n) => (elements[slot] = sorted[n]!))

  // 3. Neue Vorlagen-Elemente einfügen – hinter die letzte Kopie (sonst ganz nach hinten)
  const added = after.elements.filter((el) => !hadBefore.has(el.id) && !present.has(el.id))
  if (added.length > 0) {
    let last = -1
    elements.forEach((el, i) => {
      if (el.fromTemplate) last = i
    })
    elements = [
      ...elements.slice(0, last + 1),
      ...added.map((el) => linkedCopy(el)),
      ...elements.slice(last + 1),
    ]
  }

  return {
    ...page,
    background: page.backgroundLinked ? clone(after.background) : page.background,
    elements,
  }
}

/** Vorlage einer Seite wechseln (oder entfernen). Alte unveränderte Kopien gehen, neue kommen dazu. */
export function applyTemplateToPage(page: Page, template: Template | undefined | null): Page {
  const elements = page.elements
    .filter((el) => !isLinked(el))
    .map((el) => (el.fromTemplate ? { ...el, fromTemplate: null } : el))
  if (!template) return { ...page, templateId: null, backgroundLinked: false, elements }
  return {
    ...page,
    templateId: template.id,
    backgroundLinked: true,
    background: clone(template.background),
    elements: [...template.elements.map((el) => linkedCopy(el)), ...elements],
  }
}

// ---------------------------------------------------------------------------
// Befehle (Grundregel 6) – immer als Vorher/Nachher-Stand, damit Rückgängig exakt ist
// ---------------------------------------------------------------------------

/** Befehl, der Seiten und Vorlagen auf einen vorher berechneten Stand setzt. */
export function boardsCommand(
  labelKey: string,
  before: ProjectData,
  after: ProjectData,
): Command<ProjectData> {
  return {
    labelKey,
    apply: (state) => ({ ...state, pages: after.pages, templates: after.templates }),
    revert: (state) => ({ ...state, pages: before.pages, templates: before.templates }),
  }
}

/** Alle Seiten mit dieser Vorlage an deren neuen Stand anpassen. */
export function syncTemplate(before: ProjectData, after: ProjectData, templateId: Id): ProjectData {
  const old = before.templates.find((t) => t.id === templateId)
  const next = after.templates.find((t) => t.id === templateId)
  return { ...after, pages: after.pages.map((p) => syncPageWithTemplate(p, old, next)) }
}

/**
 * Ein Befehl, der eine Vorlage ändert (z. B. Element verschieben), wird hiermit zu einem Befehl,
 * der die Änderung gleich auf alle Seiten mit dieser Vorlage überträgt – ein Rückgängig-Schritt.
 */
export function withTemplateSync(
  data: ProjectData,
  boardId: Id,
  command: Command<ProjectData> | null,
): Command<ProjectData> | null {
  if (!command || !isTemplateId(boardId)) return command
  const after = syncTemplate(data, command.apply(data), boardId)
  return boardsCommand(command.labelKey, data, after)
}

export function addTemplate(data: ProjectData, template: Template): Command<ProjectData> {
  const first = data.templates.length === 0
  const added = first ? { ...template, isDefault: true } : template
  return boardsCommand('commands.addTemplate', data, {
    ...data,
    templates: [...data.templates, added],
  })
}

export function updateTemplate(
  data: ProjectData,
  id: Id,
  change: { name?: string; isDefault?: boolean },
): Command<ProjectData> | null {
  const before = data.templates.find((t) => t.id === id)
  if (!before) return null
  const name = change.name !== undefined ? change.name.trim() || before.name : before.name
  const isDefault = change.isDefault ?? before.isDefault
  if (name === before.name && isDefault === before.isDefault) return null
  const templates = data.templates.map((t) =>
    t.id === id
      ? { ...t, name, isDefault }
      : isDefault && change.isDefault
        ? { ...t, isDefault: false }
        : t,
  )
  return boardsCommand('commands.updateTemplate', data, { ...data, templates })
}

export function removeTemplate(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.templates.some((t) => t.id === id)) return null
  const after = syncTemplate(
    data,
    { ...data, templates: data.templates.filter((t) => t.id !== id) },
    id,
  )
  return boardsCommand('commands.removeTemplate', data, after)
}

export function moveTemplate(
  data: ProjectData,
  id: Id,
  toIndex: number,
): Command<ProjectData> | null {
  const from = data.templates.findIndex((t) => t.id === id)
  if (from < 0) return null
  const to = Math.max(0, Math.min(toIndex, data.templates.length - 1))
  if (to === from) return null
  const templates = [...data.templates]
  const [moved] = templates.splice(from, 1)
  templates.splice(to, 0, moved!)
  return boardsCommand('commands.moveTemplate', data, { ...data, templates })
}

/** Einer Seite eine Vorlage geben, sie wechseln oder entfernen (`templateId = null`). */
export function setPageTemplate(
  data: ProjectData,
  pageId: Id,
  templateId: Id | null,
): Command<ProjectData> | null {
  const page = data.pages.find((p) => p.id === pageId)
  if (!page || page.templateId === templateId) return null
  const template = templateId ? data.templates.find((t) => t.id === templateId) : null
  if (templateId && !template) return null
  const next = applyTemplateToPage(page, template)
  return boardsCommand('commands.setPageTemplate', data, {
    ...data,
    pages: data.pages.map((p) => (p.id === pageId ? next : p)),
  })
}

/** Kopien wieder genau wie in der Vorlage machen (sie folgen ihr dann wieder). */
export function resetToTemplate(
  data: ProjectData,
  pageId: Id,
  elementIds: Id[],
): Command<ProjectData> | null {
  const page = data.pages.find((p) => p.id === pageId)
  const template = page?.templateId ? data.templates.find((t) => t.id === page.templateId) : null
  if (!page || !template) return null
  let changed = false
  const elements = page.elements.map((el) => {
    if (!elementIds.includes(el.id) || !el.fromTemplate) return el
    const src = template.elements.find((t) => t.id === el.fromTemplate!.id)
    if (!src) return el
    const next = { ...linkedCopy(src, el), locked: true, hidden: src.hidden }
    if (JSON.stringify(next) !== JSON.stringify(el)) changed = true
    return next
  })
  if (!changed) return null
  return boardsCommand('commands.resetToTemplate', data, {
    ...data,
    pages: data.pages.map((p) => (p.id === pageId ? { ...p, elements } : p)),
  })
}

/** Hintergrund der Seite wieder aus der Vorlage nehmen. */
export function resetBackgroundToTemplate(
  data: ProjectData,
  pageId: Id,
): Command<ProjectData> | null {
  const page = data.pages.find((p) => p.id === pageId)
  const template = page?.templateId ? data.templates.find((t) => t.id === page.templateId) : null
  if (!page || !template || page.backgroundLinked) return null
  const next: Page = { ...page, backgroundLinked: true, background: clone(template.background) }
  return boardsCommand('commands.resetToTemplate', data, {
    ...data,
    pages: data.pages.map((p) => (p.id === pageId ? next : p)),
  })
}

/** Auf wie vielen Seiten wird die Vorlage benutzt? */
export function pagesUsingTemplate(data: Pick<ProjectData, 'pages'>, templateId: Id): Page[] {
  return data.pages.filter((p) => p.templateId === templateId)
}
