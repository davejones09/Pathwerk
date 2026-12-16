import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { isValidName } from './formula'
import { renameInFormula, renameInTemplate } from './formula/template'
import type { Value } from './formula'
import { resolveText, type Language, type LocalizedText } from './i18n'
import { createId, isId, type Id } from './ids'
import type { Command } from './commands'
import type { ProjectData } from './project-data'
import { readSetting } from './settings'
import {
  coerceValue,
  mapProjectFormulas,
  registerContextResolver,
  registerSettingWriter,
  registerSystemValues,
  type GameValues,
} from './variables'

/**
 * Personen, Orte & Objekte (Davids Wunsch 16.12.2026).
 *
 * Eine **Art** (z. B. Kamera, Person, Ort) legt fest, welche Felder es gibt (`preis`, `laune` …).
 * Jedes **Objekt** einer Art hat Name, Beschreibung, Hauptbild, Bilder-Ordner und Werte.
 * In Formeln: `profikamera.preis`, `anna.laune += 5`, `profikamera.name`, `profikamera.info`.
 * Felder „ändert sich im Spiel“ stehen im Spielstand unter `$obj.<Objekt-ID>.<Feld-ID>`.
 */

export const TYPES_FOLDER = 'arten'
export const OBJECTS_FOLDER = 'objekte'

export type FieldKind = 'number' | 'text' | 'bool'
export const FIELD_KINDS: readonly FieldKind[] = ['number', 'text', 'bool']

export interface ObjectField {
  /** feste ID (Werte und Spielstände hängen daran) */
  id: string
  /** Name in Formeln, z. B. `preis` */
  name: string
  kind: FieldKind
  /** fixed = bleibt immer gleich · state = ändert sich im Spiel (wird im Spielstand gemerkt) */
  mode: 'fixed' | 'state'
  /** Wert für neue Objekte dieser Art */
  initial: Value
}

export interface ObjectType extends VersionedFile {
  id: Id
  /** z. B. „Kamera“ */
  name: string
  /** kleines Zeichen in Listen, z. B. 📷 */
  icon: string
  fields: ObjectField[]
}

export interface ImageFolder {
  id: string
  name: string
  assetIds: Id[]
}

export interface GameObject extends VersionedFile {
  id: Id
  typeId: Id
  /** Kurzname für Formeln, z. B. `profikamera` */
  key: string
  /** Name für den Spieler (übersetzbar) */
  name: LocalizedText
  /** Beschreibung für den Spieler (übersetzbar) – `{info}` */
  description: LocalizedText
  /** Hauptbild (wie ein Icon, aber ein richtiges Bild) */
  image: Id | null
  /** weitere Bilder, sortiert in Ordnern (z. B. „Shooting“) */
  folders: ImageFolder[]
  /** Feld-ID → Wert (fehlt ein Wert, gilt der Startwert des Feldes) */
  values: Record<string, Value>
}

/** Fertige Felder jedes Objekts (deutsch + englisch) */
export const BUILTIN_FIELDS = {
  name: ['name'],
  info: ['info', 'beschreibung', 'description'],
  /** Etappe 6c: Inventar – wie viele davon der Spieler hat */
  count: ['anzahl', 'count'],
} as const
const BUILTIN_NAMES = [...BUILTIN_FIELDS.name, ...BUILTIN_FIELDS.info, ...BUILTIN_FIELDS.count]

/** Etappe 6c: Anzahl im Inventar steht im Spielstand unter `$inv.<Objekt-ID>` */
export const inventoryKey = (objectId: string): string => `$inv.${objectId}`

