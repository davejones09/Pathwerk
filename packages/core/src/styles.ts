import type { Command } from './commands'
import { getElementType, type PageElement } from './elements'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { createId, isId, type Id } from './ids'
import type { Page } from './pages'
import type { ProjectData } from './project-data'
import type { Template } from './templates'

/**
 * Etappe 4½: Button- und Text-Stile – wie Formatvorlagen in Word.
 *
 * Ein Stil speichert das Aussehen (Schrift, Farben, Rahmen …). Elemente mit diesem Stil übernehmen die
 * Werte. Ändert man den Stil, ändern sich alle Elemente mit. Ändert man an einem Element direkt etwas,
 * merkt es sich diese Eigenschaft in `styleOverrides` – sie folgt dann nicht mehr dem Stil.
 */

export const STYLES_FILE = 'stile.json'

const copy = (v: unknown): unknown => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))

export type StyledElementType = 'button' | 'text'
export const STYLED_TYPES: readonly StyledElementType[] = ['button', 'text']

export interface Style {
  id: Id
  name: string
  elementType: StyledElementType
  /** Werte der Stil-Eigenschaften (siehe `styleKeys` der Element-Art) */
  values: Record<string, unknown>
}

export interface StyleFile extends VersionedFile {
  styles: Style[]
}

export function styleKeysOf(type: string): readonly string[] {
  return getElementType(type)?.styleKeys ?? []
}

/** Nur die Stil-Eigenschaften aus den Werten eines Elements */
export function pickStyleValues(
  type: string,
  props: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(styleKeysOf(type).map((key) => [key, copy(props[key])]))
}

export function createStyle(
  elementType: StyledElementType,
  name: string,
  values?: Record<string, unknown>,
): Style {
  const defaults =
    getElementType(elementType)?.createProps({ language: 'de', orientation: 'landscape' }) ?? {}
  return {
    id: createId('style'),
    name: name.trim(),
    elementType,
    values: values ?? pickStyleValues(elementType, defaults as Record<string, unknown>),
  }
}

/** Frische stile.json mit je einem Stil „Standard“ für Buttons und Texte */
export function createStyleFile(): StyleFile {
  return {
    formatVersion: FORMAT_VERSIONS.styles,
    styles: [createStyle('button', 'Standard'), createStyle('text', 'Standard')],
  }
}

export function validateStyleFile(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return ['not-an-object']
  const f = data as Partial<StyleFile>
  const errors: string[] = []
  if (f.formatVersion !== FORMAT_VERSIONS.styles) errors.push('formatVersion')
  if (!Array.isArray(f.styles)) return [...errors, 'styles']
  const ids = new Set<string>()
  f.styles.forEach((s, i) => {
    const definition = s ? getElementType(String(s.elementType)) : undefined
    const ok =
      s &&
      isId(s.id, 'style') &&
      !ids.has(s.id) &&
      typeof s.name === 'string' &&
      STYLED_TYPES.includes(s.elementType) &&
      typeof s.values === 'object' &&
      s.values !== null &&
      // Die Werte müssen zusammen mit Standardwerten ein gültiges Element ergeben
      definition !== undefined &&
      definition.validateProps({
        ...(definition.createProps({ language: 'de', orientation: 'landscape' }) as object),
        ...s.values,
      }).length === 0
    if (ok) ids.add(s.id)
    else errors.push(`styles[${i}]`)
  })
  return errors
}

/** Stil auf ein Element anwenden. `keepOverrides` = direkt geänderte Eigenschaften bleiben. */
export function applyStyleToElement(
  el: PageElement,
  style: Style,
  keepOverrides: boolean,
): PageElement {
  const overrides = keepOverrides
    ? ((el.props['styleOverrides'] as string[] | undefined) ?? [])
    : []
  const values = Object.fromEntries(
    Object.entries(style.values)
      .filter(([key]) => !overrides.includes(key))
      .map(([key, value]) => [key, copy(value)]),
  )
  return {
    ...el,
    props: { ...el.props, ...values, styleId: style.id, styleOverrides: [...overrides] },
  }
}

/** Erster Stil einer Art = Stil für neue Elemente */
export function defaultStyleFor(
  data: Pick<ProjectData, 'styles'>,
  type: string,
): Style | undefined {
  return data.styles?.styles.find((s) => s.elementType === type)
}

