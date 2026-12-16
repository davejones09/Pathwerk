import { registerActionType, type Action } from './actions'
import type { ButtonProps, PageElement } from './elements'
import { isId, type Id } from './ids'
import type { Project } from './project'
import type { GameValues } from './variables'

/**
 * Etappe 5c: Sounds.
 *
 * Ein Sound ist ein kurzes Ereignis („Klick“, „Kasse“, „Auslöser“). Die Aktion „Sound“ legt ihn
 * in eine kleine Warteliste im Spielstand (`$sounds`); der Player spielt neue Einträge ab und
 * merkt sich, bis wohin er gespielt hat. Pro Sound lässt sich wählen, was die Musik solange macht:
 * weiterspielen, leiser werden oder anhalten (danach an derselben Stelle weiter).
 * Klicksounds laufen nicht über den Spielstand – sie spielt der Player direkt und sie beeinflussen
 * die Musik nie.
 */

export type MusicDuring = 'keep' | 'duck' | 'pause'

export interface SoundCue {
  /** Laufende Nummer – der Player spielt nur, was neuer ist als das zuletzt Gespielte */
  n: number
  assetId: Id
  music: MusicDuring
  /** 0 … 1 */
  volume: number
}

export const SOUNDS_KEY = '$sounds'
/** Mehr braucht die Warteliste nicht – ältere Sounds sind längst gespielt */
const KEEP = 8

export function readSounds(values: GameValues): SoundCue[] {
  const raw = values[SOUNDS_KEY]
  if (typeof raw !== 'string' || raw === '') return []
  try {
    const list = JSON.parse(raw) as SoundCue[]
    return Array.isArray(list) ? list.filter((c) => isId(c.assetId, 'asset')) : []
  } catch {
    return []
  }
}

export function queueSound(
  values: GameValues,
  assetId: Id,
  music: MusicDuring = 'keep',
  volume = 1,
): GameValues {
  const list = readSounds(values)
  const n = (list.at(-1)?.n ?? 0) + 1
  const next = [...list, { n, assetId, music, volume }].slice(-KEEP)
  return { ...values, [SOUNDS_KEY]: JSON.stringify(next) }
}

/** Welcher Klicksound gehört zu diesem Button? `null` = keiner */
export function clickSoundOf(
  element: PageElement,
  project: Pick<Project, 'clickSound'>,
): Id | null {
  const own = (element.props as unknown as ButtonProps).clickSound ?? 'default'
  if (own === 'none') return null
  if (own === 'default') return project.clickSound ?? null
  return own
}

export interface SoundAction extends Action {
  type: 'sound'
  assetId: Id | null
  music: MusicDuring
  /** 0 … 100 % */
  volume: number
}

registerActionType<SoundAction>({
  type: 'sound',
  labelKey: 'actions.sound',
  create: () => ({ type: 'sound', assetId: null, music: 'keep', volume: 100 }),
  validate: (a) => {
    const s = a as SoundAction
    return (
      !!s &&
      s.type === 'sound' &&
      (s.assetId === null || isId(s.assetId, 'asset')) &&
      ['keep', 'duck', 'pause'].includes(s.music) &&
      typeof s.volume === 'number' &&
      s.volume >= 0 &&
      s.volume <= 100
    )
  },
  run: (a, rt) =>
    a.assetId ? { ...rt, values: queueSound(rt.values, a.assetId, a.music, a.volume / 100) } : rt,
})