/** Wie viele hat der Spieler von diesem Objekt? */
export function inventoryCount(values: GameValues, objectId: string): number {
  const v = values[inventoryKey(objectId)]
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

/** Anzahl setzen (ganze Zahl, nie unter 0) */
export function setInventoryCount(values: GameValues, objectId: string, count: number): GameValues {
  const n = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0
  return { ...values, [inventoryKey(objectId)]: n }
}

const isCountName = (name: string): boolean =>
  (BUILTIN_FIELDS.count as readonly string[]).includes(name.toLowerCase())

const STATE_PREFIX = '$obj.'
export const stateKey = (objectId: string, fieldId: string): string =>
  `${STATE_PREFIX}${objectId}.${fieldId}`

// ---------------------------------------------------------------------------
// Anlegen & Prüfen
// ---------------------------------------------------------------------------

const shortId = (prefix: string): string => `${prefix}${createId('node').slice(-8)}`

export function createField(name: string, kind: FieldKind = 'number'): ObjectField {
  return {
    id: shortId('f'),
    name,
    kind,
    mode: 'fixed',
    initial: kind === 'number' ? 0 : kind === 'bool' ? false : '',
  }
}

export function createObjectType(name: string, icon = '📦'): ObjectType {
  return {
    formatVersion: FORMAT_VERSIONS.objectType,
    id: createId('objectType'),
    name,
    icon,
    fields: [],
  }
}

export function createImageFolder(name: string): ImageFolder {
  return { id: shortId('o'), name, assetIds: [] }
}

export function createGameObject(
  type: ObjectType,
  key: string,
  name: string,
  language: Language,
): GameObject {
  return {
    formatVersion: FORMAT_VERSIONS.object,
    id: createId('object'),
    typeId: type.id,
    key,
    name: { [language]: name },
    description: {},
    image: null,
    folders: [],
    values: {},
  }
}

const isValue = (v: unknown): boolean =>
  typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean'

const isLocalized = (t: unknown): boolean =>
  !!t && typeof t === 'object' && Object.values(t).every((v) => typeof v === 'string')

export function validateObjectType(data: unknown): string[] {
  const t = data as Partial<ObjectType> | null
  if (!t || typeof t !== 'object') return ['type']
  const errors: string[] = []
  if (!isId(t.id, 'objectType')) errors.push('id')
  if (typeof t.name !== 'string') errors.push('name')
  if (typeof t.icon !== 'string') errors.push('icon')
  if (!Array.isArray(t.fields)) errors.push('fields')
  else {
    const ids = new Set<string>()
    for (const f of t.fields) {
      if (
        !f ||
        typeof f.id !== 'string' ||
        ids.has(f.id) ||
        typeof f.name !== 'string' ||
        !FIELD_KINDS.includes(f.kind) ||
        !['fixed', 'state'].includes(f.mode) ||
        !isValue(f.initial)
      )
        errors.push('fields')
      else ids.add(f.id)
    }
  }
  return errors
}

export function validateGameObject(data: unknown): string[] {
  const o = data as Partial<GameObject> | null
  if (!o || typeof o !== 'object') return ['object']
  const errors: string[] = []
  if (!isId(o.id, 'object')) errors.push('id')
  if (!isId(o.typeId, 'objectType')) errors.push('typeId')
  if (typeof o.key !== 'string') errors.push('key')
  if (!isLocalized(o.name)) errors.push('name')
  if (!isLocalized(o.description)) errors.push('description')
  if (o.image !== null && !isId(o.image, 'asset')) errors.push('image')
  if (
    !Array.isArray(o.folders) ||
    !o.folders.every(
      (f) =>
        f &&
        typeof f.id === 'string' &&
        typeof f.name === 'string' &&
        Array.isArray(f.assetIds) &&
        f.assetIds.every((a) => isId(a, 'asset')),
    )
  )
    errors.push('folders')
  if (!o.values || typeof o.values !== 'object' || !Object.values(o.values).every(isValue))
    errors.push('values')
  return errors
}

// ---------------------------------------------------------------------------
// Werte lesen
// ---------------------------------------------------------------------------

type Data = Partial<Pick<ProjectData, 'objectTypes' | 'objects' | 'project'>>

export function findObject(data: Data, id: string | null | undefined): GameObject | undefined {
  return id ? data.objects?.find((o) => o.id === id) : undefined
}

export function findObjectByKey(data: Data, key: string): GameObject | undefined {
  const lower = key.toLowerCase()
  return data.objects?.find((o) => o.key.toLowerCase() === lower)
}

export function objectTypeOf(data: Data, object: GameObject): ObjectType | undefined {
  return data.objectTypes?.find((t) => t.id === object.typeId)
}

function fieldByName(type: ObjectType | undefined, name: string): ObjectField | undefined {
  const lower = name.toLowerCase()
  return type?.fields.find((f) => f.name.toLowerCase() === lower)
}

/** Gespeicherter Wert eines Feldes (ohne Spielstand) */
export function storedValue(object: GameObject, field: ObjectField): Value {
  const v = object.values[field.id]
  return v === undefined ? field.initial : coerceValue(v, field.kind)
}

/** Wert eines Feldes im Spiel: veränderliche Felder aus dem Spielstand */
export function fieldValue(values: GameValues, object: GameObject, field: ObjectField): Value {
  if (field.mode === 'state') {
    const v = values[stateKey(object.id, field.id)]
    if (v !== undefined) return v
  }
  return storedValue(object, field)
}

function playLanguage(data: Data, values: GameValues): Language {
  const lang = readSetting(values, 'sprache', data as Partial<ProjectData>)
  return (typeof lang === 'string' ? lang : (data.project?.mainLanguage ?? 'de')) as Language
}

/** `name`, `info` oder ein eigenes Feld eines Objekts – `undefined` = gibt es nicht */
export function objectValue(
  data: Data,
  values: GameValues,
  object: GameObject,
  name: string,
): Value | undefined {
  const lower = name.toLowerCase()
  const main = data.project?.mainLanguage ?? 'de'
  const field = fieldByName(objectTypeOf(data, object), lower)
  if (field) return fieldValue(values, object, field)
  if ((BUILTIN_FIELDS.name as readonly string[]).includes(lower))
    return resolveText(object.name, playLanguage(data, values), main)
  if ((BUILTIN_FIELDS.info as readonly string[]).includes(lower))
    return resolveText(object.description, playLanguage(data, values), main)
  if (isCountName(lower)) return inventoryCount(values, object.id)
  return undefined
}

/** Alle Formel-Namen eines Objekts: `profikamera.preis`, `profikamera.name` … */
export function objectNames(data: Data, object: GameObject): string[] {
  const type = objectTypeOf(data, object)
  return [...(type?.fields.map((f) => f.name) ?? []), ...BUILTIN_NAMES].map(
    (n) => `${object.key}.${n}`,
  )
}

// Formeln kennen `kamera.preis` überall …
registerSystemValues(
  (data) => (data?.objects ?? []).flatMap((o) => objectNames(data ?? {}, o)),
  ({ data, values }) => {
    const out: Record<string, Value> = {}
    for (const o of data.objects ?? []) {
      for (const full of objectNames(data, o)) {
        const v = objectValue(data, values, o, full.slice(o.key.length + 1))
        if (v !== undefined) out[full] = v
      }
    }
    return out
  },
)

// … und innerhalb von „Gilt für“ auch kurz: `preis`, `name`, `info`
registerContextResolver({
  get: (data, values, objectId, name) => {
    const o = findObject(data, objectId)
    return o ? objectValue(data, values, o, name) : undefined
  },
  target: (data, objectId, name) => {
    const o = findObject(data, objectId)
    if (!o) return null
    const field = fieldByName(objectTypeOf(data, o), name)
    if (field) return `${o.key}.${field.name}`
    // `anzahl += 1` innerhalb eines Objekts → Inventar dieses Objekts
    return isCountName(name) ? `${o.key}.${name.toLowerCase()}` : null
  },
  names: (data) => [
    ...new Set([
      ...(data.objectTypes ?? []).flatMap((t) => t.fields.map((f) => f.name)),
      ...BUILTIN_NAMES,
    ]),
  ],
})

// Ändern: `anna.laune += 5` – nur Felder „ändert sich im Spiel“; feste Felder bleiben, wie sie sind
registerSettingWriter((values, name, value, data) => {
  const dot = name.indexOf('.')
  if (dot <= 0) return null
  const object = findObjectByKey(data, name.slice(0, dot))
  if (!object) return null
  const field = fieldByName(objectTypeOf(data, object), name.slice(dot + 1))
  if (!field) {
    // Etappe 6c: `akku.anzahl += 2` – Inventar
    if (!isCountName(name.slice(dot + 1))) return null
    return setInventoryCount(values, object.id, typeof value === 'number' ? value : Number(value))
  }
  if (field.mode !== 'state') return values
  return { ...values, [stateKey(object.id, field.id)]: coerceValue(value, field.kind) }
})

// ---------------------------------------------------------------------------
// Namen prüfen
// ---------------------------------------------------------------------------

export type KeyProblem = 'empty' | 'invalid' | 'taken'

/** Kurzname eines Objekts: gültiger Name, nicht schon von Variable oder anderem Objekt belegt */
export function objectKeyProblem(
  data: Pick<ProjectData, 'variables' | 'objects'>,
  key: string,
  ownId?: Id,
): KeyProblem | null {
  const k = key.trim()
  if (!k) return 'empty'
  if (!isValidName(k) || k.includes('.')) return 'invalid'
  const lower = k.toLowerCase()
  if (data.variables.variables.some((v) => v.name.toLowerCase() === lower)) return 'taken'
  if (data.objects.some((o) => o.id !== ownId && o.key.toLowerCase() === lower)) return 'taken'
  return null
}

export function fieldNameProblem(
  type: ObjectType,
  name: string,
  ownId?: string,
): KeyProblem | null {
  const n = name.trim()
  if (!n) return 'empty'
  if (!isValidName(n) || n.includes('.')) return 'invalid'
  const lower = n.toLowerCase()
  if (BUILTIN_NAMES.includes(lower as never)) return 'taken'
  if (type.fields.some((f) => f.id !== ownId && f.name.toLowerCase() === lower)) return 'taken'
  return null
}

/** Aus einem Namen einen Kurznamen machen: „Profi-Kamera“ → `profikamera` */
export function suggestKey(name: string, taken: (key: string) => boolean): string {
  const base =
    name
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9_]/g, '')
      .replace(/^[0-9_]+/, '') || 'objekt'
  let key = base
  for (let i = 2; taken(key); i++) key = `${base}${i}`
  return key
}

