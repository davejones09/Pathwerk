import { registerElementType, type FormulaMapper } from './elements'
import { evaluateValue, type FormulaEnvironment } from './formula'
import { resolveText, type Language, type LocalizedText } from './i18n'
import { isId, type Id } from './ids'
import type { Page } from './pages'
import type { ProjectData } from './project-data'
import { repeaterItems } from './repeater'
import { TIME_DAY } from './calendar'
import { gameEnvironment, type GameValues } from './variables'

/**
 * Etappe 6b (Davids Wunsch, z. B. für Kampfsysteme): Balken-Anzeige und Diagramme.
 * Beide rechnen mit Formeln – im Spiel mit den aktuellen Werten, im Editor mit den Startwerten.
 */

const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// ---------------------------------------------------------------------------
// Balken
// ---------------------------------------------------------------------------

export type BarShape = 'horizontal' | 'vertical' | 'ring'
export type BarLabel = 'none' | 'value' | 'valueMax' | 'percent'

export interface BarProps {
  /** Formel für den aktuellen Wert, z. B. `leben` */
  value: string
  /** Formel für den vollen Balken, z. B. `leben_max` (leer = 100) */
  max: string
  shape: BarShape
  fillColor: string
  backColor: string
  /** Unter diesem Anteil (in %) wird der Balken `lowColor` – 0 = nie */
  lowBelow: number
  lowColor: string
  /** Unter diesem Anteil (in %) wird der Balken `midColor` – 0 = nie */
  midBelow: number
  midColor: string
  borderRadius: number
  /** Dicke des Rings in px */
  ringWidth: number
  label: BarLabel
  textColor: string
  fontSize: number
  fontFamily: string
  /** Weich zum neuen Wert gleiten */
  animate: boolean
}

const BAR_SHAPES: readonly BarShape[] = ['horizontal', 'vertical', 'ring']
const BAR_LABELS: readonly BarLabel[] = ['none', 'value', 'valueMax', 'percent']

registerElementType<BarProps>({
  type: 'bar',
  labelKey: 'elements.bar',
  defaultSize: () => ({ width: 600, height: 56 }),
  createProps: () => ({
    value: '',
    max: '100',
    shape: 'horizontal',
    fillColor: '#4caf6e',
    backColor: '#2a2d33',
    lowBelow: 25,
    lowColor: '#d9534f',
    midBelow: 50,
    midColor: '#e0a030',
    borderRadius: 12,
    ringWidth: 24,
    label: 'valueMax',
    textColor: '#ffffff',
    fontSize: 28,
    fontFamily: 'Inter',
    animate: true,
  }),
  validateProps(props) {
    const p = props as Partial<BarProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    for (const k of ['value', 'max', 'fontFamily'] as const)
      if (typeof p[k] !== 'string') errors.push(k)
    if (!BAR_SHAPES.includes(p.shape as BarShape)) errors.push('shape')
    if (!BAR_LABELS.includes(p.label as BarLabel)) errors.push('label')
    for (const k of ['fillColor', 'backColor', 'lowColor', 'midColor', 'textColor'] as const)
      if (!isColor(p[k])) errors.push(k)
    for (const k of ['lowBelow', 'midBelow', 'borderRadius', 'ringWidth', 'fontSize'] as const)
      if (!isNum(p[k]) || (p[k] as number) < 0) errors.push(k)
    if (typeof p.animate !== 'boolean') errors.push('animate')
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map) => {
    const value = map(p.value, 'expression', 'value')
    const max = map(p.max, 'expression', 'max')
    return value === p.value && max === p.max ? p : { ...p, value, max }
  },
})

export interface BarState {
  value: number
  max: number
  /** 0 … 1 */
  fraction: number
  color: string
  text: string
}

/** Balken ausrechnen. Ohne Werte (Editor ohne Formel) zeigt er zwei Drittel als Beispiel. */
export function barState(p: BarProps, env: FormulaEnvironment | null): BarState {
  const num = (src: string, fallback: number): number => {
    if (!env || src.trim() === '') return fallback
    const v = evaluateValue(src, env)
    return isNum(v) ? v : fallback
  }
  const max = Math.max(0, num(p.max, 100)) || 100
  const value = p.value.trim() === '' || !env ? max * 0.66 : num(p.value, 0)
  const fraction = Math.max(0, Math.min(1, value / max))
  const pct = fraction * 100
  let color = p.fillColor
  if (p.midBelow > 0 && pct < p.midBelow) color = p.midColor
  if (p.lowBelow > 0 && pct < p.lowBelow) color = p.lowColor
  const round = (n: number): string => String(Math.round(n * 10) / 10)
  const text =
    p.label === 'value'
      ? round(value)
      : p.label === 'valueMax'
        ? `${round(value)} / ${round(max)}`
        : p.label === 'percent'
          ? `${Math.round(pct)} %`
          : ''
  return { value, max, fraction, color, text }
}

