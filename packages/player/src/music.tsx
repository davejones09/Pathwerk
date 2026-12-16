import type { Id, MusicState } from '@pathwerk/core'
import { useEffect, useRef } from 'react'
import { subscribeMusicHold } from './sounds'

/**
 * Spielt die Musik, die der Spielstand verlangt (Etappe 5b). Läuft außerhalb der Seiten, damit sie
 * bei Seitenwechseln weiterläuft. Neue Playlist → alte blendet aus, neue blendet ein (Überblenden).
 */

const fades = new WeakMap<HTMLAudioElement, ReturnType<typeof setInterval>>()

/** Lautstärke weich auf `to` bringen. `then` läuft danach (z. B. anhalten). */
function fadeTo(audio: HTMLAudioElement, to: number, ms: number, then?: () => void): void {
  const running = fades.get(audio)
  if (running) clearInterval(running)
  const target = Math.max(0, Math.min(1, to))
  if (ms <= 0) {
    audio.volume = target
    then?.()
    return
  }
  const from = audio.volume
  const start = performance.now()
  const timer = setInterval(() => {
    const t = Math.min(1, (performance.now() - start) / ms)
    audio.volume = from + (target - from) * t
    if (t >= 1) {
      clearInterval(timer)
      fades.delete(audio)
      then?.()
    }
  }, 40)
  fades.set(audio, timer)
}

function fadeOutAndStop(audio: HTMLAudioElement | null, ms: number): void {
  if (!audio) return
  audio.onended = null
  fadeTo(audio, 0, ms, () => {
    audio.pause()
    audio.removeAttribute('src')
  })
}

function shuffled(list: readonly Id[]): Id[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

interface Playback {
  audio: HTMLAudioElement | null
  order: Id[]
  index: number
  seq: number
}

export function MusicPlayer({
  music,
  resolveAsset,
  volume = 1,
}: {
  music: MusicState | null
  resolveAsset: (id: string) => string | null
  /** 0 … 1 (Gesamt × Musik, ab Etappe 5f aus dem Einstellungsmenü) */
  volume?: number
}): null {
  const playback = useRef<Playback>({ audio: null, order: [], index: 0, seq: -1 })
  const latest = useRef({ music, resolveAsset, volume })
  latest.current = { music, resolveAsset, volume }

  const seq = music?.seq ?? -1
  useEffect(() => {
    const p = playback.current
    const m = latest.current.music
    if (seq === p.seq) return
    p.seq = seq
    fadeOutAndStop(p.audio, m?.fade ?? 500)
    p.audio = null
    if (!m || m.tracks.length === 0) return
    p.order = m.shuffle ? shuffled(m.tracks) : [...m.tracks]
    p.index = 0
    playCurrent(m.fade)

    function playCurrent(fadeIn: number, tries = 0): void {
      const { music: now, resolveAsset: resolve, volume: vol } = latest.current
      if (!now || now.seq !== p.seq) return
      const url = resolve(p.order[p.index]!)
      if (!url) {
        // Datei fehlt – nächsten Titel versuchen (aber nicht endlos)
        if (tries < p.order.length) advance(tries + 1)
        return
      }
      const audio = new Audio(url)
      audio.volume = 0
      audio.onended = () => advance(0)
      void audio.play().catch(() => undefined)
      fadeTo(audio, vol, fadeIn)
      p.audio = audio
    }

    function advance(tries: number): void {
      const now = latest.current.music
      if (!now || now.seq !== p.seq) return
      p.index++
      if (p.index >= p.order.length) {
        if (!now.loop) {
          p.audio = null
          return
        }
        p.order = now.shuffle ? shuffled(now.tracks) : [...now.tracks]
        p.index = 0
      }
      playCurrent(300, tries)
    }
  }, [seq])

  // Lautstärke folgt den Einstellungen
  useEffect(() => {
    const audio = playback.current.audio
    if (audio && !fades.has(audio)) audio.volume = Math.max(0, Math.min(1, volume))
  }, [volume])

  // Sounds können die Musik leiser machen oder anhalten (danach an derselben Stelle weiter)
  useEffect(
    () =>
      subscribeMusicHold((h) => {
        const audio = playback.current.audio
        if (!audio) return
        const vol = Math.max(0, Math.min(1, latest.current.volume))
        if (h.pause > 0) {
          fadeTo(audio, 0, 200, () => audio.pause())
          return
        }
        if (audio.paused && audio.src) void audio.play().catch(() => undefined)
        fadeTo(audio, h.duck > 0 ? vol * 0.3 : vol, 300)
      }),
    [],
  )

  // Spiel verlassen (Test-Fenster zu) → Musik aus
  useEffect(
    () => () => {
      const audio = playback.current.audio
      if (audio) {
        audio.onended = null
        audio.pause()
      }
      playback.current.seq = -1
    },
    [],
  )
  return null
}