// ---------------------------------------------------------------------------
// Befehle (Grundregel 6) – alle als Vorher/Nachher-Stand, damit Rückgängig exakt ist
// ---------------------------------------------------------------------------

function snapshot(labelKey: string, before: ProjectData, after: ProjectData): Command<ProjectData> {
  const pick = (d: ProjectData) => ({
    objectTypes: d.objectTypes,
    objects: d.objects,
    pages: d.pages,
    templates: d.templates,
    nodes: d.nodes,
    rules: d.rules,
    calendar: d.calendar,
  })
  const a = pick(before)
  const b = pick(after)
  return {
    labelKey,
    apply: (state) => ({ ...state, ...b }),
    revert: (state) => ({ ...state, ...a }),
  }
}

/** Alle Formeln umschreiben (für Umbenennen) */
function renameAll(data: ProjectData, pairs: [string, string][]): ProjectData {
  if (pairs.length === 0) return data
  return mapProjectFormulas(data, (src, kind) =>
    pairs.reduce(
      (s, [from, to]) =>
        kind === 'template' ? renameInTemplate(s, from, to) : renameInFormula(s, from, to),
      src,
    ),
  )
}

export function addObjectType(data: ProjectData, type: ObjectType): Command<ProjectData> {
  return snapshot('commands.addObjectType', data, {
    ...data,
    objectTypes: [...data.objectTypes, type],
  })
}