/** Neues Element mit dem Standard-Stil seiner Art (falls es einen gibt). */
export function withDefaultStyle(data: Pick<ProjectData, 'styles'>, el: PageElement): PageElement {
  const style = defaultStyleFor(data, el.type)
  return style ? applyStyleToElement(el, style, false) : el
}

// ---------------------------------------------------------------------------
// Befehle
// ---------------------------------------------------------------------------

type Boards = Pick<ProjectData, 'pages' | 'templates'>

/** Jedes Element auf allen Seiten und Vorlagen umformen (Unverändertes bleibt dasselbe Objekt). */
function mapAllElements(
  data: Boards,
  change: (el: PageElement, board: Page) => PageElement,
): Boards {
  const mapBoard = <B extends Page>(board: B): B => {
    let changed = false
    const elements = board.elements.map((el) => {
      const next = change(el, board)
      if (next !== el) changed = true
      return next
    })
    return changed ? { ...board, elements } : board
  }
  return {
    pages: data.pages.map(mapBoard),
    templates: data.templates.map((t) => mapBoard<Template>(t)),
  }
}

function snapshot(labelKey: string, before: ProjectData, after: ProjectData): Command<ProjectData> {
  return {
    labelKey,
    apply: (state) => ({
      ...state,
      styles: after.styles,
      pages: after.pages,
      templates: after.templates,
    }),
    revert: (state) => ({
      ...state,
      styles: before.styles,
      pages: before.pages,
      templates: before.templates,
    }),
  }
}

/** Alle Elemente mit diesem Stil auf den neuen Stand bringen */
function syncStyle(data: ProjectData, style: Style): ProjectData {
  return {
    ...data,
    ...mapAllElements(data, (el) =>
      el.props['styleId'] === style.id ? applyStyleToElement(el, style, true) : el,
    ),
  }
}

const withStyles = (data: ProjectData, styles: Style[]): ProjectData => ({
  ...data,
  styles: { ...data.styles, styles },
})

function findElement(data: ProjectData, boardId: Id, elementId: Id): PageElement | undefined {
  const board = [...data.pages, ...data.templates].find((b) => b.id === boardId)
  return board?.elements.find((e) => e.id === elementId)
}

function mapElements(
  data: ProjectData,
  boardId: Id,
  ids: readonly Id[],
  change: (el: PageElement) => PageElement,
): ProjectData {
  return {
    ...data,
    ...mapAllElements(data, (el, board) =>
      board.id === boardId && ids.includes(el.id) ? change(el) : el,
    ),
  }
}

/** Auf Seiten: Vorlagen-Kopien, an denen man den Stil ändert, folgen der Vorlage nicht mehr. */
const detach = (el: PageElement, boardId: Id): PageElement =>
  el.fromTemplate && !el.fromTemplate.detached && !isId(boardId, 'template')
    ? { ...el, fromTemplate: { ...el.fromTemplate, detached: true } }
    : el

/** Neuen Stil aus dem Aussehen eines Elements anlegen – das Element benutzt ihn gleich. */
export function addStyleFromElement(
  data: ProjectData,
  boardId: Id,
  elementId: Id,
  name: string,
): { command: Command<ProjectData>; style: Style } | null {
  const el = findElement(data, boardId, elementId)
  if (!el || !STYLED_TYPES.includes(el.type as StyledElementType)) return null
  const style = createStyle(el.type as StyledElementType, name, pickStyleValues(el.type, el.props))
  const added = withStyles(data, [...data.styles.styles, style])
  const after = mapElements(added, boardId, [elementId], (e) =>
    detach(applyStyleToElement(e, style, false), boardId),
  )
  return { command: snapshot('commands.addStyle', data, after), style }
}

