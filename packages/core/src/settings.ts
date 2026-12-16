import type { Language } from './i18n'
import type { ProjectData } from './project-data'
import { registerSettingWriter, registerSystemValues, type GameValues } from './variables'
import type { Value } from './formula'

/**
 * Etappe 5f: Einstellungen des Spielers (für ein selbst gebautes Einstellungsmenü).
 * Lesen wie jede Variable (`lautstaerke_musik`, englisch `volume_music`), ändern mit Aktionen
 * (`lautstaerke_musik = 50`) oder mit Schieberegler/Schalter. Gespeichert im Spielstand unter
 * `$set.<name>`; der Player richtet Lautstärken, Sprache, Vollbild und Untertitel danach aus.
 */

export interface SettingDefinition {
  name: string
  english: string
  type: 'number' | 'bool' | 'text'
  default: (data?: Partial<ProjectData>) => Value
  min?: number
  max?: number
}

export const SETTINGS: readonly SettingDefinition[] = [
  {
    name: 'lautstaerke_gesamt',
    english: 'volume_master',
    type: 'number',
    default: () => 100,
    min: 0,
    max: 100,
  },
  {
    name: 'lautstaerke_musik',
    english: 'volume_music',
    type: 'number',
    default: () => 80,
    min: 0,
    max: 100,
  },
  {
    name: 'lautstaerke_effekte',
    english: 'volume_effects',
    type: 'number',
    default: () => 100,
    min: 0,
    max: 100,
  },
  {
    name: 'lautstaerke_stimme',
    english: 'volume_voice',
    type: 'number',
    default: () => 100,
    min: 0,
    max: 100,
  },
  {
    name: 'lautstaerke_video',
    english: 'volume_video',
    type: 'number',
    default: () => 100,
    min: 0,
    max: 100,
  },
  { name: 'vollbild', english: 'fullscreen', type: 'bool', default: () => false },
  {
    name: 'sprache',
    english: 'language',
    type: 'text',
    default: (data) => data?.project?.mainLanguage ?? 'de',
  },
  {
    name: 'textgeschwindigkeit',
    english: 'text_speed',
    type: 'number',
    default: () => 50,
    min: 0,
    max: 100,
  },
  { name: 'untertitel', english: 'subtitles', type: 'bool', default: () => true },
  { name: 'tutorials', english: 'tutorials', type: 'bool', default: () => true },
]

const KEY = (name: string): string => `$set.${name}`

export function findSetting(name: string): SettingDefinition | undefined {
  const n = name.toLowerCase()
  return SETTINGS.find((s) => s.name === n || s.english === n)
}

/** Aktueller Wert einer Einstellung (Standard, solange nicht geändert) */
export function readSetting(
  values: GameValues,
  name: string,
  data?: Partial<ProjectData>,
): Value | undefined {
  const s = findSetting(name)
  if (!s) return undefined
  return values[KEY(s.name)] ?? s.default(data)
}

/** Einstellung ändern – Wert wird an Art und Grenzen angepasst. `null` = keine Einstellung. */
export function writeSetting(
  values: GameValues,
  name: string,
  value: Value,
  data?: Partial<ProjectData>,
): GameValues | null {
  const s = findSetting(name)
  if (!s) return null
  let v: Value
  if (s.type === 'number') {
    const n = typeof value === 'number' ? value : Number(value)
    v = Number.isFinite(n)
      ? Math.max(s.min ?? -Infinity, Math.min(s.max ?? Infinity, n))
      : (s.default(data) as number)
  } else if (s.type === 'bool') v = value === true || value === 'ja' || value === 1
  else {
    v = String(value)
    // Sprache nur, wenn das Spiel sie anbietet
    if (s.name === 'sprache' && data?.project && !data.project.languages.includes(v as Language))
      return values
  }
  return { ...values, [KEY(s.name)]: v }
}

/** Lautstärke 0 … 1 für eine Ton-Art (Gesamt × Art) */
export function volumeOf(
  values: GameValues,
  kind: 'musik' | 'effekte' | 'stimme' | 'video',
): number {
  const master = Number(readSetting(values, 'lautstaerke_gesamt') ?? 100)
  const part = Number(readSetting(values, `lautstaerke_${kind}`) ?? 100)
  return Math.max(0, Math.min(1, (master / 100) * (part / 100)))
}

registerSystemValues(
  () => SETTINGS.flatMap((s) => [s.name, s.english]),
  ({ data, values }) =>
    Object.fromEntries(
      SETTINGS.flatMap((s) => {
        const v = readSetting(values, s.name, data)!
        return [
          [s.name, v],
          [s.english, v],
        ]
      }),
    ),
)

registerSettingWriter((values, name, value, data) => writeSetting(values, name, value, data))
