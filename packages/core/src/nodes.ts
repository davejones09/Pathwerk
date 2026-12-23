import { mapActionFormulas, runActions, validateActions, type Action } from './actions'
import { dayInfo, readTime, weekdayName, formatClock, type TimeAction } from './calendar'
import type { Command } from './commands'
import type { FormulaMapper } from './elements'
import type { FlowTarget, Point } from './flow'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { evaluateCondition, evaluateValue } from './formula'
import { pickWeighted } from './random'
import { resolveText, type Language } from './i18n'
import { createId, isId, type Id } from './ids'
import type { Page } from './pages'
import type { ProjectData } from './project-data'
import {
  applyAction,
  CONTEXT_KEY,
  gameEnvironment,
  registerFormulaWalker,
  type GameValues,
} from './variables'

/**
 * Logik-Knoten im Ablauf (Etappe 4d): Bedingung, Werte ändern, Zurück, Zeit vorspulen,
 * Nach Zeit verzweigen, Absprung/Landepunkt (Springer). Jeder Knoten = `knoten/<id>.json`.
 * Grundregel 10: Arten hängen sich über `registerNodeType` ein.
 */

export const NODES_FOLDER = 'knoten'

export interface LogicNode extends VersionedFile {
  id: Id
  type: string
  name: string
  props: Record<string, unknown>
  /** Ausgang → Ziel */
  next: Record<string, FlowTarget>
  /** „Gilt für“: Objekt, für das der Kasten rechnet – `null` = das aktuelle Objekt */
  context?: Id | null
}

export interface NodeOutput {
  id: string
  /** i18n-Schlüssel (Editor) … */
  labelKey?: string
  /** … oder fertiger Text (z. B. Name einer Tageszeit) */
  text?: string
}

/** Ergebnis eines Schritts durch einen Knoten */
export interface NodeStep {
  values: GameValues
  messages: string[]
  /** Weiter über diesen Ausgang … */
  output?: string | null
  /** … oder direkt hierhin ('back' = vorherige Seite) */
  then?: FlowTarget | 'back'
  /** Etappe 6e: hier anhalten (Dialog), bis der Spieler antwortet */
  wait?: boolean
  /** Prüfstein: hier so viele Sekunden warten, dann über `output` weiter */
  pause?: number
}

export interface NodeRunContext {
  data: Pick<ProjectData, 'pages' | 'variables'> & Partial<ProjectData>
  values: GameValues
  messages: string[]
  language: Language
  fallbackLanguage: Language
}

export interface NodeDefinition<P = Record<string, unknown>> {
  type: string
  labelKey: string
  icon: string
  /** Hat einen Eingang (Landepunkte nicht – sie werden nur von Absprüngen erreicht) */
  hasInput: boolean
  create(data: ProjectData): P
  validate(props: unknown): boolean
  outputs(props: P, data: Partial<ProjectData>, language: Language): NodeOutput[]
  /** Mehrere Eingänge (z. B. Einträge in „Werte ändern“). Fehlt es, gibt es genau einen. */
  inputs?(props: P): NodeOutput[]
  mapFormulas?(props: P, map: FormulaMapper): P
  /** `input`: über welchen Eingang man hereinkam (nur bei Kästen mit `inputs`) */
  run(props: P, ctx: NodeRunContext, input?: string): NodeStep
}

const registry = new Map<string, NodeDefinition>()

export function registerNodeType<P>(definition: NodeDefinition<P>): void {
  registry.set(definition.type, definition as unknown as NodeDefinition)
}

export function getNodeType(type: string): NodeDefinition | undefined {
  return registry.get(type)
}

export function nodeTypes(): string[] {
  return [...registry.keys()]
}

export function nodeOutputs(
  node: LogicNode,
  data: Partial<ProjectData>,
  language: Language = 'de',
): NodeOutput[] {
  return getNodeType(node.type)?.outputs(node.props as never, data, language) ?? []
}

/** Eingänge eines Kastens mit mehreren Eingängen – sonst leer (= ein einfacher Eingang) */
export function nodeInputs(node: LogicNode): NodeOutput[] {
  const def = getNodeType(node.type)
  const list = def?.inputs?.(node.props as never) ?? []
  return list.length > 1 ? list : []
}

/** Anzeigename: Absprünge heißen wie ihr Landepunkt (leer, solange keiner gewählt ist). */
export function nodeTitle(node: LogicNode, nodes: readonly LogicNode[]): string {
  if (node.type !== 'jump') return node.name
  const landing = nodes.find((n) => n.id === node.props['landingId'])
  return landing ? landing.name : ''
}

