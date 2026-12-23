import { enterPageMusic } from './music'
import { setFieldCommand, type Command } from './commands'
import {
  getElementType,
  parseTextLinks,
  type ButtonProps,
  type PageElement,
  type TextLink,
  type TextProps,
} from './elements'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import type { Id } from './ids'
import {
  getNodeType,
  isFlowTarget,
  nodeInputs,
  targetFromId,
  withContext,
  type LogicNode,
} from './nodes'
import { MAX_RULE_DEPTH, changedNames, runRules, type RuleEvent } from './rules'
import { recordHistory } from './charts'
import { checkAchievements } from './achievements'
import { updateElements } from './page-commands'
import type { Page } from './pages'
import { onProject, type ProjectData } from './project-data'
import { runActions } from './actions'
import { initialTimeValues } from './calendar'
import { evaluateCondition, renderTemplate, type FormulaEnvironment } from './formula'
import { resolveText, type Language, type LocalizedText } from './i18n'
import {
  createVariableFile,
  findVariable,
  fitValue,
  gameEnvironment,
  initialValues,
  type GameValues,
  CONTEXT_KEY,
} from './variables'
import { writeSetting } from './settings'
import type { Value } from './formula'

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

/** Davids Wunsch: Kapitel als Tabs im Ablauf */
export interface FlowTab {
  id: string
  name: string
}

/** Farbiger Rahmen mit Überschrift im Ablauf (nur zum Ordnen) */
export interface FlowFrame {
  id: string
  tabId: string
  title: string
  color: string
  x: number
  y: number
  width: number
  height: number
}

export interface FlowLayout extends VersionedFile {
  /** Position je Seiten-ID */
  positions: Record<string, Point>
  /** Position des Knotens „Spielstart“ */
  start: Point
  /** Kapitel (Tabs) in ihrer Reihenfolge – mindestens eins */
  tabs: FlowTab[]
  /** In welchem Kapitel liegt eine Seite, ein Kasten oder eine Regel? Fehlt = erstes Kapitel */
  tabOf: Record<string, string>
  frames: FlowFrame[]
  /** Seiten und Landepunkte, die aus anderen Kapiteln angesprungen werden dürfen */
  crossChapter: string[]
  /** Absprünge, die als „Kapitelsprung“ gekennzeichnet sind */
  chapterJumps: string[]
}

export const FIRST_TAB_ID = 'tab_1'

