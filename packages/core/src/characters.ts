import type { Command } from './commands'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { isValidName, type Value } from './formula'
import { renameInFormula, renameInTemplate } from './formula/template'
import { resolveText, type Language, type LocalizedText } from './i18n'
import { createId, isId, type Id } from './ids'
import type { ProjectData } from './project-data'
import { readSetting } from './settings'
import {
  mapProjectFormulas,
  registerFormulaWalker,
  registerSettingWriter,
  registerSystemValues,
  type GameValues,
} from './variables'

/**
 * Etappe 6e: Figuren (eigener Reiter, Davids Entscheidung). Eine Figur = `figuren/<id>.json`:
 * Name je Sprache, Kurzname für Formeln (`anna.sympathie`), Farbe, Portraits je Stimmung,
 * Stimmgeräusch und eigene Werte, die sich im Spiel ändern (Leben, Stärke, Sympathie …).
 */

export const CHARACTERS_FOLDER = 'figuren'

export type CharacterValueKind = 'number' | 'text' | 'bool'

export interface CharacterValue {
  id: string
  name: string
  kind: CharacterValueKind
  initial: Value
}

export interface Portrait {
  id: string
  /** Stimmung, z. B. „froh“, „sauer“ – die erste ist die Standard-Stimmung */
  mood: string
  assetId: Id | null
}

export interface Character extends VersionedFile {
  id: Id
  /** Kurzname für Formeln, z. B. `anna` */
  key: string
  name: LocalizedText
  color: string
  portraits: Portrait[]
  /** Kurzer Ton, der bei jeder Dialogzeile spielt (z. B. „Plapper“-Geräusch) */
  voiceAssetId: Id | null
  values: CharacterValue[]
}

const shortId = (prefix: string): string => `${prefix}${createId('node').slice(-8)}`
const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)
const KINDS: readonly CharacterValueKind[] = ['number', 'text', 'bool']

export function createPortrait(mood: string): Portrait {
  return { id: shortId('m'), mood, assetId: null }
}

export function createCharacterValue(
  name: string,
  kind: CharacterValueKind = 'number',
): CharacterValue {
  return {
    id: shortId('v'),
    name,
    kind,
    initial: kind === 'number' ? 0 : kind === 'bool' ? false : '',
  }
}

export function createCharacter(key: string, name: string, language: Language): Character {
  return {
    formatVersion: FORMAT_VERSIONS.character,
    id: createId('character'),
    key,
    name: { [language]: name },
    color: '#c25a12',
    portraits: [createPortrait('normal')],
    voiceAssetId: null,
    values: [],
  }
}

const isValueOfKind = (v: unknown, kind: CharacterValueKind): boolean =>
  kind === 'number'
    ? typeof v === 'number'
    : kind === 'bool'
      ? typeof v === 'boolean'
      : typeof v === 'string'

export function validateCharacter(data: unknown): string[] {
  const c = data as Partial<Character> | null
  if (!c || typeof c !== 'object') return ['not-an-object']
  const errors: string[] = []
  if (c.formatVersion !== FORMAT_VERSIONS.character) errors.push('formatVersion')
  if (!isId(c.id, 'character')) errors.push('id')
  if (typeof c.key !== 'string') errors.push('key')
  if (!c.name || typeof c.name !== 'object') errors.push('name')
  if (!isColor(c.color)) errors.push('color')
  if (
    !Array.isArray(c.portraits) ||
    !c.portraits.every(
      (p) =>
        !!p &&
        typeof p.id === 'string' &&
        typeof p.mood === 'string' &&
        (p.assetId === null || isId(p.assetId, 'asset')),
    )
  )
    errors.push('portraits')
  if (!(c.voiceAssetId === null || isId(c.voiceAssetId, 'asset'))) errors.push('voiceAssetId')
  if (
    !Array.isArray(c.values) ||
    !c.values.every(
      (v) =>
        !!v &&
        typeof v.id === 'string' &&
        typeof v.name === 'string' &&
        KINDS.includes(v.kind) &&
        isValueOfKind(v.initial, v.kind),
    )
  )
    errors.push('values')
  return errors
}