export function isFlowTarget(value: unknown): value is FlowTarget {
  if (value === null) return true
  const t = value as { kind?: unknown; pageId?: unknown; nodeId?: unknown; input?: unknown }
  if (!t || typeof t !== 'object') return false
  if (t.kind === 'page') return isId(t.pageId, 'page')
  if (t.kind === 'node')
    return isId(t.nodeId, 'node') && (t.input === undefined || typeof t.input === 'string')
  return false
}

/** Seiten-ID, Knoten-ID oder „Knoten-ID#Eingang“ → Ziel */
export function targetFromId(id: Id | string | null): FlowTarget {
  if (!id) return null
  const [base, input] = id.split('#') as [Id, string | undefined]
  if (!isId(base, 'node')) return { kind: 'page', pageId: base }
  return input ? { kind: 'node', nodeId: base, input } : { kind: 'node', nodeId: base }
}

/** Schlüssel für Auswahlfelder: wie `targetId`, mit „#Eingang“ bei mehreren Eingängen */
export function targetKey(target: FlowTarget): string | null {
  if (!target) return null
  if (target.kind === 'page') return target.pageId
  return target.input ? `${target.nodeId}#${target.input}` : target.nodeId
}

export function targetId(target: FlowTarget): Id | null {
  if (!target) return null
  return target.kind === 'page' ? target.pageId : target.nodeId
}

export function createNode(data: ProjectData, type: string, name: string): LogicNode {
  const definition = getNodeType(type)
  if (!definition) throw new Error(`unknown node type ${type}`)
  return {
    formatVersion: FORMAT_VERSIONS.node,
    id: createId('node'),
    type,
    name,
    props: definition.create(data) as Record<string, unknown>,
    next: {},
    context: null,
  }
}

export function validateNode(data: unknown): string[] {
  const n = data as Partial<LogicNode> | null
  if (!n || typeof n !== 'object') return ['not-an-object']
  const errors: string[] = []
  if (n.formatVersion !== FORMAT_VERSIONS.node) errors.push('formatVersion')
  if (!isId(n.id, 'node')) errors.push('id')
  if (typeof n.name !== 'string') errors.push('name')
  const definition = typeof n.type === 'string' ? getNodeType(n.type) : undefined
  if (!definition) errors.push('type')
  else if (!definition.validate(n.props)) errors.push('props')
  if (!n.next || typeof n.next !== 'object' || !Object.values(n.next).every(isFlowTarget))
    errors.push('next')
  if (!(n.context === undefined || n.context === null || isId(n.context, 'object')))
    errors.push('context')
  return errors
}

// ---------------------------------------------------------------------------
// Eingebaute Knoten
// ---------------------------------------------------------------------------

export interface ConditionNodeProps {
  condition: string
}

registerNodeType<ConditionNodeProps>({
  type: 'condition',
  labelKey: 'nodes.condition',
  icon: '◆',
  hasInput: true,
  create: () => ({ condition: '' }),
  validate: (p) => typeof (p as ConditionNodeProps)?.condition === 'string',
  outputs: () => [
    { id: 'yes', labelKey: 'nodes.yes' },
    { id: 'no', labelKey: 'nodes.no' },
  ],
  mapFormulas: (p, map) => {
    const condition = map(p.condition, 'expression', 'condition')
    return condition === p.condition ? p : { ...p, condition }
  },
  run: (p, ctx) => ({
    values: ctx.values,
    messages: ctx.messages,
    output: evaluateCondition(p.condition, gameEnvironment(ctx.data, ctx.values)) ? 'yes' : 'no',
  }),
})

/** `$ctx` wieder auf den vorigen Stand setzen */
export function withContext(values: GameValues, ctx: unknown): GameValues {
  const next = { ...values }
  if (typeof ctx === 'string') next[CONTEXT_KEY] = ctx
  else delete next[CONTEXT_KEY]
  return next
}

/** Ein Eintrag in „Werte ändern“: eigener Eingang und Ausgang (beide mit der ID des Eintrags) */
export interface ActionsEntry {
  id: string
  name: string
  actions: Action[]
  /** „Gilt für“ nur für diesen Eintrag (z. B. je Kamera ein Eintrag) – `null` = wie der Kasten */
  context?: Id | null
}

export interface ActionsNodeProps {
  entries: ActionsEntry[]
}

export function createActionsEntry(name = ''): ActionsEntry {
  return { id: `e${createId('node').slice(-8)}`, name, actions: [{ type: 'change', formula: '' }] }
}

