import { registerActionType, type Action } from './actions'
import { isId, type Id } from './ids'
import type { Page } from './pages'
import type { GameValues } from './variables'

/**
 * Etappe 5b: Musik.
 *
 * Musik läuft über Seitenwechsel weiter. Jede Seite sagt, was mit der Musik passiert:
 * weiterlaufen lassen (`keep`), eine Playlist spielen (`play`) oder anhalten (`stop`).
 * Spielt schon dieselbe Playlist, läuft sie einfach weiter – so bilden mehrere Seiten mit
 * derselben Playlist einen „Musik-Bereich“ (z. B. alle Altstadt-Seiten).
 *
 * Der Kern merkt sich nur, *was* laufen soll (im Spielstand unter `$music`); das Abspielen
 * mit Überblenden übernimmt der Player.
 */

export type PageMusicMode = 'keep' | 'play' | 'stop'

export interface MusicSetting {
  /** Musik-Dateien (Medien-IDs), der Reihe nach oder zufällig */
  tracks: Id[]
  shuffle: boolean
  /** Am Ende wieder von vorn (sonst Stille) */
  loop: boolean
  /** Überblenden / Ausblenden in Millisekunden */
  fade: number
}

export interface PageMusic extends MusicSetting {
  mode: PageMusicMode
}

/** Was gerade laufen soll */
export interface MusicState extends MusicSetting {
  /** Zählt bei jedem Neustart hoch – der Player beginnt dann von vorn */
  seq: number
}

export const MUSIC_KEY = '$music'
export const MAX_FADE = 10_000

export function defaultPageMusic(): PageMusic {
  return { mode: 'keep', tracks: [], shuffle: false, loop: true, fade: 1000 }
}

export function isMusicSetting(m: unknown): m is MusicSetting {
  const s = m as Partial<MusicSetting> | null
  return (
    !!s &&
    Array.isArray(s.tracks) &&
    s.tracks.every((t) => isId(t, 'asset')) &&
    typeof s.shuffle === 'boolean' &&
    typeof s.loop === 'boolean' &&
    typeof s.fade === 'number' &&
    s.fade >= 0 &&
    s.fade <= MAX_FADE
  )
}

export function isPageMusic(m: unknown): m is PageMusic {
  return isMusicSetting(m) && ['keep', 'play', 'stop'].includes((m as PageMusic).mode)
}

/** Was soll gerade laufen? `null` = Stille */
export function readMusic(values: GameValues): MusicState | null {
  const raw = values[MUSIC_KEY]
  if (typeof raw !== 'string' || raw === '') return null
  try {
    const m = JSON.parse(raw) as MusicState
    return isMusicSetting(m) && typeof m.seq === 'number' ? m : null
  } catch {
    return null
  }
}

function writeMusic(values: GameValues, music: MusicState | null): GameValues {
  return { ...values, [MUSIC_KEY]: music ? JSON.stringify(music) : '' }
}

const sameTracks = (a: readonly Id[], b: readonly Id[]): boolean =>
  a.length === b.length && a.every((t, i) => t === b[i])

/**
 * Musik starten. Läuft schon genau diese Playlist, bleibt sie ungestört (außer `restart`).
 * Leere Playlist = anhalten.
 */
export function playMusic(values: GameValues, setting: MusicSetting, restart = false): GameValues {
  const current = readMusic(values)
  if (setting.tracks.length === 0) return stopMusic(values, setting.fade)
  if (current && !restart && sameTracks(current.tracks, setting.tracks))
    return writeMusic(values, { ...current, shuffle: setting.shuffle, loop: setting.loop })
  return writeMusic(values, {
    ...setting,
    tracks: [...setting.tracks],
    seq: (current?.seq ?? 0) + 1,
  })
}

/** Musik ausblenden und anhalten */
export function stopMusic(values: GameValues, fade: number): GameValues {
  const current = readMusic(values)
  if (!current || current.tracks.length === 0) return values
  return writeMusic(values, { ...current, tracks: [], fade, seq: current.seq + 1 })
}

/** Seite betreten: deren Musik-Einstellung anwenden */
export function enterPageMusic(
  values: GameValues,
  page: Pick<Page, 'music'> | undefined,
): GameValues {
  const music = page?.music
  if (!music || music.mode === 'keep') return values
  if (music.mode === 'stop') return stopMusic(values, music.fade)
  return playMusic(values, music)
}

// ---------------------------------------------------------------------------
// Aktion „Musik“ (Buttons, Logik-Kästen, Regeln, Ereignisse)
// ---------------------------------------------------------------------------

export interface MusicAction extends Action, MusicSetting {
  type: 'music'
  op: 'play' | 'stop'
  /** Auch neu beginnen, wenn dieselbe Playlist schon läuft */
  restart: boolean
}

registerActionType<MusicAction>({
  type: 'music',
  labelKey: 'actions.music',
  create: () => ({
    type: 'music',
    op: 'play',
    tracks: [],
    shuffle: false,
    loop: true,
    fade: 1000,
    restart: false,
  }),
  validate: (a) => {
    const m = a as MusicAction
    return (
      !!m &&
      m.type === 'music' &&
      (m.op === 'play' || m.op === 'stop') &&
      typeof m.restart === 'boolean' &&
      isMusicSetting(m)
    )
  },
  run: (a, rt) => ({
    ...rt,
    values: a.op === 'stop' ? stopMusic(rt.values, a.fade) : playMusic(rt.values, a, a.restart),
  }),
})

/** Alle Musik-Dateien, die Seiten benutzen (für „wird verwendet“ / Prüfen) */
export function pageMusicAssets(page: Pick<Page, 'music'>): Id[] {
  return page.music?.mode === 'play' ? page.music.tracks : []
}