export function createFlowLayout(): FlowLayout {
  return {
    formatVersion: FORMAT_VERSIONS.flow,
    positions: {},
    start: { x: 0, y: 0 },
    tabs: [{ id: FIRST_TAB_ID, name: 'Kapitel 1' }],
    tabOf: {},
    frames: [],
    crossChapter: [],
    chapterJumps: [],
  }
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
  if (
    !Array.isArray(d.tabs) ||
    d.tabs.length === 0 ||
    !d.tabs.every((t) => typeof t?.id === 'string' && typeof t.name === 'string')
  )
    errors.push('tabs')
  if (!d.tabOf || typeof d.tabOf !== 'object') errors.push('tabOf')
  if (
    !Array.isArray(d.frames) ||
    !d.frames.every(
      (f) =>
        typeof f?.id === 'string' &&
        typeof f.tabId === 'string' &&
        typeof f.title === 'string' &&
        typeof f.color === 'string' &&
        [f.x, f.y, f.width, f.height].every((n) => typeof n === 'number'),
    )
  )
    errors.push('frames')
  for (const k of ['crossChapter', 'chapterJumps'] as const)
    if (!Array.isArray(d[k]) || !d[k].every((x) => typeof x === 'string')) errors.push(k)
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

/** Ziel einer Verbindung: eine Seite oder ein Logik-Knoten */
export type FlowTarget =
  | { kind: 'page'; pageId: Id }
  /** `input`: bestimmter Eingang eines Kastens mit mehreren Eingängen (z. B. Eintrag in „Werte ändern“) */
  | { kind: 'node'; nodeId: Id; input?: string }
  | null
export type ButtonTarget = FlowTarget

export function isButtonTarget(value: unknown): value is ButtonTarget {
  return isFlowTarget(value)
}

/**
 * Alle Buttons einer Seite in Stapel-Reihenfolge von oben nach unten (wie man sie sieht).
 * Text-Buttons (`[[Beschriftung|id]]` in Texten) zählen mit – als „virtuelle“ Buttons mit der
 * ID `Text-ID~Link-ID`, damit Ablauf, Prüfen und Spiel sie wie Buttons behandeln.
 */
export function pageButtons(page: Page): PageElement<ButtonProps>[] {
  const out: PageElement<ButtonProps>[] = []
  for (const e of page.elements) {
    if (e.type === 'button') out.push(e as unknown as PageElement<ButtonProps>)
    else if (e.type === 'text') out.push(...textLinkButtons(e))
  }
  return out
}

/**
 * Prüfstein (Festfahren): Gibt es auf der aktuellen Seite nichts mehr, womit der Spieler
 * weiterkommt? Nur ein Hinweis fürs Test-Fenster – Wiederholer, Dialoge, Warten und
 * Meldungen zählen als „geht noch weiter“.
 */
export function pageDeadEnd(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
  state: GameState,
): boolean {
  if (state.dialog || state.wait || state.messages.length > 0) return false
  const page = data.pages.find((p) => p.id === state.pageId)
  if (!page) return false
  if (page.elements.some((e) => e.type === 'repeater')) return false
  const env = gameEnvironment(
    { ...data, variables: data.variables ?? EMPTY_VARIABLES },
    state.values,
    typeof state.values[CONTEXT_KEY] === 'string' ? (state.values[CONTEXT_KEY] as Id) : undefined,
  )
  const visible = (e: PageElement): boolean => {
    try {
      return isElementVisible(e, env)
    } catch {
      return true
    }
  }
  for (const e of page.elements) {
    if (['input', 'slider', 'toggle'].includes(e.type) && visible(e)) return false
  }
  for (const b of pageButtons(page)) {
    const owner = isTextLinkButtonId(b.id)
      ? page.elements.find((e) => e.id === b.id.split(LINK_ID_SEPARATOR)[0])
      : (b as unknown as PageElement)
    if (owner && visible(owner) && isButtonEnabled(b as unknown as PageElement, env)) return false
  }
  return true
}

export const LINK_ID_SEPARATOR = '~'

export const isTextLinkButtonId = (id: string): boolean => id.includes(LINK_ID_SEPARATOR)

/** Die Text-Buttons eines Text-Elements als Buttons (nur Links, die im Text auch vorkommen) */
export function textLinkButtons(element: PageElement): PageElement<ButtonProps>[] {
  const p = element.props as unknown as TextProps
  if (!p.links || p.links.length === 0) return []
  // Beschriftung je Sprache aus dem Text holen
  const labels = new Map<string, Record<string, string>>()
  for (const [lang, text] of Object.entries(p.text ?? {})) {
    for (const part of parseTextLinks(text ?? '')) {
      if (part.kind !== 'link') continue
      const l = labels.get(part.id) ?? {}
      if (!(lang in l)) l[lang] = part.label
      labels.set(part.id, l)
    }
  }
  const defaults = getElementType('button')?.createProps({
    language: 'de',
    orientation: 'landscape',
  }) as ButtonProps | undefined
  if (!defaults) return []
  const out: PageElement<ButtonProps>[] = []
  for (const link of p.links) {
    const label = labels.get(link.id)
    if (!label) continue
    const first = Object.values(label)[0] ?? ''
    out.push({
      ...(element as unknown as PageElement<ButtonProps>),
      id: `${element.id}${LINK_ID_SEPARATOR}${link.id}` as Id,
      type: 'button',
      name: `${element.name} › ${first}`,
      props: {
        ...defaults,
        label,
        target: link.target as ButtonProps['target'],
        actions: link.actions,
        enabledIf: link.enabledIf,
        disabledHint: link.disabledHint,
        moreConditions: [],
        whenDisabled: 'grey',
      },
    })
  }
  return out
}

export function buttonTarget(element: PageElement): ButtonTarget {
  const t = (element.props as { target?: unknown }).target
  return isButtonTarget(t) ? t : null
}

export function setButtonTarget(
  data: ProjectData,
  pageId: Id,
  elementId: Id,
  /** Seiten- oder Knoten-ID (null = Verbindung lösen) */
  targetId: Id | null,
): Command<ProjectData> | null {
  const target = targetFromId(targetId)
  if (isTextLinkButtonId(elementId)) {
    // Text-Button: Ziel steht am Link im Text-Element
    const [textId, linkId] = elementId.split(LINK_ID_SEPARATOR) as [Id, string]
    const el = data.pages.find((p) => p.id === pageId)?.elements.find((e) => e.id === textId)
    const links = (el?.props as unknown as TextProps | undefined)?.links
    if (!el || !links) return null
    return updateElements(
      data,
      pageId,
      [
        {
          id: textId,
          change: {
            props: {
              links: links.map((l) =>
                l.id === linkId ? { ...l, target: target as TextLink['target'] } : l,
              ),
            },
          },
        },
      ],
      targetId ? 'commands.connectButton' : 'commands.disconnectButton',
    )
  }
  return updateElements(
    data,
    pageId,
    [{ id: elementId, change: { props: { target } } }],
    targetId ? 'commands.connectButton' : 'commands.disconnectButton',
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
  /** Einmal-Regeln, die schon ausgelöst haben (fehlt, solange keine) */
  firedRules?: Id[]
  /** Etappe 6e: Das Spiel steht an diesem Dialog-Kasten und wartet auf eine Antwort */
  dialog?: { nodeId: Id }
  /** Prüfstein: Kasten „Warten“ – nach `ms` geht es über seinen Ausgang weiter (`seq` macht jede Wartezeit eindeutig) */
  wait?: { nodeId: Id; ms: number; seq: number }
}

/** Sprache, in der das Spiel gerade läuft (für Meldungen mit Werten) */
export interface PlayLanguage {
  language: Language
  fallbackLanguage: Language
}

export function startGame(
  data: Pick<ProjectData, 'project' | 'pages'> &
    Partial<Pick<ProjectData, 'variables' | 'calendar' | 'rules'>>,
  from?: Id | null,
  lang: PlayLanguage = { language: 'de', fallbackLanguage: 'de' },
): GameState {
  const start =
    (from && data.pages.find((p) => p.id === from)) ??
    effectiveStartPage(data) ??
    data.pages[0] ??
    null
  let state: GameState = {
    pageId: start?.id ?? null,
    history: [],
    values: (() => {
      const v = enterPageMusic(
        {
          ...initialValues(data.variables?.variables ?? []),
          ...initialTimeValues(data.calendar),
        },
        start ?? undefined,
      )
      return start ? markVisit(v, start.id) : v
    })(),
    messages: [],
  }
  // Globale Regeln: „Spielstart“, dann „Seite betreten“ für die erste Seite
  state = applyRules(data, state, { kind: 'start' }, lang)
  if (state.pageId === start?.id && start) {
    state = applyRules(data, state, { kind: 'enterPage', pageId: start.id }, lang)
    if (state.pageId === start.id) state = runOnEnter(data, state, lang)
  }
  // Etappe 6b: Verläufe für Diagramme beginnen mit dem Startwert
  return withHistory(data, null, state)
}

type RunData = Pick<ProjectData, 'pages'> & Partial<ProjectData>

/** Globale Regeln für ein Ereignis ausführen; will eine Regel auf eine Seite, wird dorthin gewechselt. */
function applyRules(
  data: RunData,
  state: GameState,
  event: RuleEvent,
  lang: PlayLanguage,
  depth = 0,
): GameState {
  if (!data.rules || data.rules.length === 0) return state
  const variables = data.variables ?? EMPTY_VARIABLES
  const r = runRules(
    { ...data, variables },
    { values: state.values, messages: state.messages, firedRules: state.firedRules ?? [] },
    event,
    lang,
  )
  let next: GameState = { ...state, values: r.values, messages: r.messages }
  if (r.firedRules.length > 0) next.firedRules = r.firedRules
  const goto = r.goto
  if (
    goto &&
    goto !== next.pageId &&
    data.pages.some((p) => p.id === goto) &&
    depth < MAX_RULE_DEPTH
  ) {
    next = {
      ...next,
      pageId: goto,
      history: next.pageId ? [...next.history, next.pageId] : next.history,
      values: enterPageMusic(
        next.values,
        data.pages.find((p) => p.id === goto),
      ),
    }
    next = applyRules(data, next, { kind: 'enterPage', pageId: goto }, lang, depth + 1)
  }
  return next
}

/** Etappe 6b/6f: Verläufe für Diagramme mitschreiben, Erfolge mit Bedingung prüfen */
function withHistory(data: RunData, before: GameValues | null, state: GameState): GameState {
  const full = { ...data, variables: data.variables ?? EMPTY_VARIABLES }
  const values = checkAchievements(full, recordHistory(full, before, state.values))
  return values === state.values ? state : { ...state, values }
}

/** Nach Wert-Änderungen: Regeln „Wert ändert sich“ auslösen, Verläufe mitschreiben */
function afterValueChange(
  data: RunData,
  before: GameValues,
  state: GameState,
  lang: PlayLanguage,
): GameState {
  if (!data.rules || data.rules.length === 0) return withHistory(data, before, state)
  const changed = changedNames(
    { ...data, variables: data.variables ?? EMPTY_VARIABLES },
    before,
    state.values,
  )
  const next =
    changed.length === 0 ? state : applyRules(data, state, { kind: 'valueChange', changed }, lang)
  return withHistory(data, before, next)
}

/** Ist das Element im Spiel sichtbar? (Sichtbar-wenn, bei Buttons auch „ausblenden, wenn gesperrt“) */
export function isElementVisible(element: PageElement, env: FormulaEnvironment): boolean {
  // „Ausgeblendet“ (Auge in der Ebenenliste) ist nur eine Bauhilfe im Editor – im Spiel zählt es nicht
  if (!evaluateCondition(element.visibleIf ?? '', env)) return false
  if (element.type === 'button') {
    const p = element.props as unknown as ButtonProps
    if (p.whenDisabled === 'hide' && failingButtonCondition(element, env) !== null) return false
  }
  return true
}

/**
 * Welche Klick-Bedingung stimmt gerade nicht? `null` = alle stimmen (Button klickbar).
 * Sonst der Hinweis dieser Bedingung (erste Bedingung zuerst, dann die weiteren der Reihe nach).
 */
export function failingButtonCondition(
  element: PageElement,
  env: FormulaEnvironment,
): { hint: LocalizedText } | null {
  const p = element.props as unknown as ButtonProps
  if (!evaluateCondition(p.enabledIf ?? '', env)) return { hint: p.disabledHint ?? {} }
  for (const c of p.moreConditions ?? []) {
    if (!evaluateCondition(c.condition, env)) return { hint: c.hint }
  }
  return null
}

/** Lässt sich der Button gerade anklicken? */
export function isButtonEnabled(element: PageElement, env: FormulaEnvironment): boolean {
  return failingButtonCondition(element, env) === null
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
  // „Gilt für“: Button (oder seine Seite) gehört zu einem Objekt → das wird das aktuelle Objekt
  const context = element.context ?? data.pages.find((p) => p.id === state.pageId)?.context ?? null
  if (context) state = { ...state, values: { ...state.values, [CONTEXT_KEY]: context } }
  const env = gameEnvironment({ ...data, variables }, state.values)
  const failing = failingButtonCondition(element, env)
  if (failing) {
    const hint = resolveText(failing.hint, lang.language, lang.fallbackLanguage)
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
    if (rt.goto && data.pages.some((p) => p.id === rt.goto))
      return enterTarget(
        data,
        afterValueChange(data, state.values, next, lang),
        { kind: 'page', pageId: rt.goto },
        lang,
      )
    next = afterValueChange(data, state.values, next, lang)
    // Eine Regel hat schon die Seite gewechselt – dann nicht mehr dem Button folgen
    if (next.pageId !== state.pageId) return next
  }
  return enterTarget(data, next, buttonTarget(element), lang)
}

/**
 * Etappe 5f: Schieberegler/Schalter setzen einen Wert direkt (Variable oder Einstellung).
 * Danach laufen die Regeln „Wert ändert sich“ wie bei jeder anderen Änderung.
 */
export function setValueByName(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
  state: GameState,
  name: string,
  value: Value,
  lang: PlayLanguage = { language: 'de', fallbackLanguage: 'de' },
): GameState {
  const variables = data.variables ?? EMPTY_VARIABLES
  const variable = findVariable(variables.variables, name)
  let values: GameValues | null
  if (variable) values = { ...state.values, [variable.id]: fitValue(variable, value) }
  else values = writeSetting(state.values, name, value, data)
  if (!values || values === state.values) return state
  return afterValueChange(data, state.values, { ...state, values }, lang)
}

/** Höchstens so viele Logik-Knoten hintereinander (Schutz vor Endlos-Kreisen ohne Seite) */
export const MAX_NODE_STEPS = 200

/**
 * Einem Ziel folgen: Seite → dorthin wechseln. Logik-Knoten → ausführen und dem passenden
 * Ausgang weiter folgen (Bedingung, Zeit, Springer …). Führt der Weg ins Leere, bleibt man,
 * wo man ist – die Werte-Änderungen unterwegs bleiben aber erhalten.
 */
export function enterTarget(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
  state: GameState,
  target: FlowTarget,
  lang: PlayLanguage = { language: 'de', fallbackLanguage: 'de' },
  /** intern: Kette aus „Beim Betreten“ – dort startet „Beim Betreten“ nicht noch einmal */
  fromOnEnter = false,
): GameState {
  const variables = data.variables ?? EMPTY_VARIABLES
  let current = state
  let t = target
  for (let step = 0; step < MAX_NODE_STEPS && t; step++) {
    if (t.kind === 'page') {
      const pageId = t.pageId
      if (!data.pages.some((p) => p.id === pageId)) return current
      const arrived: GameState = {
        ...current,
        pageId,
        history: current.pageId ? [...current.history, current.pageId] : current.history,
        values: markVisit(
          enterPageMusic(
            current.values,
            data.pages.find((p) => p.id === pageId),
          ),
          pageId,
        ),
      }
      // Eine neue Seite beendet ein laufendes „Warten“
      delete arrived.wait
      const afterRules = applyRules(data, arrived, { kind: 'enterPage', pageId }, lang)
      return fromOnEnter ? afterRules : runOnEnter(data, afterRules, lang)
    }
    const nodeId = t.nodeId
    const node = data.nodes?.find((n) => n.id === nodeId)
    const definition = node && getNodeType(node.type)
    if (!node || !definition) return current
    // „Gilt für“ am Kasten gilt nur, solange er rechnet
    const ctxBefore = current.values[CONTEXT_KEY]
    const raw = definition.run(
      node.props as never,
      {
        data: { ...data, variables },
        values: node.context ? { ...current.values, [CONTEXT_KEY]: node.context } : current.values,
        messages: current.messages,
        ...lang,
      },
      t.input,
    )
    const result = node.context ? { ...raw, values: withContext(raw.values, ctxBefore) } : raw
    const pageBefore = current.pageId
    current = afterValueChange(
      data,
      current.values,
      { ...current, values: result.values, messages: result.messages },
      lang,
    )
    if (current.pageId !== pageBefore) return current
    // Dialog: anhalten – die Seite bleibt, darüber liegt der Dialog
    if (result.wait) return { ...current, dialog: { nodeId: node.id } }
    // Warten: die Seite bleibt, nach der Zeit geht es über den Ausgang weiter
    if (result.pause !== undefined && result.pause > 0) {
      return {
        ...current,
        wait: {
          nodeId: node.id,
          ms: Math.round(result.pause * 1000),
          seq: (current.wait?.seq ?? 0) + 1,
        },
      }
    }
    if (result.then === 'back') return goBack(current)
    t =
      result.then !== undefined
        ? result.then
        : result.output
          ? (node.next[result.output] ?? null)
          : null
  }
  return current
}

/**
 * Etappe 6e: Antwort im Dialog gewählt (`null` = „Weiter“ ohne Antworten) → dem Ausgang folgen.
 * Führt der Ausgang ins Leere, bleibt man auf der Seite.
 */
export function answerDialog(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
  state: GameState,
  answerId: string | null,
  lang: PlayLanguage = { language: 'de', fallbackLanguage: 'de' },
): GameState {
  if (!state.dialog) return state
  const node = data.nodes?.find((n) => n.id === state.dialog!.nodeId)
  const rest: GameState = { ...state }
  delete rest.dialog
  if (!node) return rest
  const target = node.next[answerId ?? 'out'] ?? null
  return target ? enterTarget(data, rest, target, lang) : rest
}

/** Prüfstein: „Beim Betreten: Logik-Kasten starten“ der aktuellen Seite ausführen */
function runOnEnter(data: RunData, state: GameState, lang: PlayLanguage): GameState {
  const page = data.pages.find((p) => p.id === state.pageId)
  if (!page?.onEnter || !data.nodes?.some((n) => n.id === page.onEnter!.nodeId)) return state
  return enterTarget(data, state, page.onEnter, lang, true)
}

/** Prüfstein: Wartezeit eines „Warten“-Kastens ist um → über seinen Ausgang weiter */
export function continueWait(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
  state: GameState,
  lang: PlayLanguage = { language: 'de', fallbackLanguage: 'de' },
): GameState {
  if (!state.wait) return state
  const node = data.nodes?.find((n) => n.id === state.wait!.nodeId)
  const rest: GameState = { ...state }
  delete rest.wait
  const target = node?.next['out'] ?? null
  return target ? enterTarget(data, rest, target, lang) : rest
}

/** Erste Meldung als gelesen markieren */
export function dismissMessage(state: GameState): GameState {
  return state.messages.length === 0 ? state : { ...state, messages: state.messages.slice(1) }
}

const EMPTY_VARIABLES = createVariableFile()

export function goBack(state: GameState): GameState {
  const previous = state.history.at(-1)
  if (!previous) return state
  return {
    ...state,
    pageId: previous,
    history: state.history.slice(0, -1),
    values: markVisit(state.values, previous),
  }
}

/** Prüfstein: wie oft eine Seite schon betreten wurde (für „Beim Wiederkommen überspringen“) */
export function visitCount(values: GameValues, pageId: Id): number {
  const v = values[`$visit.${pageId}`]
  return typeof v === 'number' ? v : 0
}

function markVisit(values: GameValues, pageId: Id): GameValues {
  return { ...values, [`$visit.${pageId}`]: visitCount(values, pageId) + 1 }
}

// ---------------------------------------------------------------------------
// Prüfung vor dem Testen
// ---------------------------------------------------------------------------

export type FlowIssue =
  | { kind: 'noPages' }
  | { kind: 'noStartPage' }
  | { kind: 'buttonWithoutTarget'; pageId: Id; elementId: Id }
  /** Button spult die Zeit vor UND führt direkt in einen Kasten, der sie noch einmal vorspult */
  | { kind: 'doubleTime'; pageId: Id; elementId: Id }
  | { kind: 'targetMissing'; pageId: Id; elementId: Id }
  | { kind: 'unreachablePage'; pageId: Id }
  | { kind: 'nodeOutputOpen'; nodeId: Id; output: string }
  | { kind: 'nodeTargetMissing'; nodeId: Id; output: string }
  | { kind: 'jumpWithoutLanding'; nodeId: Id }
  /** Zufall-Kasten: Zahlen ergeben nicht 100 (sie zählen dann im Verhältnis – nur ein Hinweis) */
  | { kind: 'randomSum'; nodeId: Id; sum: number }
  /** Berechnen-Kasten: Zeile ohne Ziel oder ohne Formel */
  | { kind: 'calcIncomplete'; nodeId: Id; row: number }

type CheckData = Pick<ProjectData, 'project' | 'pages'> &
  Partial<Pick<ProjectData, 'nodes' | 'calendar' | 'rules'>>

function targetExists(data: CheckData, t: FlowTarget): boolean {
  if (!t) return false
  if (t.kind === 'page') return data.pages.some((p) => p.id === t.pageId)
  const node = (data.nodes ?? []).find((n) => n.id === t.nodeId)
  if (!node) return false
  return !t.input || nodeInputs(node).some((i) => i.id === t.input)
}

/** Wohin ein Knoten weiterführen kann */
function nodeTargets(node: LogicNode): FlowTarget[] {
  const out: FlowTarget[] = Object.values(node.next)
  if (node.type === 'jump') out.push(targetFromId((node.props['landingId'] as Id | null) ?? null))
  return out
}

const hasTimeAction = (actions: unknown): boolean =>
  Array.isArray(actions) && actions.some((a) => (a as { type?: string })?.type === 'time')

/**
 * Spult der Weg ab diesem Ziel gleich wieder die Zeit vor? Folgt nur geraden Wegen ohne Abzweig
 * (Absprung → Landepunkt, „Werte ändern“ ohne Zeit) bis zur nächsten Seite.
 */
function advancesTimeNext(nodes: readonly LogicNode[], start: FlowTarget): boolean {
  let t = start
  for (let i = 0; i < 50 && t && t.kind === 'node'; i++) {
    const nodeId = t.nodeId
    const node = nodes.find((n) => n.id === nodeId)
    if (!node) return false
    if (node.type === 'time') return true
    if (node.type === 'jump') {
      t = targetFromId((node.props['landingId'] as Id | null) ?? null)
      continue
    }
    if (node.type === 'landing') {
      t = node.next['out'] ?? null
      continue
    }
    if (node.type === 'actions') {
      const entries = (node.props['entries'] as { id: string; actions: unknown }[]) ?? []
      const input = t.input
      const entry = entries.find((e) => e.id === input) ?? entries[0]
      if (!entry) return false
      if (hasTimeAction(entry.actions)) return true
      t = node.next[entry.id] ?? null
      continue
    }
    return false
  }
  return false
}

/** Findet Wege ins Leere und Seiten, die man nie erreicht. */
export function checkFlow(data: CheckData): FlowIssue[] {
  if (data.pages.length === 0) return [{ kind: 'noPages' }]
  const issues: FlowIssue[] = []
  const nodes = data.nodes ?? []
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
      } else if (!targetExists(data, target))
        issues.push({ kind: 'targetMissing', pageId: page.id, elementId: button.id })
      else if (
        hasTimeAction((button.props as unknown as ButtonProps).actions) &&
        advancesTimeNext(nodes, target)
      )
        issues.push({ kind: 'doubleTime', pageId: page.id, elementId: button.id })
    }
  }
  for (const node of nodes) {
    const definition = getNodeType(node.type)
    if (!definition) continue
    if (node.type === 'jump') {
      const landing = node.props['landingId'] as Id | null
      if (!landing || !nodes.some((n) => n.id === landing && n.type === 'landing'))
        issues.push({ kind: 'jumpWithoutLanding', nodeId: node.id })
    }
    if (node.type === 'random') {
      const rows = (node.props['rows'] as { weight: string }[] | undefined) ?? []
      const numbers = rows.map((r) => Number(r.weight.trim().replace(',', '.')))
      // Nur prüfen, wenn überall feste Zahlen stehen (Formeln kennt man erst im Spiel)
      if (
        rows.length > 0 &&
        rows.every((r) => r.weight.trim() !== '') &&
        numbers.every(Number.isFinite)
      ) {
        const sum = Math.round(numbers.reduce((a, b) => a + b, 0) * 100) / 100
        if (sum !== 100) issues.push({ kind: 'randomSum', nodeId: node.id, sum })
      }
    }
    if (node.type === 'calc') {
      const rows = (node.props['rows'] as { target: string; formula: string }[] | undefined) ?? []
      rows.forEach((r, i) => {
        if (!r.target.trim() || !r.formula.trim())
          issues.push({ kind: 'calcIncomplete', nodeId: node.id, row: i + 1 })
      })
    }
    for (const output of definition.outputs(node.props as never, data, 'de')) {
      const t = node.next[output.id] ?? null
      if (!t) issues.push({ kind: 'nodeOutputOpen', nodeId: node.id, output: output.id })
      else if (!targetExists(data, t))
        issues.push({ kind: 'nodeTargetMissing', nodeId: node.id, output: output.id })
    }
  }

  // Erreichbarkeit: von der Startseite aus allen Zielen folgen (auch durch Logik-Knoten)
  const reached = new Set<string>()
  const queue: FlowTarget[] = start ? [{ kind: 'page', pageId: start.id }] : []
  // Ereignisse im Kalender können ebenfalls auf Seiten springen
  if (data.calendar?.settings.enabled)
    for (const e of data.calendar.events)
      if (e.enabled && e.goto) queue.push({ kind: 'page', pageId: e.goto })
  // … und globale Regeln
  for (const r of data.rules ?? [])
    if (r.enabled && r.goto) queue.push({ kind: 'page', pageId: r.goto })
  while (queue.length > 0) {
    const t = queue.shift()!
    if (!t) continue
    const id = t.kind === 'page' ? t.pageId : t.nodeId
    if (reached.has(id)) continue
    reached.add(id)
    if (t.kind === 'page') {
      const page = data.pages.find((p) => p.id === t.pageId)
      if (page) {
        for (const button of pageButtons(page))
          queue.push(buttonTarget(button as unknown as PageElement))
        if (page.onEnter) queue.push(page.onEnter)
      }
    } else {
      const node = nodes.find((n) => n.id === t.nodeId)
      if (node) queue.push(...nodeTargets(node))
    }
  }
  if (start) {
    for (const page of data.pages)
      if (!reached.has(page.id)) issues.push({ kind: 'unreachablePage', pageId: page.id })
  }
  return issues
}