/** Elementen einen Stil geben (oder ihn entfernen: `styleId = null`). Direkte Änderungen werden verworfen. */
export function setElementsStyle(
  data: ProjectData,
  boardId: Id,
  elementIds: Id[],
  styleId: Id | null,
): Command<ProjectData> | null {
  const style = styleId ? data.styles.styles.find((s) => s.id === styleId) : undefined
  if (styleId && !style) return null
  const after = mapElements(data, boardId, elementIds, (el) => {
    if (style && style.elementType !== el.type) return el
    const next = style
      ? applyStyleToElement(el, style, false)
      : { ...el, props: { ...el.props, styleId: null, styleOverrides: [] } }
    return detach(next, boardId)
  })
  if (
    JSON.stringify(after.pages) === JSON.stringify(data.pages) &&
    JSON.stringify(after.templates) === JSON.stringify(data.templates)
  )
    return null
  return snapshot('commands.setStyle', data, after)
}

/** „Auf Stil zurücksetzen“: direkte Änderungen verwerfen. */
export function resetElementsToStyle(
  data: ProjectData,
  boardId: Id,
  elementIds: Id[],
): Command<ProjectData> | null {
  const after = mapElements(data, boardId, elementIds, (el) => {
    const style = data.styles.styles.find((s) => s.id === el.props['styleId'])
    return style ? detach(applyStyleToElement(el, style, false), boardId) : el
  })
  if (JSON.stringify(after) === JSON.stringify(data)) return null
  return snapshot('commands.resetToStyle', data, after)
}

/** „Stil von diesem Element übernehmen“: der Stil bekommt das Aussehen des Elements, alle anderen ziehen mit. */
export function updateStyleFromElement(
  data: ProjectData,
  boardId: Id,
  elementId: Id,
): Command<ProjectData> | null {
  const el = findElement(data, boardId, elementId)
  const style = el ? data.styles.styles.find((s) => s.id === el.props['styleId']) : undefined
  if (!el || !style) return null
  const updated: Style = { ...style, values: pickStyleValues(el.type, el.props) }
  let after = withStyles(
    data,
    data.styles.styles.map((s) => (s.id === style.id ? updated : s)),
  )
  // Das Element selbst folgt jetzt wieder ganz dem Stil
  after = mapElements(after, boardId, [elementId], (e) => applyStyleToElement(e, updated, false))
  after = syncStyle(after, updated)
  return snapshot('commands.updateStyle', data, after)
}

export function renameStyle(
  data: ProjectData,
  styleId: Id,
  name: string,
): Command<ProjectData> | null {
  const style = data.styles.styles.find((s) => s.id === styleId)
  const clean = name.trim()
  if (!style || !clean || clean === style.name) return null
  const after = withStyles(
    data,
    data.styles.styles.map((s) => (s.id === styleId ? { ...s, name: clean } : s)),
  )
  return snapshot('commands.renameStyle', data, after)
}

/** Stil löschen. Elemente behalten ihr Aussehen, haben danach aber keinen Stil mehr. */
export function removeStyle(data: ProjectData, styleId: Id): Command<ProjectData> | null {
  if (!data.styles.styles.some((s) => s.id === styleId)) return null
  let after = withStyles(
    data,
    data.styles.styles.filter((s) => s.id !== styleId),
  )
  after = {
    ...after,
    ...mapAllElements(after, (el) =>
      el.props['styleId'] === styleId
        ? { ...el, props: { ...el.props, styleId: null, styleOverrides: [] } }
        : el,
    ),
  }
  return snapshot('commands.removeStyle', data, after)
}

/** Stil in der Liste verschieben – der oberste einer Art ist der Stil für neue Elemente. */
export function moveStyle(
  data: ProjectData,
  styleId: Id,
  toIndex: number,
): Command<ProjectData> | null {
  const from = data.styles.styles.findIndex((s) => s.id === styleId)
  if (from < 0) return null
  const to = Math.max(0, Math.min(toIndex, data.styles.styles.length - 1))
  if (to === from) return null
  const styles = [...data.styles.styles]
  const [moved] = styles.splice(from, 1)
  styles.splice(to, 0, moved!)
  return snapshot('commands.moveStyle', data, withStyles(data, styles))
}

/** Wie viele Elemente (Seiten + Vorlagen) benutzen den Stil? */
export function styleUsageCount(
  data: Pick<ProjectData, 'pages' | 'templates'>,
  styleId: Id,
): number {
  let n = 0
  for (const board of [...data.pages, ...data.templates])
    for (const el of board.elements) if (el.props['styleId'] === styleId) n++
  return n
}
