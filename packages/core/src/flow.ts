import { setFieldCommand, type Command } from './commands'
import type { ButtonProps, PageElement } from './elements'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { isId, type Id } from './ids'
import { updateElements } from './page-commands'
import type { Page } from './pages'
import { onProject, type ProjectData } from './project-data'
import { runActions } from './actions'
import { initialTimeValues } from './calendar'
import { evaluateCondition, renderTemplate, type FormulaEnvironment } from './formula'
import { resolveText, type Language } from './i18n'
import { createVariableFile, gameEnvironment, initialValues, type GameValues } from './variables'

/**
 * Ablauf (Node-Editor): Seiten sind Knoten, jeder Button ist ein Anker mit einem Ziel.
 * Das Ziel steht am Button selbst (`props.target`); hier liegen nur die Positionen der Knoten.
 */

export const FLOW_FILE = 'ablauf.json'
export const START_NODE = 'start'

export interface Point {
  x: number
  y: number
}

export interface FlowLayout extends VersionedFile {
  /** Position je Seiten-ID */
  positions: Record<string, Point>
  /** Position des Knotens „Spielstart“ */
  start: Point
}

export function createFlowLayout(): FlowLayout {
  return { formatVersion: FORMAT_VERSIONS.flow, positions: {}, start: { x: 0, y: 0 } }
}

const isPoint = (p: unknown): boolean =>
  !!p && typeof (p as Point).x === 'number' && typeof (p as Point).y === 'number'

export function validateFlowLayout(data: unknown): string[] {
  const d = data as Partial<FlowLayout> | null
  if (!d || typeof d !== 'object') return ['not-an-object']
  const errors: string[] = []
  if (d.formatVersion !== FORMAT_VERSIONS.flow) errors.push('formatVersion')
  if (!isPoint(d.start)) errors.push('start')
  if (
    !d.positions ||
    typeof d.positions !== 'object' ||
    !Object.values(d.positions).every(isPoint)
  ) {
    errors.push('positions')
  }
  return errors
}

export const NODE_SPACING = { x: 380, y: 300 }

/**
 * Position für jede Seite: gespeicherte Position, sonst automatisch in einem Raster
 * (4 nebeneinander, rechts vom Spielstart) – so liegen neue Seiten nie übereinander.
 */
export function layoutPositions(pages: readonly Page[], layout: FlowLayout): Record<string, Point> {
  const result: Record<string, Point> = {}
  const taken = new Set(Object.values(layout.positions).map((p) => `${p.x},${p.y}`))
  let slot = 0
  for (const page of pages) {
    const saved = layout.positions[page.id]
    if (saved) {
      result[page.id] = saved
      continue
    }
    let p: Point
    do {
      p = {
        x: layout.start.x + 300 + (slot % 4) * NODE_SPACING.x,
        y: layout.start.y + Math.floor(slot / 4) * NODE_SPACING.y,
      }
      slot++
    } while (taken.has(`${p.x},${p.y}`))
    taken.add(`${p.x},${p.y}`)
    result[page.id] = p
  }
  return result
}

/** Knoten verschieben (ein Rückgängig-Schritt, auch wenn mehrere auf einmal bewegt wurden). */
export function moveFlowNodes(
  data: ProjectData,
  moves: { id: string; position: Point }[],
): Command<ProjectData> | null {
  const before = data.flow
  const after: FlowLayout = { ...before, positions: { ...before.positions } }
  for (const { id, position } of moves) {
    const p = { x: Math.round(position.x), y: Math.round(position.y) }
    if (id === START_NODE) after.start = p
    else after.positions[id] = p
  }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return {
    labelKey: 'commands.moveFlowNode',
    apply: (state) => ({ ...state, flow: after }),
    revert: (state) => ({ ...state, flow: before }),
  }
}

// ---------------------------------------------------------------------------
// Buttons und ihre Ziele
// ---------------------------------------------------------------------------

export type ButtonTarget = { kind: 'page'; pageId: Id } | null