// ---------------------------------------------------------------------------
// Diagramme
// ---------------------------------------------------------------------------

export type ChartKind = 'columns' | 'bars' | 'line'
export type ChartSource = 'objects' | 'values' | 'history'
export type HistoryMode = 'day' | 'change'

export interface ChartRow {
  id: string
  label: LocalizedText
  formula: string
}

export interface ChartProps {
  kind: ChartKind
  source: ChartSource
  // Quelle „Objekte“ – wie beim Wiederholer
  typeId: Id | null
  /** Formel je Objekt, z. B. `foto` oder `staerke * 2` */
  field: string
  filter: string
  sortBy: string
  descending: boolean
  maxItems: number
  // Quelle „eigene Werte“
  rows: ChartRow[]
  // Quelle „Verlauf“
  /** Name des Werts, z. B. `geld` */
  history: string
  /** Wann ein neuer Punkt dazukommt */
  record: HistoryMode
  /** Wie viele der letzten Punkte gezeigt werden */
  points: number
  /** Höchster Wert der Achse (Formel), leer = automatisch */
  max: string
  color: string
  gridColor: string
  textColor: string
  fontSize: number
  fontFamily: string
  showValues: boolean
  showLabels: boolean
}

const KINDS: readonly ChartKind[] = ['columns', 'bars', 'line']
const SOURCES: readonly ChartSource[] = ['objects', 'values', 'history']
const MODES: readonly HistoryMode[] = ['day', 'change']

export function createChartRow(n: number): ChartRow {
  return { id: `r${n}${Math.random().toString(36).slice(2, 8)}`, label: {}, formula: '' }
}

registerElementType<ChartProps>({
  type: 'chart',
  labelKey: 'elements.chart',
  defaultSize: () => ({ width: 800, height: 450 }),
  createProps: () => ({
    kind: 'columns',
    source: 'values',
    typeId: null,
    field: '',
    filter: '',
    sortBy: '',
    descending: false,
    maxItems: 0,
    rows: [],
    history: '',
    record: 'day',
    points: 30,
    max: '',
    color: '#c25a12',
    gridColor: '#ffffff33',
    textColor: '#ffffff',
    fontSize: 22,
    fontFamily: 'Inter',
    showValues: true,
    showLabels: true,
  }),
  validateProps(props) {
    const p = props as Partial<ChartProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (!KINDS.includes(p.kind as ChartKind)) errors.push('kind')
    if (!SOURCES.includes(p.source as ChartSource)) errors.push('source')
    if (!(p.typeId === null || isId(p.typeId, 'objectType'))) errors.push('typeId')
    for (const k of ['field', 'filter', 'sortBy', 'history', 'max', 'fontFamily'] as const)
      if (typeof p[k] !== 'string') errors.push(k)
    if (typeof p.descending !== 'boolean') errors.push('descending')
    for (const k of ['maxItems', 'points', 'fontSize'] as const)
      if (!isNum(p[k]) || (p[k] as number) < 0) errors.push(k)
    if (!MODES.includes(p.record as HistoryMode)) errors.push('record')
    if (
      !Array.isArray(p.rows) ||
      !p.rows.every(
        (r) =>
          !!r &&
          typeof r.id === 'string' &&
          typeof r.formula === 'string' &&
          typeof r.label === 'object' &&
          r.label !== null,
      )
    )
      errors.push('rows')
    for (const k of ['color', 'gridColor', 'textColor'] as const) if (!isColor(p[k])) errors.push(k)
    for (const k of ['showValues', 'showLabels'] as const)
      if (typeof p[k] !== 'boolean') errors.push(k)
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map: FormulaMapper) => {
    let changed = false
    const m = (src: string, where: string): string => {
      const out = map(src, 'expression', where)
      if (out !== src) changed = true
      return out
    }
    const field = m(p.field, 'field')
    const filter = m(p.filter, 'filter')
    const max = m(p.max, 'max')
    const history = m(p.history, 'history')
    const rows = p.rows.map((r, i) => {
      const formula = m(r.formula, `rows.${i}.formula`)
      return formula === r.formula ? r : { ...r, formula }
    })
    return changed ? { ...p, field, filter, max, history, rows } : p
  },
})

export interface ChartPoint {
  label: string
  value: number
}

type Data = Pick<ProjectData, 'variables'> & Partial<ProjectData>

