import { registerActionType, type Action } from './actions'
import type { Command } from './commands'
import { mapLocalizedTemplate, registerElementType } from './elements'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { evaluateCondition, isValidName, type Value } from './formula'
import type { LocalizedText } from './i18n'
import { createId, isId, type Id } from './ids'
import type { ProjectData } from './project-data'
import {
  gameEnvironment,
  registerFormulaWalker,
  registerSystemValues,
  type GameValues,
} from './variables'

/**
 * Etappe 6f: Erfolge (`erfolge.json`) und Tutorial-Hinweise.
 * Erfolge werden per Aktion oder automatisch per Bedingung freigeschaltet und kurz eingeblendet.
 * Freigeschaltete Erfolge stehen vorerst im Spielstand (`$ach.<id>`); getrennt davon speichern
 * kommt mit den Spielständen in Etappe 7.
 */

export const ACHIEVEMENTS_FILE = 'erfolge.json'

export interface Achievement {
  id: Id
  /** Kurzname für Formeln: `erfolg.erstes_foto` */
  key: string
  name: LocalizedText
  description: LocalizedText
  iconAssetId: Id | null
  points: number
  /** Versteckt: Name und Beschreibung erst nach dem Freischalten sichtbar */
  hidden: boolean
  /** Automatisch freischalten, sobald das stimmt (leer = nur per Aktion) */
  condition: string
}

export interface AchievementFile extends VersionedFile {
  achievements: Achievement[]
  /** Ton bei der Einblendung */
  unlockSound: Id | null
}

export function createAchievementFile(): AchievementFile {
  return { formatVersion: FORMAT_VERSIONS.achievements, achievements: [], unlockSound: null }
}

export function createAchievement(key: string, name: string, language: string): Achievement {
  return {
    id: createId('achievement'),
    key,
    name: { [language]: name },
    description: {},
    iconAssetId: null,
    points: 10,
    hidden: false,
    condition: '',
  }
}

const isText = (v: unknown): v is LocalizedText =>
  !!v && typeof v === 'object' && Object.values(v).every((x) => typeof x === 'string')

export function validateAchievementFile(data: unknown): string[] {
  const f = data as Partial<AchievementFile> | null
  if (!f || typeof f !== 'object') return ['not-an-object']
  const errors: string[] = []
  if (f.formatVersion !== FORMAT_VERSIONS.achievements) errors.push('formatVersion')
  if (!(f.unlockSound === null || isId(f.unlockSound, 'asset'))) errors.push('unlockSound')
  if (
    !Array.isArray(f.achievements) ||
    !f.achievements.every(
      (a) =>
        !!a &&
        isId(a.id, 'achievement') &&
        typeof a.key === 'string' &&
        isText(a.name) &&
        isText(a.description) &&
        (a.iconAssetId === null || isId(a.iconAssetId, 'asset')) &&
        typeof a.points === 'number' &&
        typeof a.hidden === 'boolean' &&
        typeof a.condition === 'string',
    )
  )
    errors.push('achievements')
  return errors
}

export function achievementKeyProblem(
  file: AchievementFile,
  key: string,
  ownId?: Id,
): 'empty' | 'invalid' | 'taken' | null {
  const k = key.trim()
  if (!k) return 'empty'
  if (!isValidName(k) || k.includes('.')) return 'invalid'
  const lower = k.toLowerCase()
  if (file.achievements.some((a) => a.id !== ownId && a.key.toLowerCase() === lower)) return 'taken'
  return null
}

// ---------------------------------------------------------------------------
// Im Spiel
// ---------------------------------------------------------------------------

export const achievementKey = (id: string): string => `$ach.${id}`
/** Warteliste für Einblendungen (laufende Nummer, wie bei Sounds) */
export const ACHIEVEMENT_QUEUE = '$achQueue'

export interface AchievementCue {
  n: number
  id: Id
}

export function isUnlocked(values: GameValues, id: string): boolean {
  return values[achievementKey(id)] === true
}

