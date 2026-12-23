import type { Command } from './commands'
import { getElementType, type FormulaMapper } from './elements'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import {
  computeAssignment,
  isValidName,
  renameInFormula,
  renameInTemplate,
  toText,
  truthy,
  typeOf,
  type FormulaEnvironment,
  type FormulaKind,
  type Value,
  type ValueType,
} from './formula'
import { createId, isId, type Id } from './ids'
import type { ProjectData } from './project-data'
import type { Page } from './pages'

/**
 * Variablen: Werte, die sich im Spiel ändern (Geld, Ruf, Kamera …).
 * Gespeichert in `variablen.json`. Formeln benutzen den Namen, alles andere die feste ID.
 */

export const VARIABLES_FILE = 'variablen.json'

export type VariableType = ValueType
export const VARIABLE_TYPES: readonly VariableType[] = ['number', 'text', 'bool', 'list']

export interface Variable {
  id: Id
  name: string
  type: VariableType
  /** Wert beim Spielstart */
  initial: Value
  /** Nur bei Zahlen: Grenzen, die nie über-/unterschritten werden (`null` = keine) */
  min: number | null
  max: number | null
  /** Notiz für den Entwickler (wird im Spiel nicht gezeigt) */
  description: string
  /** Davids Wunsch: Gruppe/Tab im Reiter „Variablen“ – nur zur Ordnung (fehlt/leer = keine) */
  group?: string
}

export interface VariableFile extends VersionedFile {
  variables: Variable[]
  /** Angelegte Gruppen (Tabs) in ihrer Reihenfolge – auch leere (fehlt = keine) */
  groups?: string[]
}

export function createVariableFile(): VariableFile {
  return { formatVersion: FORMAT_VERSIONS.variables, variables: [] }
}

export function defaultValue(type: VariableType): Value {
  switch (type) {
    case 'number':
      return 0
    case 'text':
      return ''
    case 'bool':
      return false
    case 'list':
      return []
  }
}

export function createVariable(
  name: string,
  type: VariableType = 'number',
  initial: Value = defaultValue(type),
): Variable {
  return {
    id: createId('variable'),
    name: name.trim(),
    type,
    initial: coerceValue(initial, type),
    min: null,
    max: null,
    description: '',
  }
}

/** Wert in die Art der Variable umwandeln (z. B. Text „12“ → Zahl 12). */
export function coerceValue(value: Value, type: VariableType): Value {
  switch (type) {
    case 'number': {
      if (typeof value === 'number') return Number.isFinite(value) ? value : 0
      if (typeof value === 'boolean') return value ? 1 : 0
      if (Array.isArray(value)) return value.length
      const n = Number(value.replace(',', '.'))
      return Number.isFinite(n) ? n : 0
    }
    case 'text':
      return toText(value)
    case 'bool':
      return truthy(value)
    case 'list':
      return Array.isArray(value) ? value : value === '' ? [] : [value]
  }
}

/** Wert passend machen: richtige Art und innerhalb von Min/Max. */
export function fitValue(variable: Pick<Variable, 'type' | 'min' | 'max'>, value: Value): Value {
  const v = coerceValue(value, variable.type)
  if (typeof v !== 'number') return v
  let n = v
  if (variable.min !== null) n = Math.max(variable.min, n)
  if (variable.max !== null) n = Math.min(variable.max, n)
  return n
}

export type NameProblem = 'empty' | 'invalid' | 'taken' | 'reserved'

/** Ist der Name für eine Variable in Ordnung? `reserved` = von Pathwerk belegt (z. B. Kalender). */
export function variableNameProblem(
  name: string,
  variables: readonly Variable[],
  exceptId: Id | null = null,
  reserved: readonly string[] = [],
): NameProblem | null {
  const trimmed = name.trim()
  if (trimmed === '') return 'empty'
  if (!isValidName(trimmed)) return 'invalid'
  const lower = trimmed.toLowerCase()
  if (reserved.some((r) => r.toLowerCase() === lower)) return 'reserved'
  if (variables.some((v) => v.id !== exceptId && v.name.toLowerCase() === lower)) return 'taken'
  return null
}

export function validateVariableFile(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return ['not-an-object']
  const f = data as Partial<VariableFile>
  const errors: string[] = []
  if (f.formatVersion !== FORMAT_VERSIONS.variables) errors.push('formatVersion')
  if (!Array.isArray(f.variables)) return [...errors, 'variables']
  if (
    f.groups !== undefined &&
    !(Array.isArray(f.groups) && f.groups.every((g) => typeof g === 'string'))
  )
    errors.push('groups')
  const names = new Set<string>()
  f.variables.forEach((v, i) => {
    const ok =
      v &&
      isId(v.id, 'variable') &&
      typeof v.name === 'string' &&
      isValidName(v.name) &&
      !names.has(v.name.toLowerCase()) &&
      VARIABLE_TYPES.includes(v.type) &&
      v.initial !== undefined &&
      typeOf(v.initial) === v.type &&
      (v.min === null || typeof v.min === 'number') &&
      (v.max === null || typeof v.max === 'number') &&
      typeof v.description === 'string' &&
      (v.group === undefined || typeof v.group === 'string')
    if (!ok) errors.push(`variables[${i}]`)
    else names.add(v.name.toLowerCase())
  })
  return errors
}