/** Schlüssel im Spielstand, unter dem der Verlauf eines Werts liegt */
export const historyKey = (mode: HistoryMode, name: string): string => `$hist.${mode}.${name}`

/** Höchstens so viele Punkte je Verlauf im Spielstand (ein Spieljahr) */
export const MAX_HISTORY = 365

/** Daten eines Diagramms */
export function chartData(
  data: Data,
  values: GameValues,
  p: ChartProps,
  language: Language,
  fallbackLanguage: Language = language,
): ChartPoint[] {
  const num = (v: unknown): number => (isNum(v) ? v : 0)
  if (p.source === 'objects') {
    const items = repeaterItems(data, values, {
      typeId: p.typeId,
      filter: p.filter,
      sortBy: p.sortBy,
      descending: p.descending,
      columns: 1,
      gapX: 0,
      gapY: 0,
      maxItems: p.maxItems,
    })
    return items.map((o) => ({
      label: resolveText(o.name, language, fallbackLanguage) || o.key,
      value: p.field.trim() ? num(evaluateValue(p.field, gameEnvironment(data, values, o.id))) : 0,
    }))
  }
  if (p.source === 'values') {
    const env = gameEnvironment(data, values)
    return p.rows.map((r, i) => ({
      label: resolveText(r.label, language, fallbackLanguage) || r.formula || `${i + 1}`,
      value: r.formula.trim() ? num(evaluateValue(r.formula, env)) : 0,
    }))
  }
  const list = values[historyKey(p.record, p.history.trim())]
  const all = Array.isArray(list) ? list.map(num) : []
  const shown = p.points > 0 ? all.slice(-p.points) : all
  const offset = all.length - shown.length
  return shown.map((value, i) => ({ label: String(offset + i + 1), value }))
}

/** Höchster Wert der Achse: Formel oder automatisch (größter Wert, mindestens 1) */
export function chartMax(
  p: ChartProps,
  points: readonly ChartPoint[],
  env: FormulaEnvironment | null,
): number {
  if (p.max.trim() && env) {
    const v = evaluateValue(p.max, env)
    if (isNum(v) && v > 0) return v
  }
  const top = Math.max(0, ...points.map((pt) => pt.value))
  return top > 0 ? top : 1
}

/** Welche Werte haben einen Verlauf? (aus allen Diagrammen auf Seiten und Vorlagen) */
export function historySources(
  data: Pick<ProjectData, 'pages'> & Partial<ProjectData>,
): { name: string; mode: HistoryMode }[] {
  const out = new Map<string, { name: string; mode: HistoryMode }>()
  const boards: readonly Page[] = [...data.pages, ...(data.templates ?? [])]
  for (const page of boards)
    for (const el of page.elements) {
      if (el.type !== 'chart') continue
      const p = el.props as unknown as ChartProps
      const name = p.history.trim()
      if (p.source === 'history' && name)
        out.set(historyKey(p.record, name), { name, mode: p.record })
    }
  return [...out.values()]
}

/**
 * Verlauf mitschreiben: „bei jeder Änderung“ → neuer Punkt, wenn sich der Wert geändert hat;
 * „jeden Tag“ → je vergangenem Spieltag ein Punkt (mit dem aktuellen Wert). Fehlt der Verlauf
 * noch, beginnt er mit dem aktuellen Wert.
 */
export function recordHistory(
  data: Pick<ProjectData, 'pages'> & Data,
  before: GameValues | null,
  after: GameValues,
): GameValues {
  const sources = historySources(data)
  if (sources.length === 0) return after
  const env = gameEnvironment(data, after)
  let next = after
  const dayBefore = before && isNum(before[TIME_DAY]) ? (before[TIME_DAY] as number) : null
  const dayAfter = isNum(after[TIME_DAY]) ? (after[TIME_DAY] as number) : null
  for (const { name, mode } of sources) {
    const key = historyKey(mode, name)
    const v = evaluateValue(name, env)
    if (!isNum(v)) continue
    const list = Array.isArray(next[key]) ? (next[key] as number[]) : null
    let out: number[] | null = null
    if (!list) out = [v]
    else if (mode === 'change') {
      if (list[list.length - 1] !== v) out = [...list, v]
    } else if (dayBefore !== null && dayAfter !== null && dayAfter > dayBefore) {
      const days = Math.min(MAX_HISTORY, dayAfter - dayBefore)
      out = [...list, ...Array.from({ length: days }, () => v)]
    } else if (list.length > 0 && list[list.length - 1] !== v) {
      // Gleicher Tag: der letzte Punkt zeigt den Stand am Ende des Tages
      out = [...list.slice(0, -1), v]
    }
    if (out) next = { ...next, [key]: out.slice(-MAX_HISTORY) }
  }
  return next
}