// ---------------------------------------------------------------------------
// Werte im Spiel
// ---------------------------------------------------------------------------

type Data = Partial<Pick<ProjectData, 'characters' | 'project'>>

/** Wert einer Figur im Spielstand: `$chr.<Figur-ID>.<Wert-ID>` */
export const characterKey = (characterId: string, valueId: string): string =>
  `$chr.${characterId}.${valueId}`

export function findCharacter(data: Data, id: string | null | undefined): Character | undefined {
  return id ? data.characters?.find((c) => c.id === id) : undefined
}

export function findCharacterByKey(data: Data, key: string): Character | undefined {
  const lower = key.toLowerCase()
  return data.characters?.find((c) => c.key.toLowerCase() === lower)
}

/** Portrait für eine Stimmung – sonst das erste mit Bild */
export function portraitFor(character: Character, mood: string | null | undefined): Id | null {
  const hit = mood ? character.portraits.find((p) => p.mood === mood && p.assetId) : undefined
  return (hit ?? character.portraits.find((p) => p.assetId))?.assetId ?? null
}

/** Name in der Spielsprache */
export function characterName(data: Data, character: Character, values?: GameValues): string {
  const main = data.project?.mainLanguage ?? 'de'
  const lang = values ? readSetting(values, 'sprache', data as Partial<ProjectData>) : null
  return (
    resolveText(character.name, (typeof lang === 'string' ? lang : main) as Language, main) ||
    character.key
  )
}

function coerce(value: Value, kind: CharacterValueKind): Value {
  if (kind === 'number') return typeof value === 'number' ? value : Number(value) || 0
  if (kind === 'bool') return value === true || value === 'true'
  return String(value)
}

function characterValue(
  data: Data,
  values: GameValues,
  c: Character,
  name: string,
): Value | undefined {
  const lower = name.toLowerCase()
  if (lower === 'name') return characterName(data, c, values)
  const v = c.values.find((x) => x.name.toLowerCase() === lower)
  if (!v) return undefined
  const stored = values[characterKey(c.id, v.id)]
  return stored === undefined ? v.initial : stored
}

const characterNames = (c: Character): string[] => [
  `${c.key}.name`,
  ...c.values.map((v) => `${c.key}.${v.name}`),
]

// Formeln kennen `anna.name`, `anna.sympathie` …
registerSystemValues(
  (data) => (data?.characters ?? []).flatMap(characterNames),
  ({ data, values }) => {
    const out: Record<string, Value> = {}
    for (const c of data.characters ?? [])
      for (const full of characterNames(c)) {
        const v = characterValue(data, values, c, full.slice(c.key.length + 1))
        if (v !== undefined) out[full] = v
      }
    return out
  },
)

// … und ändern sie: `anna.sympathie += 5`
registerSettingWriter((values, name, value, data) => {
  const dot = name.indexOf('.')
  if (dot <= 0) return null
  const c = findCharacterByKey(data, name.slice(0, dot))
  if (!c) return null
  const field = name.slice(dot + 1).toLowerCase()
  const v = c.values.find((x) => x.name.toLowerCase() === field)
  if (!v) return null
  return { ...values, [characterKey(c.id, v.id)]: coerce(value, v.kind) }
})

// ---------------------------------------------------------------------------
// Namen prüfen
// ---------------------------------------------------------------------------

export type CharacterKeyProblem = 'empty' | 'invalid' | 'taken'