/**
 * Art ändern. Umbenannte Felder werden in allen Formeln mit umbenannt (`kamera.preis` und, wenn
 * keine Variable so heißt, auch das kurze `preis`). Gelöschte Felder verlieren ihre Werte.
 */
export function updateObjectType(
  data: ProjectData,
  id: Id,
  change: Partial<Omit<ObjectType, 'id' | 'formatVersion'>>,
): Command<ProjectData> | null {
  const before = data.objectTypes.find((t) => t.id === id)
  if (!before) return null
  const after: ObjectType = { ...before, ...change }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  const pairs: [string, string][] = []
  for (const f of after.fields) {
    const old = before.fields.find((x) => x.id === f.id)
    if (!old || old.name === f.name) continue
    for (const o of data.objects.filter((x) => x.typeId === id))
      pairs.push([`${o.key}.${old.name}`, `${o.key}.${f.name}`])
    if (!data.variables.variables.some((v) => v.name.toLowerCase() === old.name.toLowerCase()))
      pairs.push([old.name, f.name])
  }
  const kept = new Set(after.fields.map((f) => f.id))
  const objects = data.objects.map((o) =>
    o.typeId !== id || Object.keys(o.values).every((k) => kept.has(k))
      ? o
      : { ...o, values: Object.fromEntries(Object.entries(o.values).filter(([k]) => kept.has(k))) },
  )
  const next = renameAll(
    {
      ...data,
      objectTypes: data.objectTypes.map((t) => (t.id === id ? after : t)),
      objects,
    },
    pairs,
  )
  return snapshot(pairs.length ? 'commands.renameField' : 'commands.updateObjectType', data, next)
}