export function isButtonTarget(value: unknown): value is ButtonTarget {
  if (value === null) return true
  const t = value as { kind?: unknown; pageId?: unknown }
  return !!t && t.kind === 'page' && isId(t.pageId, 'page')
}

/** Alle Buttons einer Seite in Stapel-Reihenfolge von oben nach unten (wie man sie sieht). */
export function pageButtons(page: Page): PageElement<ButtonProps>[] {
  return page.elements.filter((e) => e.type === 'button') as unknown as PageElement<ButtonProps>[]
}

export function buttonTarget(element: PageElement): ButtonTarget {
  const t = (element.props as { target?: unknown }).target
  return isButtonTarget(t) ? t : null
}

export function setButtonTarget(
  data: ProjectData,
  pageId: Id,
  elementId: Id,
  targetPageId: Id | null,
): Command<ProjectData> | null {
  const target: ButtonTarget = targetPageId ? { kind: 'page', pageId: targetPageId } : null
  return updateElements(
    data,
    pageId,
    [{ id: elementId, change: { props: { target } } }],
    targetPageId ? 'commands.connectButton' : 'commands.disconnectButton',
  )
}

export function setStartPage(data: ProjectData, pageId: Id | null): Command<ProjectData> | null {
  if (data.project.startPageId === pageId) return null
  return onProject(setFieldCommand('commands.setStartPage', data.project, 'startPageId', pageId))
}

/** Startseite: die festgelegte – oder, falls keine (mehr) existiert, die erste Seite. */
export function effectiveStartPage(data: Pick<ProjectData, 'project' | 'pages'>): Page | null {
  return data.pages.find((p) => p.id === data.project.startPageId) ?? null
}

// ---------------------------------------------------------------------------
// Spielablauf (vom Player benutzt)
// ---------------------------------------------------------------------------

export interface GameState {
  pageId: Id | null
  /** Bisher besuchte Seiten (für „Zurück“) */
  history: Id[]
  /** Aktuelle Werte der Variablen (Variablen-ID → Wert) */
  values: GameValues
  /** Meldungen, die noch bestätigt werden müssen (die erste wird gezeigt) */
  messages: string[]
}

/** Sprache, in der das Spiel gerade läuft (für Meldungen mit Werten) */
export interface PlayLanguage {
  language: Language
  fallbackLanguage: Language
}

export function startGame(
  data: Pick<ProjectData, 'project' | 'pages'> &
    Partial<Pick<ProjectData, 'variables' | 'calendar'>>,
  from?: Id | null,
): GameState {
  const start =
    (from && data.pages.find((p) => p.id === from)) ??
    effectiveStartPage(data) ??
    data.pages[0] ??
    null
  return {
    pageId: start?.id ?? null,
    history: [],
    values: {
      ...initialValues(data.variables?.variables ?? []),
      ...initialTimeValues(data.calendar),
    },
    messages: [],
  }
}

/** Ist das Element im Spiel sichtbar? (Sichtbar-wenn, bei Buttons auch „ausblenden, wenn gesperrt“) */
export function isElementVisible(element: PageElement, env: FormulaEnvironment): boolean {
  if (element.hidden) return false
  if (!evaluateCondition(element.visibleIf ?? '', env)) return false
  if (element.type === 'button') {
    const p = element.props as unknown as ButtonProps
    if (p.whenDisabled === 'hide' && !evaluateCondition(p.enabledIf ?? '', env)) return false
  }
  return true
}

/** Lässt sich der Button gerade anklicken? */
export function isButtonEnabled(element: PageElement, env: FormulaEnvironment): boolean {
  return evaluateCondition((element.props as unknown as ButtonProps).enabledIf ?? '', env)
}

/**
 * Button angeklickt: Bedingung prüfen, Aktionen ausführen, dann zur Zielseite wechseln.
 * Gesperrter Button → nur der Hinweis wird gezeigt. Ohne Ziel bleibt man auf der Seite.
 */
