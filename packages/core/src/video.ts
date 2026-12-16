import { registerActionType, type Action } from './actions'
import {
  EFFECT_DEFAULTS,
  isEffects,
  mapEffectFormulas,
  registerElementType,
  type EffectProps,
} from './elements'
import { isId, type Id } from './ids'
import { registerNodeType } from './nodes'
import type { MusicDuring } from './sounds'
import type { GameValues } from './variables'

/**
 * Etappe 5d: Video im Vollbild („Video abspielen“ als Aktion und als Logik-Kasten) und das
 * Zufalls-Medium (Davids Wunsch: beliebig viele Fotos/Videos, beim Betreten der Seite wird
 * zufällig eins gezeigt).
 *
 * Vollbild-Videos laufen wie Sounds über eine kleine Warteliste im Spielstand (`$videos`).
 * Der Player legt das Video über die Seite, zu der das Spiel schon weitergegangen ist –
 * ist es zu Ende (oder weggeklickt), sieht man diese Seite.
 */

export interface VideoCue {
  n: number
  assetId: Id
  music: MusicDuring
  /** Spieler darf das Video mit einem Klick überspringen */
  skippable: boolean
}

export const VIDEOS_KEY = '$videos'

export function readVideos(values: GameValues): VideoCue[] {
  const raw = values[VIDEOS_KEY]
  if (typeof raw !== 'string' || raw === '') return []
  try {
    const list = JSON.parse(raw) as VideoCue[]
    return Array.isArray(list) ? list.filter((c) => isId(c.assetId, 'asset')) : []
  } catch {
    return []
  }
}

export function queueVideo(values: GameValues, cue: Omit<VideoCue, 'n'>): GameValues {
  const list = readVideos(values)
  const n = (list.at(-1)?.n ?? 0) + 1
  return { ...values, [VIDEOS_KEY]: JSON.stringify([...list, { ...cue, n }].slice(-4)) }
}

export interface VideoSetting {
  assetId: Id | null
  music: MusicDuring
  skippable: boolean
}

const isVideoSetting = (v: unknown): v is VideoSetting => {
  const s = v as VideoSetting | null
  return (
    !!s &&
    (s.assetId === null || isId(s.assetId, 'asset')) &&
    ['keep', 'duck', 'pause'].includes(s.music) &&
    typeof s.skippable === 'boolean'
  )
}

export interface VideoAction extends Action, VideoSetting {
  type: 'video'
}

registerActionType<VideoAction>({
  type: 'video',
  labelKey: 'actions.video',
  create: () => ({ type: 'video', assetId: null, music: 'pause', skippable: true }),
  validate: (a) => (a as VideoAction)?.type === 'video' && isVideoSetting(a),
  run: (a, rt) =>
    a.assetId
      ? {
          ...rt,
          values: queueVideo(rt.values, {
            assetId: a.assetId,
            music: a.music,
            skippable: a.skippable,
          }),
        }
      : rt,
})

registerNodeType<VideoSetting>({
  type: 'video',
  labelKey: 'nodes.video',
  icon: '🎬',
  hasInput: true,
  create: () => ({ assetId: null, music: 'pause', skippable: true }),
  validate: isVideoSetting,
  outputs: () => [{ id: 'out', labelKey: 'nodes.next' }],
  run: (p, ctx) => ({
    values: p.assetId
      ? queueVideo(ctx.values, { assetId: p.assetId, music: p.music, skippable: p.skippable })
      : ctx.values,
    messages: ctx.messages,
    output: 'out',
  }),
})

// ---------------------------------------------------------------------------
// Zufalls-Medium
// ---------------------------------------------------------------------------

export interface RandomMediaProps extends EffectProps {
  /** Fotos und Videos, aus denen beim Betreten der Seite eins ausgewählt wird */
  assetIds: Id[]
  /** Gewicht je Eintrag (Formel, z. B. „60“ oder „10 + ruf / 2“), leer = gleicher Anteil (Etappe 6a) */
  weights: string[]
  fit: 'contain' | 'cover'
  borderRadius: number
  /** Für Videos */
  autoplay: boolean
  loop: boolean
  muted: boolean
  musicDuring: MusicDuring
  lockRatio: boolean
}

registerElementType<RandomMediaProps>({
  type: 'randomMedia',
  labelKey: 'elements.randomMedia',
  defaultSize: () => ({ width: 640, height: 360 }),
  createProps: () => ({
    assetIds: [],
    weights: [],
    fit: 'cover',
    borderRadius: 0,
    autoplay: true,
    loop: true,
    muted: true,
    musicDuring: 'keep',
    lockRatio: true,
    ...EFFECT_DEFAULTS,
  }),
  validateProps(props) {
    const p = props as Partial<RandomMediaProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (!Array.isArray(p.assetIds) || !p.assetIds.every((id) => isId(id, 'asset')))
      errors.push('assetIds')
    if (
      !Array.isArray(p.weights) ||
      p.weights.length !== (p.assetIds?.length ?? 0) ||
      !p.weights.every((w) => typeof w === 'string')
    )
      errors.push('weights')
    if (!['contain', 'cover'].includes(p.fit as string)) errors.push('fit')
    if (typeof p.borderRadius !== 'number' || p.borderRadius < 0) errors.push('borderRadius')
    for (const key of ['autoplay', 'loop', 'muted', 'lockRatio'] as const)
      if (typeof p[key] !== 'boolean') errors.push(key)
    if (!['keep', 'duck', 'pause'].includes(p.musicDuring as string)) errors.push('musicDuring')
    if (!isEffects(p)) errors.push('effects')
    return errors
  },
  assetIds: (p) => [...p.assetIds],
  mapFormulas: (props, map) => {
    const next = mapEffectFormulas(props, map)
    let changed = false
    const weights = next.weights.map((w, i) => {
      const out = map(w, 'expression', `weights.${i}`)
      if (out !== w) changed = true
      return out
    })
    return changed ? { ...next, weights } : next
  },
})

/**
 * Gewichte eines Zufalls-Mediums ausrechnen: leere Einträge teilen sich, was bis 100 übrig ist
 * (mindestens 0); stehen überall Zahlen, zählen die Zahlen relativ zueinander.
 */
export function mediaWeights(
  weights: readonly string[],
  evaluate: (src: string) => unknown,
): number[] {
  const given = weights.map((w) => {
    if (w.trim() === '') return null
    const v = evaluate(w)
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0
  })
  const empty = given.filter((v) => v === null).length
  if (empty === 0) return given as number[]
  const used = given.reduce<number>((a, v) => a + (v ?? 0), 0)
  // Alle leer → gleich oft. Sonst teilen sich die leeren den Rest bis 100 (mindestens ein kleiner Anteil).
  const share = empty === weights.length ? 1 : Math.max(0, 100 - used) / empty
  return given.map((v) => (v === null ? share : v))
}

/** Zufällige Auswahl (eigene Funktion, damit Tests sie ersetzen können) */
export function pickRandom<T>(
  list: readonly T[],
  random: () => number = Math.random,
): T | undefined {
  if (list.length === 0) return undefined
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))]
}

/** Effekt-Formel auswerten → 0 … 100 (leer/kaputt = kein Effekt) */
export function effectAmount(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : fallback
}