export function findVariable(variables: readonly Variable[], name: string): Variable | undefined {
  const lower = name.toLowerCase()
  return variables.find((v) => v.name.toLowerCase() === lower)
}

// ---------------------------------------------------------------------------
// Alle Formeln im Projekt (Umbenennen, Prüfen, Übersicht)
// ---------------------------------------------------------------------------

/** Wo eine Formel steht */
export interface FormulaLocation {
  pageId: Id
  elementId: Id
  /** z. B. „text.de“, „label.en“, „condition“ */
  where: string
}

/** Zusätzliche Stellen mit Formeln (Regeln, Knoten, Ereignisse …) hängen sich hier ein. */
type ProjectFormulaWalker = (
  data: ProjectData,
  map: (src: string, kind: FormulaKind, location: FormulaLocation | GenericLocation) => string,
) => ProjectData

/** Ort einer Formel außerhalb von Seiten (z. B. in einer Regel) */
export interface GenericLocation {
  kind: string
  id: Id
  where: string
}

const walkers: ProjectFormulaWalker[] = []

export function registerFormulaWalker(walker: ProjectFormulaWalker): void {
  walkers.push(walker)
}

/** Alle Formeln im Projekt durchgehen und bei Bedarf ändern. Unverändertes bleibt dasselbe Objekt. */
export function mapProjectFormulas(
  data: ProjectData,
  map: (src: string, kind: FormulaKind, location: FormulaLocation | GenericLocation) => string,
): ProjectData {
  // Seiten und Layout-Vorlagen (Etappe 4½) – bei Vorlagen ist `pageId` die Vorlagen-ID
  const mapBoards = <B extends Page>(boards: readonly B[]): B[] | null => {
    let changed = false
    const out = boards.map((page) => {
      let pageChanged = false
      const elements = page.elements.map((el) => {
        const definition = getElementType(el.type)
        let next = el
        const elementMap: FormulaMapper = (src, kind, where) =>
          map(src, kind, { pageId: page.id, elementId: el.id, where })
        if (definition?.mapFormulas) {
          const props = definition.mapFormulas(el.props as never, elementMap)
          if (props !== el.props) next = { ...next, props }
        }
        const visibleIf = elementMap(el.visibleIf, 'expression', 'visibleIf')
        if (visibleIf !== el.visibleIf) next = { ...next, visibleIf }
        const chance = elementMap(el.chance ?? '', 'expression', 'chance')
        if (chance !== (el.chance ?? '')) next = { ...next, chance }
        if (next !== el) pageChanged = true
        return next
      })
      if (!pageChanged) return page
      changed = true
      return { ...page, elements }
    })
    return changed ? out : null
  }
  const pages = mapBoards(data.pages)
  const templates = data.templates ? mapBoards(data.templates) : null
  let result: ProjectData = data
  if (pages) result = { ...result, pages }
  if (templates) result = { ...result, templates }
  for (const walker of walkers) result = walker(result, map)
  return result
}

/** Liste aller Formeln mit Ort (nur lesen). */
export function listProjectFormulas(
  data: ProjectData,
): { src: string; kind: FormulaKind; location: FormulaLocation | GenericLocation }[] {
  const out: { src: string; kind: FormulaKind; location: FormulaLocation | GenericLocation }[] = []
  mapProjectFormulas(data, (src, kind, location) => {
    if (src.trim() !== '') out.push({ src, kind, location })
    return src
  })
  return out
}

// ---------------------------------------------------------------------------
// Befehle (Grundregel 6)
// ---------------------------------------------------------------------------

function setVariables(
  labelKey: string,
  data: ProjectData,
  next: Variable[],
  extra?: (state: ProjectData, forward: boolean) => ProjectData,
): Command<ProjectData> {
  const before = data.variables.variables
  return {
    labelKey,
    apply: (state) => {
      const s = { ...state, variables: { ...state.variables, variables: next } }
      return extra ? extra(s, true) : s
    },
    revert: (state) => {
      const s = { ...state, variables: { ...state.variables, variables: before } }
      return extra ? extra(s, false) : s
    },
  }
}