export function followButton(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
  state: GameState,
  element: PageElement,
  lang: PlayLanguage = { language: 'de', fallbackLanguage: 'de' },
): GameState {
  const props = element.props as unknown as ButtonProps
  const variables = data.variables ?? EMPTY_VARIABLES
  const env = gameEnvironment({ ...data, variables }, state.values)
  if (!isButtonEnabled(element, env)) {
    const hint = resolveText(props.disabledHint ?? {}, lang.language, lang.fallbackLanguage)
    if (hint.trim() === '') return state
    return {
      ...state,
      messages: [...state.messages, renderTemplate(hint, env, lang.language)],
    }
  }
  const actions = props.actions ?? []
  let next = state
  if (actions.length > 0) {
    const rt = runActions(actions, {
      data: { ...data, variables },
      values: state.values,
      messages: state.messages,
      ...lang,
    })
    next = { ...state, values: rt.values, messages: rt.messages }
    // Ein Ereignis (z. B. durch „Zeit vorspulen“) will auf eine bestimmte Seite
    if (rt.goto && data.pages.some((p) => p.id === rt.goto)) {
      return {
        ...next,
        pageId: rt.goto,
        history: next.pageId ? [...next.history, next.pageId] : next.history,
      }
    }
  }
  const target = buttonTarget(element)
  if (!target || !data.pages.some((p) => p.id === target.pageId)) return next
  return {
    ...next,
    pageId: target.pageId,
    history: next.pageId ? [...next.history, next.pageId] : next.history,
  }
}

/** Erste Meldung als gelesen markieren */
export function dismissMessage(state: GameState): GameState {
  return state.messages.length === 0 ? state : { ...state, messages: state.messages.slice(1) }
}

const EMPTY_VARIABLES = createVariableFile()

export function goBack(state: GameState): GameState {
  const previous = state.history.at(-1)
  if (!previous) return state
  return { ...state, pageId: previous, history: state.history.slice(0, -1) }
}

// ---------------------------------------------------------------------------
// Prüfung vor dem Testen
// ---------------------------------------------------------------------------

export type FlowIssue =
  | { kind: 'noPages' }
  | { kind: 'noStartPage' }
  | { kind: 'buttonWithoutTarget'; pageId: Id; elementId: Id }
  | { kind: 'targetMissing'; pageId: Id; elementId: Id }
  | { kind: 'unreachablePage'; pageId: Id }

/** Findet Wege ins Leere und Seiten, die man nie erreicht. */
export function checkFlow(data: Pick<ProjectData, 'project' | 'pages'>): FlowIssue[] {
  if (data.pages.length === 0) return [{ kind: 'noPages' }]
  const issues: FlowIssue[] = []
  const ids = new Set<string>(data.pages.map((p) => p.id))
  const start = effectiveStartPage(data)
  if (!start) issues.push({ kind: 'noStartPage' })

  for (const page of data.pages) {
    for (const button of pageButtons(page)) {
      const target = buttonTarget(button as unknown as PageElement)
      // Buttons, die nur etwas tun (z. B. „Kaufen“), brauchen kein Ziel
      const hasActions = ((button.props as unknown as ButtonProps).actions ?? []).length > 0
      if (!target) {
        if (!hasActions)
          issues.push({ kind: 'buttonWithoutTarget', pageId: page.id, elementId: button.id })
      } else if (!ids.has(target.pageId))
        issues.push({ kind: 'targetMissing', pageId: page.id, elementId: button.id })
    }
  }

  // Erreichbarkeit: von der Startseite aus allen Button-Zielen folgen
  const reached = new Set<string>()
  const queue: Page[] = start ? [start] : []
  while (queue.length > 0) {
    const page = queue.shift()!
    if (reached.has(page.id)) continue
    reached.add(page.id)
    for (const button of pageButtons(page)) {
      const target = buttonTarget(button as unknown as PageElement)
      const next = target && data.pages.find((p) => p.id === target.pageId)
      if (next && !reached.has(next.id)) queue.push(next)
    }
  }
  if (start) {
    for (const page of data.pages)
      if (!reached.has(page.id)) issues.push({ kind: 'unreachablePage', pageId: page.id })
  }
  return issues
}