function validEntries(p: unknown): boolean {
  const entries = (p as ActionsNodeProps | null)?.entries
  if (!Array.isArray(entries) || entries.length === 0) return false
  const ids = new Set<string>()
  for (const e of entries) {
    if (!e || typeof e.id !== 'string' || e.id === '' || ids.has(e.id)) return false
    if (typeof e.name !== 'string' || !validateActions(e.actions)) return false
    if (!(e.context === undefined || e.context === null || isId(e.context, 'object'))) return false
    ids.add(e.id)
  }
  return true
}

const entryPorts = (p: ActionsNodeProps): NodeOutput[] =>
  p.entries.map((e, i) =>
    e.name.trim()
      ? { id: e.id, text: e.name }
      : p.entries.length === 1
        ? { id: e.id, labelKey: 'nodes.next' }
        : { id: e.id, text: `${i + 1}` },
  )

function runNodeActions(actions: Action[], ctx: NodeRunContext, output = 'out'): NodeStep {
  const rt = runActions(actions, {
    data: ctx.data,
    values: ctx.values,
    messages: ctx.messages,
    language: ctx.language,
    fallbackLanguage: ctx.fallbackLanguage,
  })
  // Ein Ereignis (durch Zeit vorspulen) möchte auf eine Seite springen
  if (rt.goto && ctx.data.pages.some((p) => p.id === rt.goto))
    return {
      values: rt.values,
      messages: rt.messages,
      then: { kind: 'page', pageId: rt.goto },
    }
  return { values: rt.values, messages: rt.messages, output }
}

const OUT: NodeOutput[] = [{ id: 'out', labelKey: 'nodes.next' }]

registerNodeType<ActionsNodeProps>({
  type: 'actions',
  labelKey: 'nodes.actions',
  icon: '✎',
  hasInput: true,
  create: () => ({
    entries: [{ id: 'out', name: '', actions: [{ type: 'change', formula: '' }] }],
  }),
  validate: validEntries,
  outputs: entryPorts,
  inputs: entryPorts,
  mapFormulas: (p, map) => {
    let changed = false
    const entries = p.entries.map((e, i) => {
      const actions = mapActionFormulas(e.actions, map, `entries[${i}].actions`)
      if (actions === e.actions) return e
      changed = true
      return { ...e, actions }
    })
    return changed ? { ...p, entries } : p
  },
  run: (p, ctx, input) => {
    // Unbekannter oder fehlender Eingang → erster Eintrag (bei nur einem Eintrag ohnehin)
    const entry = p.entries.find((e) => e.id === input) ?? p.entries[0]!
    if (!entry.context) return runNodeActions(entry.actions, ctx, entry.id)
    // „Gilt für“ dieses Eintrags gilt nur hier – danach ist wieder das vorige Objekt aktuell
    const before = ctx.values[CONTEXT_KEY]
    const step = runNodeActions(
      entry.actions,
      { ...ctx, values: { ...ctx.values, [CONTEXT_KEY]: entry.context } },
      entry.id,
    )
    return { ...step, values: withContext(step.values, before) }
  },
})

export interface TimeNodeProps {
  action: TimeAction
}

registerNodeType<TimeNodeProps>({
  type: 'time',
  labelKey: 'nodes.time',
  icon: '⏩',
  hasInput: true,
  create: () => ({
    action: { type: 'time', mode: 'nextDay', amount: 1, unit: 'days', target: 0 },
  }),
  validate: (p) => validateActions([(p as TimeNodeProps)?.action]),
  outputs: () => OUT,
  run: (p, ctx) => runNodeActions([p.action], ctx),
})

registerNodeType<Record<string, never>>({
  type: 'back',
  labelKey: 'nodes.back',
  icon: '↩',
  hasInput: true,
  create: () => ({}),
  validate: (p) => typeof p === 'object' && p !== null,
  outputs: () => [],
  run: (_p, ctx) => ({ values: ctx.values, messages: ctx.messages, then: 'back' }),
})

/** Prüfstein: Kasten „Warten“ – wartet ein paar Sekunden und geht dann weiter */
export interface WaitNodeProps {
  /** Sekunden (Formel erlaubt, z. B. `2` oder `zufall(1, 3)`) */
  seconds: string
}

export const MAX_WAIT_SECONDS = 600

registerNodeType<WaitNodeProps>({
  type: 'wait',
  labelKey: 'nodes.wait',
  icon: '⏳',
  hasInput: true,
  create: () => ({ seconds: '2' }),
  validate: (p) =>
    typeof p === 'object' &&
    p !== null &&
    typeof (p as Partial<WaitNodeProps>).seconds === 'string',
  outputs: () => OUT,
  run: (p, ctx) => {
    let seconds: number
    try {
      const v = evaluateValue(p.seconds || '0', gameEnvironment(ctx.data, ctx.values))
      seconds = typeof v === 'number' && Number.isFinite(v) ? v : 0
    } catch {
      seconds = 0
    }
    return {
      values: ctx.values,
      messages: ctx.messages,
      output: 'out',
      pause: Math.max(0, Math.min(MAX_WAIT_SECONDS, seconds)),
    }
  },
  mapFormulas: (p, map) => {
    const seconds = map(p.seconds, 'expression', 'seconds')
    return seconds === p.seconds ? p : { ...p, seconds }
  },
})