export function characterKeyProblem(
  data: Pick<ProjectData, 'variables' | 'objects' | 'characters'>,
  key: string,
  ownId?: Id,
): CharacterKeyProblem | null {
  const k = key.trim()
  if (!k) return 'empty'
  if (!isValidName(k) || k.includes('.')) return 'invalid'
  const lower = k.toLowerCase()
  if (data.variables.variables.some((v) => v.name.toLowerCase() === lower)) return 'taken'
  if (data.objects.some((o) => o.key.toLowerCase() === lower)) return 'taken'
  if (data.characters.some((c) => c.id !== ownId && c.key.toLowerCase() === lower)) return 'taken'
  return null
}

// ---------------------------------------------------------------------------
// Befehle – Vorher/Nachher-Stand (Umbenennen schreibt Formeln um)
// ---------------------------------------------------------------------------

function snapshot(labelKey: string, before: ProjectData, after: ProjectData): Command<ProjectData> {
  const pick = (d: ProjectData) => ({
    characters: d.characters,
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

export function addCharacter(data: ProjectData, character: Character): Command<ProjectData> {
  return snapshot('commands.addCharacter', data, {
    ...data,
    characters: [...data.characters, character],
  })
}

/** Figur ändern. Neuer Kurzname bzw. umbenannte Werte → alle Formeln werden mit umgeschrieben. */
export function updateCharacter(
  data: ProjectData,
  id: Id,
  change: Partial<Omit<Character, 'id' | 'formatVersion'>>,
): Command<ProjectData> | null {
  const before = data.characters.find((c) => c.id === id)
  if (!before) return null
  const after: Character = { ...before, ...change }
  if (change.key !== undefined) after.key = change.key.trim()
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  const pairs: [string, string][] = []
  for (const v of after.values) {
    const old = before.values.find((x) => x.id === v.id)
    if (old && old.name !== v.name)
      pairs.push([`${before.key}.${old.name}`, `${before.key}.${v.name}`])
  }
  if (before.key && after.key.toLowerCase() !== before.key.toLowerCase())
    pairs.push([before.key, after.key])
  const next = renameAll(
    { ...data, characters: data.characters.map((c) => (c.id === id ? after : c)) },
    pairs,
  )
  return snapshot(
    pairs.length ? 'commands.renameCharacter' : 'commands.updateCharacter',
    data,
    next,
  )
}

export function removeCharacter(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.characters.some((c) => c.id === id)) return null
  return snapshot('commands.removeCharacter', data, {
    ...data,
    characters: data.characters.filter((c) => c.id !== id),
  })
}

export function moveCharacter(data: ProjectData, id: Id, by: number): Command<ProjectData> | null {
  const list = [...data.characters]
  const i = list.findIndex((c) => c.id === id)
  const j = i + by
  if (i < 0 || j < 0 || j >= list.length) return null
  const [item] = list.splice(i, 1)
  list.splice(j, 0, item!)
  return snapshot('commands.moveCharacter', data, { ...data, characters: list })
}

/** Bilder und Töne einer Figur (zählen als benutzte Medien) */
export function characterAssetIds(c: Character): Id[] {
  return [
    ...c.portraits.map((p) => p.assetId).filter((x): x is Id => !!x),
    ...(c.voiceAssetId ? [c.voiceAssetId] : []),
  ]
}

// Davids Wunsch: Figuren-Namen dürfen `{spielername}` enthalten – beim Umbenennen mitziehen,
// Prüfen und Verwendung sehen sie auch
registerFormulaWalker((data, map) => {
  if (!data.characters || data.characters.length === 0) return data
  let changed = false
  const characters = data.characters.map((c) => {
    let nameChanged = false
    const name: LocalizedText = {}
    for (const [lang, text] of Object.entries(c.name) as [Language, string][]) {
      if (!text.includes('{')) {
        name[lang] = text
        continue
      }
      const next = map(text, 'template', { kind: 'character', id: c.id, where: `name.${lang}` })
      name[lang] = next
      if (next !== text) nameChanged = true
    }
    if (!nameChanged) return c
    changed = true
    return { ...c, name }
  })
  return changed ? { ...data, characters } : data
})