export function readAchievementQueue(values: GameValues): AchievementCue[] {
  const raw = values[ACHIEVEMENT_QUEUE]
  if (typeof raw !== 'string' || !raw) return []
  try {
    const list = JSON.parse(raw) as AchievementCue[]
    return Array.isArray(list) ? list.filter((c) => isId(c.id, 'achievement')) : []
  } catch {
    return []
  }
}

/** Erfolg freischalten (einmalig) und zur Einblendung vormerken */
export function unlockAchievement(values: GameValues, id: Id): GameValues {
  if (isUnlocked(values, id)) return values
  const list = readAchievementQueue(values)
  const n = (list.at(-1)?.n ?? 0) + 1
  return {
    ...values,
    [achievementKey(id)]: true,
    [ACHIEVEMENT_QUEUE]: JSON.stringify([...list, { n, id }].slice(-8)),
  }
}

type Data = Pick<ProjectData, 'variables'> & Partial<ProjectData>

/** Erfolge mit Bedingung prüfen (nach jeder Wert-Änderung) */
export function checkAchievements(data: Data, values: GameValues): GameValues {
  const list = data.achievements?.achievements ?? []
  let next = values
  for (const a of list) {
    if (!a.condition.trim() || isUnlocked(next, a.id)) continue
    if (evaluateCondition(a.condition, gameEnvironment(data, next)))
      next = unlockAchievement(next, a.id)
  }
  return next
}

export function achievementPoints(data: Data, values: GameValues): number {
  return (data.achievements?.achievements ?? [])
    .filter((a) => isUnlocked(values, a.id))
    .reduce((sum, a) => sum + a.points, 0)
}

// Formeln: `erfolg.erstes_foto` (Ja/Nein), `erfolge_punkte`, `erfolge_anzahl`
registerSystemValues(
  (data) => [
    ...(data?.achievements?.achievements ?? []).map((a) => `erfolg.${a.key}`),
    'erfolge_punkte',
    'erfolge_anzahl',
  ],
  ({ data, values }) => {
    const out: Record<string, Value> = {}
    const list = data.achievements?.achievements ?? []
    for (const a of list) out[`erfolg.${a.key}`] = isUnlocked(values, a.id)
    out['erfolge_punkte'] = achievementPoints(data as Data, values)
    out['erfolge_anzahl'] = list.filter((a) => isUnlocked(values, a.id)).length
    return out
  },
)

// Umbenennen von Variablen ändert auch die Bedingungen der Erfolge
registerFormulaWalker((data, map) => {
  const file = data.achievements
  if (!file) return data
  let changed = false
  const achievements = file.achievements.map((a) => {
    const condition = map(a.condition, 'expression', {
      kind: 'achievement',
      id: a.id,
      where: 'condition',
    })
    if (condition === a.condition) return a
    changed = true
    return { ...a, condition }
  })
  return changed ? { ...data, achievements: { ...file, achievements } } : data
})

// ---------------------------------------------------------------------------
// Aktion „Erfolg freischalten“
// ---------------------------------------------------------------------------

export interface AchievementAction extends Action {
  type: 'achievement'
  achievementId: Id | null
}

registerActionType<AchievementAction>({
  type: 'achievement',
  labelKey: 'actions.achievement',
  create: () => ({ type: 'achievement', achievementId: null }),
  validate: (a) => {
    const x = a as AchievementAction
    return x.achievementId === null || isId(x.achievementId, 'achievement')
  },
  run: (a, rt) =>
    a.achievementId ? { ...rt, values: unlockAchievement(rt.values, a.achievementId) } : rt,
})

// ---------------------------------------------------------------------------
// Befehle
// ---------------------------------------------------------------------------

function fileCommand(
  labelKey: string,
  data: ProjectData,
  next: AchievementFile,
): Command<ProjectData> {
  const before = data.achievements
  return {
    labelKey,
    apply: (state) => ({ ...state, achievements: next }),
    revert: (state) => ({ ...state, achievements: before }),
  }
}

export function addAchievement(data: ProjectData, a: Achievement): Command<ProjectData> {
  return fileCommand('commands.addAchievement', data, {
    ...data.achievements,
    achievements: [...data.achievements.achievements, a],
  })
}

