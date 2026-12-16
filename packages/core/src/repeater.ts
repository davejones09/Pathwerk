import { registerElementType, type PageElement } from './elements'
import { evaluateCondition, evaluateValue } from './formula'
import { isId, type Id } from './ids'
import { objectsOfType, objectValue, type GameObject } from './objects'
import type { Page } from './pages'
import type { ProjectData } from './project-data'
import { gameEnvironment, type GameValues } from './variables'

/**
 * Wiederholer (Personen, Orte & Objekte, Teil D).
 *
 * Der Wiederholer ist ein Rahmen auf der Seite = **eine Zelle**. Alles, was in diesem Rahmen liegt
 * (Mittelpunkt innerhalb), wird im Spiel für jedes Objekt einer Art wiederholt – nebeneinander
 * in `columns` Spalten, danach in neuen Zeilen. Jede Kopie „gilt für“ ihr Objekt: `{name}`,
 * `{preis}`, Bild aus Objekt, und ein Button macht sein Objekt beim Klick zum aktuellen Objekt.
 */

export interface RepeaterProps {
  /** Art der Objekte, die wiederholt werden */
  typeId: Id | null
  /** Nur Objekte, für die diese Bedingung stimmt (z. B. `nicht besitzt`) – leer = alle */
  filter: string
  /** Sortieren nach Feld (oder `name`) – leer = Reihenfolge der Liste */
  sortBy: string
  descending: boolean
  columns: number
  gapX: number
  gapY: number
  /** Höchstens so viele (0 = alle) */
  maxItems: number
}

export const MAX_REPEATER_COLUMNS = 12

registerElementType<RepeaterProps>({
  type: 'repeater',
  labelKey: 'elements.repeater',
  defaultSize: () => ({ width: 560, height: 320 }),
  createProps: () => ({
    typeId: null,
    filter: '',
    sortBy: '',
    descending: false,
    columns: 3,
    gapX: 40,
    gapY: 40,
    maxItems: 0,
  }),
  validateProps(props) {
    const p = props as Partial<RepeaterProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (p.typeId !== null && !isId(p.typeId, 'objectType')) errors.push('typeId')
    if (typeof p.filter !== 'string') errors.push('filter')
    if (typeof p.sortBy !== 'string') errors.push('sortBy')
    if (typeof p.descending !== 'boolean') errors.push('descending')
    const int = (v: unknown, min: number, max: number) =>
      typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
    if (!int(p.columns, 1, MAX_REPEATER_COLUMNS)) errors.push('columns')
    if (!int(p.gapX, 0, 2000) || !int(p.gapY, 0, 2000)) errors.push('gap')
    if (!int(p.maxItems, 0, 1000)) errors.push('maxItems')
    return errors
  },
  assetIds: () => [],
  mapFormulas: (props, map) => {
    const filter = map(props.filter, 'expression', 'filter')
    return filter === props.filter ? props : { ...props, filter }
  },
})

type Data = Pick<ProjectData, 'variables'> & Partial<ProjectData>

/** Objekte, die ein Wiederholer zeigt – gefiltert, sortiert, begrenzt */
export function repeaterItems(data: Data, values: GameValues, props: RepeaterProps): GameObject[] {
  let items = objectsOfType(data, props.typeId).filter((o) =>
    props.filter.trim() === ''
      ? true
      : evaluateCondition(props.filter, gameEnvironment(data, values, o.id)),
  )
  if (props.sortBy.trim()) {
    const key = (o: GameObject) => {
      const v = objectValue(data, values, o, props.sortBy.trim())
      return v === undefined ? evaluateValue(props.sortBy, gameEnvironment(data, values, o.id)) : v
    }
    items = [...items].sort((a, b) => {
      const x = key(a)
      const y = key(b)
      const cmp =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })
      return props.descending ? -cmp : cmp
    })
  }
  return props.maxItems > 0 ? items.slice(0, props.maxItems) : items
}

const centerInside = (el: PageElement, box: PageElement): boolean => {
  const cx = el.frame.x + el.frame.width / 2
  const cy = el.frame.y + el.frame.height / 2
  return (
    cx >= box.frame.x &&
    cx <= box.frame.x + box.frame.width &&
    cy >= box.frame.y &&
    cy <= box.frame.y + box.frame.height
  )
}

/**
 * Welcher Wiederholer „besitzt“ ein Element? Mittelpunkt in seinem Rahmen **und** in der
 * Ebenenliste über dem Wiederholer; der oberste gewinnt. Unveränderte Vorlagen-Elemente
 * (z. B. Kontostand) gehören nie dazu.
 */
export function repeaterOf(page: Pick<Page, 'elements'>, el: PageElement): PageElement | undefined {
  if (el.type === 'repeater') return undefined
  if (el.fromTemplate && !el.fromTemplate.detached) return undefined
  const index = page.elements.findIndex((e) => e.id === el.id)
  const boxes = page.elements.filter(
    (r, i) => r.type === 'repeater' && (index < 0 || i < index) && centerInside(el, r),
  )
  return boxes[boxes.length - 1]
}

/**
 * Wo ein neuer Wiederholer in die Ebenenliste kommt: unter alles Seiteneigene, aber über die
 * unveränderten Vorlagen-Elemente – so wird vorhandener Inhalt im Rahmen sofort mitkopiert.
 */
export function repeaterInsertIndex(page: Pick<Page, 'elements'>): number {
  let at = 0
  page.elements.forEach((e, i) => {
    if (e.fromTemplate && !e.fromTemplate.detached) at = i + 1
  })
  return at
}

/** Verschiebung der Zelle Nr. `index` (0 = der Rahmen selbst) */
export function cellOffset(repeater: PageElement, index: number): { x: number; y: number } {
  const p = repeater.props as unknown as RepeaterProps
  const col = index % p.columns
  const row = Math.floor(index / p.columns)
  return {
    x: col * (repeater.frame.width + p.gapX),
    y: row * (repeater.frame.height + p.gapY),
  }
}

export interface RepeatedElement {
  element: PageElement
  /** eindeutig je Kopie (für Listen in der Oberfläche) */
  key: string
}

/**
 * Seite für das Spiel aufbereiten: Wiederholer-Rahmen verschwinden, ihre Inhalte werden je Objekt
 * kopiert und verschoben. Jede Kopie bekommt ihr Objekt als „Gilt für“.
 */
export function expandRepeaters(
  data: Data,
  values: GameValues,
  page: Pick<Page, 'elements'>,
): RepeatedElement[] {
  const repeaters = page.elements.filter((e) => e.type === 'repeater')
  if (repeaters.length === 0) return page.elements.map((element) => ({ element, key: element.id }))
  const items = new Map(
    repeaters.map((r) => [r.id, repeaterItems(data, values, r.props as unknown as RepeaterProps)]),
  )
  const out: RepeatedElement[] = []
  for (const el of page.elements) {
    if (el.type === 'repeater') continue
    const owner = repeaterOf(page, el)
    if (!owner) {
      out.push({ element: el, key: el.id })
      continue
    }
    items.get(owner.id)!.forEach((obj, i) => {
      const off = cellOffset(owner, i)
      out.push({
        key: `${el.id}~${obj.id}`,
        element: {
          ...el,
          // „Gilt für“ am Element selbst hat Vorrang (z. B. ein fester Hinweis in jeder Zelle)
          context: el.context ?? obj.id,
          frame: { ...el.frame, x: el.frame.x + off.x, y: el.frame.y + off.y },
        },
      })
    })
  }
  return out
}