/** Davids Wunsch: Gruppen (Tabs) im Reiter „Variablen“ setzen – Name ändern zieht die Variablen mit */
export function setVariableGroups(
  data: ProjectData,
  groups: string[],
  rename?: { from: string; to: string },
): Command<ProjectData> | null {
  const before = data.variables
  const cleaned = [...new Set(groups.map((g) => g.trim()).filter(Boolean))]
  const variables = rename
    ? before.variables.map((v) => (v.group === rename.from ? { ...v, group: rename.to } : v))
    : before.variables
  const after: VariableFile = { ...before, groups: cleaned, variables }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return {
    labelKey: 'commands.variableGroups',
    apply: (state) => ({ ...state, variables: after }),
    revert: (state) => ({ ...state, variables: before }),
  }
}

export function addVariable(data: ProjectData, variable: Variable): Command<ProjectData> {
  return setVariables('commands.addVariable', data, [...data.variables.variables, variable])
}

export function removeVariable(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.variables.variables.some((v) => v.id === id)) return null
  return setVariables(
    'commands.removeVariable',
    data,
    data.variables.variables.filter((v) => v.id !== id),
  )
}

export type VariableChange = Partial<Omit<Variable, 'id'>>

/**
 * Variable ändern. Neuer Name → alle Formeln im Projekt werden mit umbenannt.
 * Neue Art oder neue Grenzen → der Startwert wird passend gemacht.
 */
export function updateVariable(
  data: ProjectData,
  id: Id,
  change: VariableChange,
): Command<ProjectData> | null {
  const before = data.variables.variables.find((v) => v.id === id)
  if (!before) return null
  const merged: Variable = { ...before, ...change }
  if (change.name !== undefined) merged.name = change.name.trim()
  if (merged.type !== 'number') {
    merged.min = null
    merged.max = null
  }
  if (merged.min !== null && merged.max !== null && merged.min > merged.max) {
    ;[merged.min, merged.max] = [merged.max, merged.min]
  }
  merged.initial = fitValue(merged, merged.initial)
  if (JSON.stringify(merged) === JSON.stringify(before)) return null

  const next = data.variables.variables.map((v) => (v.id === id ? merged : v))
  const renamed = merged.name !== before.name
  if (!renamed) return setVariables('commands.updateVariable', data, next)

  // Umbenennen: alle Formeln vorher/nachher festhalten, damit Rückgängig exakt zurückgeht
  const pagesBefore = data
  const pagesAfter = mapProjectFormulas(data, (src, kind) =>
    kind === 'template'
      ? renameInTemplate(src, before.name, merged.name)
      : renameInFormula(src, before.name, merged.name),
  )
  return setVariables('commands.renameVariable', data, next, (state, forward) => {
    const source = forward ? pagesAfter : pagesBefore
    // Alles außer den Variablen selbst aus dem passenden Stand übernehmen
    return { ...source, variables: state.variables, project: state.project, media: state.media }
  })
}

// ---------------------------------------------------------------------------
// Im Spiel
// ---------------------------------------------------------------------------

/** Aktuelle Werte im Spiel: Variablen-ID → Wert */
export type GameValues = Record<string, Value>

export function initialValues(variables: readonly Variable[]): GameValues {
  return Object.fromEntries(variables.map((v) => [v.id, v.initial]))
}

/** Zusätzliche Werte, die Pathwerk selbst liefert (z. B. Kalender) – über ein Register. */
export type SystemValueProvider = (context: {
  data: Pick<ProjectData, 'variables'> & Partial<ProjectData>
  values: GameValues
}) => Record<string, Value>

type ProjectLike = Pick<ProjectData, 'variables'> & Partial<ProjectData>

const systemProviders: {
  names: (data?: Partial<ProjectData>) => string[]
  provide: SystemValueProvider
}[] = []

/** Werte, die Pathwerk selbst liefert. `names` hängt vom Projekt ab (z. B. nur mit Kalender). */
export function registerSystemValues(
  names: (data?: Partial<ProjectData>) => string[],
  provide: SystemValueProvider,
): void {
  systemProviders.push({ names, provide })
}

type SettingWriter = (
  values: GameValues,
  name: string,
  value: Value,
  data: Partial<ProjectData>,
) => GameValues | null
const settingWriters: SettingWriter[] = []

/** Änderbare System-Werte (Etappe 5f: Einstellungen) einhängen */
export function registerSettingWriter(writer: SettingWriter): void {
  settingWriters.push(writer)
}

/**
 * „Gilt für“ (Personen, Orte & Objekte): Innerhalb eines Objekts heißen seine Felder einfach
 * `preis` statt `profikamera.preis`. Das aktuelle Objekt steht im Spielstand unter `$ctx`.
 */
export const CONTEXT_KEY = '$ctx'