export interface ClockRange {
  /** Minuten nach Mitternacht; von ≤ Uhrzeit < bis (über Mitternacht erlaubt) */
  from: number
  to: number
}

export interface TimeBranchProps {
  by: 'daypart' | 'weekday' | 'clock'
  ranges: ClockRange[]
}

export function inClockRange(minute: number, r: ClockRange): boolean {
  return r.from <= r.to ? minute >= r.from && minute < r.to : minute >= r.from || minute < r.to
}

registerNodeType<TimeBranchProps>({
  type: 'timeBranch',
  labelKey: 'nodes.timeBranch',
  icon: '🕑',
  hasInput: true,
  create: (data) => ({
    by:
      data.calendar.settings.unit === 'dayparts'
        ? 'daypart'
        : data.calendar.settings.unit === 'clock'
          ? 'clock'
          : 'weekday',
    ranges: [
      { from: 6 * 60, to: 12 * 60 },
      { from: 12 * 60, to: 18 * 60 },
    ],
  }),
  validate: (p) => {
    const b = p as TimeBranchProps
    return (
      !!b &&
      ['daypart', 'weekday', 'clock'].includes(b.by) &&
      Array.isArray(b.ranges) &&
      b.ranges.every((r) => typeof r.from === 'number' && typeof r.to === 'number')
    )
  },
  outputs: (p, data, language) => {
    if (p.by === 'weekday')
      return [0, 1, 2, 3, 4, 5, 6].map((d) => ({
        id: `w${d}`,
        text: weekdayName(d, language),
      }))
    if (p.by === 'daypart') {
      const parts = data.calendar?.settings.dayparts ?? []
      const main = data.project?.mainLanguage ?? language
      return parts.map((part, i) => ({ id: `p${i}`, text: resolveText(part, language, main) }))
    }
    return [
      ...p.ranges.map((r, i) => ({
        id: `r${i}`,
        text: `${formatClock(r.from)} – ${formatClock(r.to)}`,
      })),
      { id: 'else', labelKey: 'nodes.otherwise' },
    ]
  },
  run: (p, ctx) => {
    const step = { values: ctx.values, messages: ctx.messages }
    const settings = ctx.data.calendar?.settings
    if (!settings?.enabled) return { ...step, output: null }
    const now = readTime(ctx.values, settings)
    if (p.by === 'weekday') return { ...step, output: `w${dayInfo(settings, now.day).weekday}` }
    if (p.by === 'daypart')
      return { ...step, output: settings.unit === 'dayparts' ? `p${now.slot}` : null }
    if (settings.unit !== 'clock') return { ...step, output: 'else' }
    const index = p.ranges.findIndex((r) => inClockRange(now.slot, r))
    return { ...step, output: index === -1 ? 'else' : `r${index}` }
  },
})

/**
 * „Fälle“ (Etappe 5a, Davids Wunsch): mehrere Zeilen „Wenn … dann Werte ändern“ in einem Kasten.
 * Die erste Zeile, deren Bedingung stimmt, führt ihre Aktionen aus und geht über ihren eigenen Ausgang
 * weiter. Stimmt keine, geht es über „Sonst“. Ausgänge heißen nach der festen ID der Zeile, damit
 * Verbindungen beim Umsortieren erhalten bleiben.
 */
export interface CaseRow {
  id: string
  /** Anzeigename am Ausgang (leer = Bedingung wird angezeigt) */
  name: string
  condition: string
  actions: Action[]
}

export interface CasesNodeProps {
  cases: CaseRow[]
}

export function createCaseRow(): CaseRow {
  return { id: `c${createId('node').slice(4, 12)}`, name: '', condition: '', actions: [] }
}