/** Art löschen – nur, wenn es keine Objekte dieser Art mehr gibt */
export function removeObjectType(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.objectTypes.some((t) => t.id === id)) return null
  if (data.objects.some((o) => o.typeId === id)) return null
  return snapshot('commands.removeObjectType', data, {
    ...data,
    objectTypes: data.objectTypes.filter((t) => t.id !== id),
  })
}

export function addObject(data: ProjectData, object: GameObject): Command<ProjectData> {
  return snapshot('commands.addObject', data, { ...data, objects: [...data.objects, object] })
}

/** Objekt ändern. Neuer Kurzname → `alt.preis` wird überall zu `neu.preis`. */
export function updateObject(
  data: ProjectData,
  id: Id,
  change: Partial<Omit<GameObject, 'id' | 'formatVersion'>>,
): Command<ProjectData> | null {
  const before = data.objects.find((o) => o.id === id)
  if (!before) return null
  const after: GameObject = { ...before, ...change }
  if (change.key !== undefined) after.key = change.key.trim()
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  const renamed = after.key.toLowerCase() !== before.key.toLowerCase() && before.key !== ''
  const next = renameAll(
    { ...data, objects: data.objects.map((o) => (o.id === id ? after : o)) },
    renamed ? [[before.key, after.key]] : [],
  )
  return snapshot(renamed ? 'commands.renameObject' : 'commands.updateObject', data, next)
}

export function removeObject(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.objects.some((o) => o.id === id)) return null
  return snapshot('commands.removeObject', data, {
    ...data,
    objects: data.objects.filter((o) => o.id !== id),
  })
}

/** In der Liste nach oben/unten schieben (Reihenfolge = Reihenfolge im Wiederholer) */
export function moveObject(data: ProjectData, id: Id, by: number): Command<ProjectData> | null {
  const list = [...data.objects]
  const i = list.findIndex((o) => o.id === id)
  if (i < 0) return null
  const sameType = list.map((o, j) => ({ o, j })).filter(({ o }) => o.typeId === list[i]!.typeId)
  const pos = sameType.findIndex(({ j }) => j === i)
  const other = sameType[pos + by]
  if (!other) return null
  ;[list[i], list[other.j]] = [list[other.j]!, list[i]!]
  return snapshot('commands.moveObject', data, { ...data, objects: list })
}

/** Objekte einer Art in Listen-Reihenfolge */
export function objectsOfType(data: Data, typeId: Id | null | undefined): GameObject[] {
  return (data.objects ?? []).filter((o) => o.typeId === typeId)
}

/** Medien, die Objekte benutzen (Hauptbild + Ordner) */
export function objectAssetIds(object: GameObject): Id[] {
  return [...(object.image ? [object.image] : []), ...object.folders.flatMap((f) => f.assetIds)]
}

/**
 * Bilder eines Objekts für ein Bild-Element: `folder: null` = Hauptbild, sonst alle Bilder des
 * Ordners mit diesem Namen (Groß-/Kleinschreibung egal).
 */
export function objectImages(
  data: Data,
  objectId: string | null | undefined,
  folder: string | null,
): Id[] {
  const o = findObject(data, objectId)
  if (!o) return []
  if (folder === null) return o.image ? [o.image] : []
  const lower = folder.trim().toLowerCase()
  return o.folders.find((f) => f.name.trim().toLowerCase() === lower)?.assetIds ?? []
}

/** Alle Ordnernamen, die bei Objekten vorkommen (für Vorschläge im Editor) */
export function objectFolderNames(data: Data): string[] {
  return [...new Set((data.objects ?? []).flatMap((o) => o.folders.map((f) => f.name)))]
}