export interface ContextResolver {
  /** Wert eines Feldes des Objekts – `undefined` = kein solches Feld */
  get(data: ProjectLike, values: GameValues, objectId: string, name: string): Value | undefined
  /** Voller Name zum Ändern (`profikamera.besitzt`) – `null` = kein solches Feld */
  target(data: ProjectLike, objectId: string, name: string): string | null
  /** Kurze Namen, die innerhalb von Objekten gelten können (für Prüfen und Vorschläge) */
  names(data: Partial<ProjectData>): string[]
}
const contextResolvers: ContextResolver[] = []

export function registerContextResolver(resolver: ContextResolver): void {
  contextResolvers.push(resolver)
}

/** Aktuelles Objekt: ausdrücklich gewählt oder das zuletzt angeklickte (`$ctx`) */
function currentObject(values: GameValues, objectId?: string | null): string | null {
  const id = objectId === undefined ? values[CONTEXT_KEY] : objectId
  return typeof id === 'string' && id !== '' ? id : null
}

/** Namen, die Pathwerk selbst belegt (keine Variable darf so heißen). */
export function reservedNames(data?: Partial<ProjectData>): string[] {
  return systemProviders.flatMap((p) => p.names(data))
}

/** Formel-Umgebung für das laufende Spiel. Fehlende Werte = Startwert. */
export function gameEnvironment(
  data: Pick<ProjectData, 'variables'> & Partial<ProjectData>,
  values: GameValues,
  /** „Gilt für“: dieses Objekt (weglassen = aktuelles Objekt aus dem Spielstand, `null` = keins) */
  objectId?: string | null,
): FormulaEnvironment {
  const vars = data.variables.variables
  const ctx = currentObject(values, objectId)
  let system: Record<string, Value> | null = null
  const systemValues = (): Record<string, Value> => {
    system ??= Object.assign({}, ...systemProviders.map((p) => p.provide({ data, values })))
    return system!
  }
  return {
    get(name) {
      // Innerhalb eines Objekts haben seine Felder Vorrang (`preis` = Preis dieser Kamera)
      if (ctx && !name.includes('.'))
        for (const r of contextResolvers) {
          const value = r.get(data, values, ctx, name)
          if (value !== undefined) return value
        }
      const v = findVariable(vars, name)
      if (v) return values[v.id] ?? v.initial
      const sys = systemValues()
      const key = Object.keys(sys).find((k) => k.toLowerCase() === name.toLowerCase())
      return key === undefined ? undefined : sys[key]
    },
    names: () => [
      ...vars.map((v) => v.name),
      ...reservedNames(data),
      ...(ctx ? contextResolvers.flatMap((r) => r.names(data)) : []),
    ],
  }
}

/** Alle Namen, die Formeln kennen (für Prüfen und Vorschläge im Editor). */
export function knownNames(data: ProjectLike): string[] {
  return [
    ...data.variables.variables.map((v) => v.name),
    ...reservedNames(data),
    // Felder von Objekten dürfen innerhalb von „Gilt für“ kurz geschrieben werden
    ...contextResolvers.flatMap((r) => r.names(data)),
  ]
}

/**
 * Aktion im Spiel ausführen (`geld -= 500`). Ergebnis wird an Art und Min/Max angepasst.
 * Wirft `FormulaError`, wenn die Aktion kaputt ist.
 */
/**
 * Einen Wert über seinen Namen schreiben, der keine Variable ist: Einstellungen des Spielers,
 * änderbare Werte von Figuren (`anna.sympathie`) und Objekten (`leica.besitzt`).
 * `null`, wenn niemand den Namen kennt.
 */
export function writeNamedValue(
  data: Pick<ProjectData, 'variables'> & Partial<ProjectData>,
  values: GameValues,
  name: string,
  value: Value,
): GameValues | null {
  for (const write of settingWriters) {
    const next = write(values, name, value, data)
    if (next) return next
  }
  return null
}

export function applyAction(
  data: Pick<ProjectData, 'variables'> & Partial<ProjectData>,
  values: GameValues,
  src: string,
): GameValues {
  const { target: written, value } = computeAssignment(src, gameEnvironment(data, values))
  // `besitzt = wahr` innerhalb eines Objekts → `profikamera.besitzt`
  const ctx = currentObject(values)
  let target = written
  if (ctx && !written.includes('.'))
    for (const r of contextResolvers) {
      const full = r.target(data, ctx, written)
      if (full) {
        target = full
        break
      }
    }
  const variable = target === written ? findVariable(data.variables.variables, target) : undefined
  if (!variable) {
    // Etappe 5f: Einstellungen des Spielers (lautstaerke_musik = 50 …) sind auch änderbar
    for (const write of settingWriters) {
      const next = write(values, target, value, data)
      if (next) return next
    }
    return values
  }
  return { ...values, [variable.id]: fitValue(variable, value) }
}