registerNodeType<CasesNodeProps>({
  type: 'cases',
  labelKey: 'nodes.cases',
  icon: '☰',
  hasInput: true,
  create: () => ({ cases: [createCaseRow(), createCaseRow()] }),
  validate: (p) => {
    const c = p as CasesNodeProps
    if (!c || !Array.isArray(c.cases)) return false
    const ids = new Set<string>()
    return c.cases.every((row) => {
      const ok =
        !!row &&
        typeof row.id === 'string' &&
        /^c[a-z0-9]+$/.test(row.id) &&
        !ids.has(row.id) &&
        typeof row.name === 'string' &&
        typeof row.condition === 'string' &&
        validateActions(row.actions)
      ids.add(row.id)
      return ok
    })
  },
  outputs: (p) => [
    ...p.cases.map((row, i) => ({
      id: row.id,
      text: row.name.trim() || row.condition.trim() || `${i + 1}.`,
    })),
    { id: 'else', labelKey: 'nodes.otherwise' },
  ],
  mapFormulas: (p, map) => {
    let changed = false
    const cases = p.cases.map((row, i) => {
      const condition = map(row.condition, 'expression', `cases.${i}.condition`)
      const actions = mapActionFormulas(row.actions, map, `cases.${i}.actions`)
      if (condition === row.condition && actions === row.actions) return row
      changed = true
      return { ...row, condition, actions }
    })
    return changed ? { ...p, cases } : p
  },
  run: (p, ctx) => {
    const env = gameEnvironment(ctx.data, ctx.values)
    // Leere Bedingung = trifft immer zu (wie bei Regeln)
    const row = p.cases.find(
      (r) => r.condition.trim() === '' || evaluateCondition(r.condition, env),
    )
    if (!row) return { values: ctx.values, messages: ctx.messages, output: 'else' }
    const step = runNodeActions(row.actions, ctx)
    return step.then ? step : { ...step, output: row.id }
  },
})

/**
 * „Zufall“ (Etappe 6a): mehrere Ausgänge mit Prozent (oder Formel, z. B. `10 + ruf / 2`).
 * Die Zahlen zählen im Verhältnis zueinander – 70/30 und 7/3 sind gleich. Ergeben alle 0,
 * geht es über den ersten Ausgang. Ausgänge heißen nach der festen ID der Zeile.
 */
export interface RandomRow {
  id: string
  name: string
  weight: string
}

export interface RandomNodeProps {
  rows: RandomRow[]
}

export function createRandomRow(weight = ''): RandomRow {
  return { id: `z${createId('node').slice(4, 12)}`, name: '', weight }
}

/** Gewichte eines Zufalls-Kastens ausrechnen (kaputt/leer = 0) */
export function randomWeights(
  props: RandomNodeProps,
  env: Parameters<typeof evaluateValue>[1],
): number[] {
  return props.rows.map((r) => {
    if (r.weight.trim() === '') return 0
    const v = evaluateValue(r.weight, env)
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0
  })
}

registerNodeType<RandomNodeProps>({
  type: 'random',
  labelKey: 'nodes.random',
  icon: '🎲',
  hasInput: true,
  create: () => ({ rows: [createRandomRow('50'), createRandomRow('50')] }),
  validate: (p) => {
    const r = p as RandomNodeProps
    if (!r || !Array.isArray(r.rows)) return false
    const ids = new Set<string>()
    return r.rows.every((row) => {
      const ok =
        !!row &&
        typeof row.id === 'string' &&
        /^z[a-z0-9]+$/.test(row.id) &&
        !ids.has(row.id) &&
        typeof row.name === 'string' &&
        typeof row.weight === 'string'
      ids.add(row.id)
      return ok
    })
  },
  outputs: (p) =>
    p.rows.map((row, i) => ({
      id: row.id,
      text: `${row.name.trim() || `${i + 1}.`}${row.weight.trim() ? ` · ${row.weight.trim()} %` : ''}`,
    })),
  mapFormulas: (p, map) => {
    let changed = false
    const rows = p.rows.map((row, i) => {
      const weight = map(row.weight, 'expression', `rows.${i}.weight`)
      if (weight === row.weight) return row
      changed = true
      return { ...row, weight }
    })
    return changed ? { ...p, rows } : p
  },
  run: (p, ctx) => {
    const index = pickWeighted(randomWeights(p, gameEnvironment(ctx.data, ctx.values)))
    const row = p.rows[index] ?? p.rows[0]
    return { values: ctx.values, messages: ctx.messages, output: row ? row.id : null }
  },
})

/**
 * „Berechnen“ (Etappe 6a): Zeilen „Wert = Formel“ mit Runden und Grenzen – ohne dass man
 * `begrenzen()` oder `runden()` kennen muss. Z. B. honorar = 150 + foto_aktiv, höchstens 300.
 */
export type RoundMode = 'none' | 'round' | 'down' | 'up'

export interface CalcRow {
  id: string
  /** Variable (oder Objekt-Feld), in die das Ergebnis kommt */
  target: string
  formula: string
  round: RoundMode
  /** Formeln, leer = keine Grenze */
  min: string
  max: string
}