export function updateAchievement(
  data: ProjectData,
  id: Id,
  change: Partial<Omit<Achievement, 'id'>>,
): Command<ProjectData> | null {
  const before = data.achievements.achievements.find((a) => a.id === id)
  if (!before) return null
  const after = { ...before, ...change }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return fileCommand('commands.updateAchievement', data, {
    ...data.achievements,
    achievements: data.achievements.achievements.map((a) => (a.id === id ? after : a)),
  })
}

export function removeAchievement(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.achievements.achievements.some((a) => a.id === id)) return null
  return fileCommand('commands.removeAchievement', data, {
    ...data.achievements,
    achievements: data.achievements.achievements.filter((a) => a.id !== id),
  })
}

export function setUnlockSound(
  data: ProjectData,
  unlockSound: Id | null,
): Command<ProjectData> | null {
  if (data.achievements.unlockSound === unlockSound) return null
  return fileCommand('commands.unlockSound', data, { ...data.achievements, unlockSound })
}

// ---------------------------------------------------------------------------
// Elemente: Erfolgsliste und Tutorial-Hinweis
// ---------------------------------------------------------------------------

const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)

export interface AchievementListProps {
  backColor: string
  textColor: string
  accentColor: string
  fontSize: number
  fontFamily: string
  /** Gesperrte Erfolge zeigen (versteckte als „???“) */
  showLocked: boolean
}

registerElementType<AchievementListProps>({
  type: 'achievementList',
  labelKey: 'elements.achievementList',
  defaultSize: () => ({ width: 900, height: 700 }),
  createProps: () => ({
    backColor: '#000000aa',
    textColor: '#ffffff',
    accentColor: '#c25a12',
    fontSize: 28,
    fontFamily: 'Inter',
    showLocked: true,
  }),
  validateProps(props) {
    const p = props as Partial<AchievementListProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    for (const k of ['backColor', 'textColor', 'accentColor'] as const)
      if (!isColor(p[k])) errors.push(k)
    if (typeof p.fontSize !== 'number' || p.fontSize <= 0) errors.push('fontSize')
    if (typeof p.fontFamily !== 'string') errors.push('fontFamily')
    if (typeof p.showLocked !== 'boolean') errors.push('showLocked')
    return errors
  },
  assetIds: () => [],
})

export type HintArrow = 'none' | 'up' | 'down' | 'left' | 'right'

export interface TutorialHintProps {
  text: LocalizedText
  arrow: HintArrow
  backColor: string
  textColor: string
  fontSize: number
  fontFamily: string
}

registerElementType<TutorialHintProps>({
  type: 'tutorialHint',
  labelKey: 'elements.tutorialHint',
  defaultSize: () => ({ width: 560, height: 180 }),
  createProps: () => ({
    text: {},
    arrow: 'down',
    backColor: '#c25a12',
    textColor: '#ffffff',
    fontSize: 28,
    fontFamily: 'Inter',
  }),
  validateProps(props) {
    const p = props as Partial<TutorialHintProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (!isText(p.text)) errors.push('text')
    if (!['none', 'up', 'down', 'left', 'right'].includes(p.arrow as string)) errors.push('arrow')
    for (const k of ['backColor', 'textColor'] as const) if (!isColor(p[k])) errors.push(k)
    if (typeof p.fontSize !== 'number' || p.fontSize <= 0) errors.push('fontSize')
    if (typeof p.fontFamily !== 'string') errors.push('fontFamily')
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map) => {
    const text = mapLocalizedTemplate(p.text, map, 'text')
    return text === p.text ? p : { ...p, text }
  },
})

/** Tutorial-Hinweis schon weggeklickt? (`$tut.<Element-ID>`) */
export const hintKey = (elementId: string): string => `$tut.${elementId}`

export function hintDismissed(values: GameValues, elementId: string): boolean {
  return values[hintKey(elementId)] === true
}

export function dismissHint(values: GameValues, elementId: string): GameValues {
  return { ...values, [hintKey(elementId)]: true }
}