export interface CalcNodeProps {
  rows: CalcRow[]
}

export function createCalcRow(): CalcRow {
  return {
    id: `k${createId('node').slice(4, 12)}`,
    target: '',
    formula: '',
    round: 'none',
    min: '',
    max: '',
  }
}

const ROUND_MODES: readonly RoundMode[] = ['none', 'round', 'down', 'up']

/** Eine Zeile ausrechnen – `null`, wenn sie leer oder kaputt ist */
export function calcRowValue(
  row: CalcRow,
  env: Parameters<typeof evaluateValue>[1],
): number | null {
  if (row.target.trim() === '' || row.formula.trim() === '') return null
  const raw = evaluateValue(row.formula, env)
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  let v = raw
  if (row.round === 'round') v = Math.round(v)
  else if (row.round === 'down') v = Math.floor(v)
  else if (row.round === 'up') v = Math.ceil(v)
  const limit = (src: string): number | null => {
    if (src.trim() === '') return null
    const n = evaluateValue(src, env)
    return typeof n === 'number' && Number.isFinite(n) ? n : null
  }
  const lo = limit(row.min)
  const hi = limit(row.max)
  if (lo !== null) v = Math.max(lo, v)
  if (hi !== null) v = Math.min(hi, v)
  return v
}

registerNodeType<CalcNodeProps>({
  type: 'calc',
  labelKey: 'nodes.calc',
  icon: '🧮',
  hasInput: true,
  create: () => ({ rows: [createCalcRow()] }),
  validate: (p) => {
    const c = p as CalcNodeProps
    if (!c || !Array.isArray(c.rows)) return false
    return c.rows.every(
      (row) =>
        !!row &&
        typeof row.id === 'string' &&
        typeof row.target === 'string' &&
        typeof row.formula === 'string' &&
        ROUND_MODES.includes(row.round) &&
        typeof row.min === 'string' &&
        typeof row.max === 'string',
    )
  },
  outputs: () => [{ id: 'out', labelKey: 'nodes.next' }],
  mapFormulas: (p, map) => {
    let changed = false
    const rows = p.rows.map((row, i) => {
      let next = row
      // Ziel und Formel zusammen als Zuweisung, damit Umbenennen und „Verwendung“ das Schreiben erkennen
      if (row.target.trim() && row.formula.trim()) {
        const joined = `${row.target} = ${row.formula}`
        const out = map(joined, 'action', `rows.${i}`)
        if (out !== joined) {
          const at = out.indexOf(' = ')
          if (at > 0) next = { ...next, target: out.slice(0, at), formula: out.slice(at + 3) }
        }
      } else if (row.formula.trim()) {
        const formula = map(row.formula, 'expression', `rows.${i}.formula`)
        if (formula !== row.formula) next = { ...next, formula }
      }
      const min = map(row.min, 'expression', `rows.${i}.min`)
      const max = map(row.max, 'expression', `rows.${i}.max`)
      if (min !== row.min || max !== row.max) next = { ...next, min, max }
      if (next !== row) changed = true
      return next
    })
    return changed ? { ...p, rows } : p
  },
  run: (p, ctx) => {
    let values = ctx.values
    for (const row of p.rows) {
      const v = calcRowValue(row, gameEnvironment(ctx.data, values))
      if (v === null) continue
      try {
        values = applyAction(ctx.data, values, `${row.target.trim()} = ${v}`)
      } catch {
        // unbekanntes Ziel – „Prüfen“ meldet es
      }
    }
    return { values, messages: ctx.messages, output: 'out' }
  },
})

/** Absprung: führt unsichtbar zu einem Landepunkt (gegen Linien-Wirrwarr) */
export interface JumpNodeProps {
  landingId: Id | null
}

registerNodeType<JumpNodeProps>({
  type: 'jump',
  labelKey: 'nodes.jump',
  icon: '↗',
  hasInput: true,
  create: () => ({ landingId: null }),
  validate: (p) => {
    const id = (p as JumpNodeProps)?.landingId
    return id === null || isId(id, 'node')
  },
  outputs: () => [],
  run: (p, ctx) => ({
    values: ctx.values,
    messages: ctx.messages,
    then: p.landingId ? { kind: 'node', nodeId: p.landingId } : null,
  }),
})

registerNodeType<Record<string, never>>({
  type: 'landing',
  labelKey: 'nodes.landing',
  icon: '⤓',
  hasInput: false,
  create: () => ({}),
  validate: (p) => typeof p === 'object' && p !== null,
  outputs: () => OUT,
  run: (_p, ctx) => ({ values: ctx.values, messages: ctx.messages, output: 'out' }),
})

// Formeln in Knoten (Umbenennen, Prüfen, Übersicht)
registerFormulaWalker((data, map) => {
  if (!data.nodes) return data
  let changed = false
  const nodes = data.nodes.map((node) => {
    const definition = getNodeType(node.type)
    if (!definition?.mapFormulas) return node
    const props = definition.mapFormulas(node.props as never, (src, kind, where) =>
      map(src, kind, { kind: 'node', id: node.id, where }),
    )
    if (props === node.props) return node
    changed = true
    return { ...node, props }
  })
  return changed ? { ...data, nodes } : data
})

// ---------------------------------------------------------------------------
// Befehle
// ---------------------------------------------------------------------------

/** Ersetzt geänderte Seiten/Knoten anhand ihrer ID (andere bleiben, wie sie gerade sind). */
function replaceById<T extends { id: Id }>(list: T[], changed: readonly T[]): T[] {
  if (changed.length === 0) return list
  const map = new Map(changed.map((x) => [x.id, x]))
  return list.map((x) => map.get(x.id) ?? x)
}

export function addNode(data: ProjectData, node: LogicNode, position: Point): Command<ProjectData> {
  const p = { x: Math.round(position.x), y: Math.round(position.y) }
  return {
    labelKey: 'commands.addNode',
    apply: (state) => ({
      ...state,
      nodes: [...state.nodes, node],
      flow: { ...state.flow, positions: { ...state.flow.positions, [node.id]: p } },
    }),
    revert: (state) => {
      const positions = { ...state.flow.positions }
      delete positions[node.id]
      return {
        ...state,
        nodes: state.nodes.filter((n) => n.id !== node.id),
        flow: { ...state.flow, positions },
      }
    },
  }
}

export interface NodeChange {
  name?: string
  props?: Record<string, unknown>
  context?: Id | null
}

export function updateNode(
  data: ProjectData,
  id: Id,
  change: NodeChange,
): Command<ProjectData> | null {
  const before = data.nodes.find((n) => n.id === id)
  if (!before) return null
  const after: LogicNode = {
    ...before,
    ...(change.name !== undefined ? { name: change.name } : {}),
    ...(change.props ? { props: { ...before.props, ...change.props } } : {}),
    ...(change.context !== undefined ? { context: change.context } : {}),
  }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return {
    labelKey: 'commands.updateNode',
    apply: (state) => ({ ...state, nodes: replaceById(state.nodes, [after]) }),
    revert: (state) => ({ ...state, nodes: replaceById(state.nodes, [before]) }),
  }
}

export function setNodeOutput(
  data: ProjectData,
  nodeId: Id,
  output: string,
  target: FlowTarget,
): Command<ProjectData> | null {
  const before = data.nodes.find((n) => n.id === nodeId)
  if (!before) return null
  if (JSON.stringify(before.next[output] ?? null) === JSON.stringify(target)) return null
  const after: LogicNode = { ...before, next: { ...before.next, [output]: target } }
  return {
    labelKey: target ? 'commands.connectButton' : 'commands.disconnectButton',
    apply: (state) => ({ ...state, nodes: replaceById(state.nodes, [after]) }),
    revert: (state) => ({ ...state, nodes: replaceById(state.nodes, [before]) }),
  }
}

const pointsTo = (t: unknown, ids: Set<string>): boolean =>
  isFlowTarget(t) && t !== null && t.kind === 'node' && ids.has(t.nodeId)

/** Knoten löschen. Buttons und Knoten, die dorthin führten, verlieren ihr Ziel (Rückgängig stellt alles wieder her). */
export function removeNodes(data: ProjectData, ids: readonly Id[]): Command<ProjectData> | null {
  const gone = new Set<string>(ids.filter((id) => data.nodes.some((n) => n.id === id)))
  if (gone.size === 0) return null
  const removed = data.nodes.map((n, index) => ({ n, index })).filter(({ n }) => gone.has(n.id))
  const positions = Object.fromEntries(
    [...gone].filter((id) => data.flow.positions[id]).map((id) => [id, data.flow.positions[id]!]),
  )

  // Verweise aufräumen
  const pagesBefore: Page[] = []
  const pagesAfter: Page[] = []
  for (const page of data.pages) {
    let changed = false
    const elements = page.elements.map((el) => {
      const target = (el.props as { target?: unknown }).target
      if (el.type !== 'button' || !pointsTo(target, gone)) return el
      changed = true
      return { ...el, props: { ...el.props, target: null } }
    })
    if (changed) {
      pagesBefore.push(page)
      pagesAfter.push({ ...page, elements })
    }
  }
  const nodesBefore: LogicNode[] = []
  const nodesAfter: LogicNode[] = []
  for (const node of data.nodes) {
    if (gone.has(node.id)) continue
    let next = node.next
    for (const [key, t] of Object.entries(node.next))
      if (pointsTo(t, gone)) next = { ...next, [key]: null }
    let props = node.props
    if (node.type === 'jump' && gone.has(String(props['landingId'])))
      props = { ...props, landingId: null }
    if (next !== node.next || props !== node.props) {
      nodesBefore.push(node)
      nodesAfter.push({ ...node, next, props })
    }
  }

  return {
    labelKey: 'commands.deleteNode',
    apply: (state) => {
      const pos = { ...state.flow.positions }
      for (const id of gone) delete pos[id]
      return {
        ...state,
        pages: replaceById(state.pages, pagesAfter),
        nodes: replaceById(
          state.nodes.filter((n) => !gone.has(n.id)),
          nodesAfter,
        ),
        flow: { ...state.flow, positions: pos },
      }
    },
    revert: (state) => {
      const nodes = replaceById(state.nodes, nodesBefore)
      for (const { n, index } of removed) nodes.splice(Math.min(index, nodes.length), 0, n)
      return {
        ...state,
        pages: replaceById(state.pages, pagesBefore),
        nodes,
        flow: { ...state.flow, positions: { ...state.flow.positions, ...positions } },
      }
    },
  }
}

/** Neuen Landepunkt anlegen und den Absprung gleich damit verbinden (ein Rückgängig-Schritt). */
export function addLandingFor(
  data: ProjectData,
  jumpId: Id,
  name: string,
  position: Point,
): Command<ProjectData> | null {
  const jump = data.nodes.find((n) => n.id === jumpId && n.type === 'jump')
  if (!jump) return null
  const landing = createNode(data, 'landing', name)
  const add = addNode(data, landing, position)
  const after: LogicNode = { ...jump, props: { ...jump.props, landingId: landing.id } }
  return {
    labelKey: 'commands.addNode',
    apply: (state) => {
      const s = add.apply(state)
      return { ...s, nodes: replaceById(s.nodes, [after]) }
    },
    revert: (state) => add.revert({ ...state, nodes: replaceById(state.nodes, [jump]) }),
  }
}

/**
 * Eintrag aus „Werte ändern“ entfernen. Buttons, Kästen und Regeln, die auf genau diesen Eingang
 * zeigten, verlieren ihr Ziel; der Ausgang des Eintrags verschwindet. Rückgängig stellt alles her.
 */
export function removeActionsEntry(
  data: ProjectData,
  nodeId: Id,
  entryId: string,
): Command<ProjectData> | null {
  const node = data.nodes.find((n) => n.id === nodeId)
  const props = node?.props as ActionsNodeProps | undefined
  if (!node || node.type !== 'actions' || !props || props.entries.length <= 1) return null
  if (!props.entries.some((e) => e.id === entryId)) return null
  const hits = (t: unknown): boolean =>
    isFlowTarget(t) && t !== null && t.kind === 'node' && t.nodeId === nodeId && t.input === entryId
  const pagesBefore: Page[] = []
  const pagesAfter: Page[] = []
  for (const page of data.pages) {
    let changed = false
    const elements = page.elements.map((el) => {
      if (el.type !== 'button' || !hits((el.props as { target?: unknown }).target)) return el
      changed = true
      return { ...el, props: { ...el.props, target: null } }
    })
    if (changed) {
      pagesBefore.push(page)
      pagesAfter.push({ ...page, elements })
    }
  }
  const nodesBefore: LogicNode[] = []
  const nodesAfter: LogicNode[] = []
  for (const n of data.nodes) {
    let next = n.next
    for (const [key, t] of Object.entries(n.next)) if (hits(t)) next = { ...next, [key]: null }
    let p = n.props
    if (n.id === nodeId) {
      next = Object.fromEntries(Object.entries(next).filter(([key]) => key !== entryId))
      p = { ...p, entries: props.entries.filter((e) => e.id !== entryId) }
    }
    if (next !== n.next || p !== n.props) {
      nodesBefore.push(n)
      nodesAfter.push({ ...n, next, props: p })
    }
  }
  return {
    labelKey: 'commands.removeEntry',
    apply: (state) => ({
      ...state,
      pages: replaceById(state.pages, pagesAfter),
      nodes: replaceById(state.nodes, nodesAfter),
    }),
    revert: (state) => ({
      ...state,
      pages: replaceById(state.pages, pagesBefore),
      nodes: replaceById(state.nodes, nodesBefore),
    }),
  }
}
