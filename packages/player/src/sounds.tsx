import type { MusicDuring, SoundCue } from '@pathwerk/core'
import { useEffect, useRef } from 'react'

/**
 * Etappe 5c: Sounds und was die Musik währenddessen tut.
 * Sounds mit „leiser“/„anhalten“ melden sich hier an; die Musik hört zu (`subscribeMusicHold`).
 */

type Hold = { duck: number; pause: number }
const hold: Hold = { duck: 0, pause: 0 }
const listeners = new Set<(h: Hold) => void>()

/** Musik leiser machen oder anhalten, bis die zurückgegebene Funktion aufgerufen wird. */
export function holdMusic(mode: Exclude<MusicDuring, 'keep'>): () => void {
  hold[mode]++
  listeners.forEach((l) => l({ ...hold }))
  let released = false
  return () => {
    if (released) return
    released = true
    hold[mode] = Math.max(0, hold[mode] - 1)
    listeners.forEach((l) => l({ ...hold }))
  }
}

export function subscribeMusicHold(listener: (h: Hold) => void): () => void {
  listeners.add(listener)
  listener({ ...hold })
  return () => listeners.delete(listener)
}

/** Einen Sound einmal abspielen (z. B. Klicksound) – beeinflusst die Musik nur, wenn gewünscht. */
export function playSound(url: string, volume = 1, music: MusicDuring = 'keep'): void {
  const audio = new Audio(url)
  audio.volume = Math.max(0, Math.min(1, volume))
  const release = music === 'keep' ? () => undefined : holdMusic(music)
  audio.onended = release
  audio.onerror = release
  void audio.play().catch(release)
}

/** Spielt neue Einträge der Sound-Warteliste aus dem Spielstand. */
export function SoundPlayer({
  sounds,
  resolveAsset,
  volume = 1,
}: {
  sounds: SoundCue[]
  resolveAsset: (id: string) => string | null
  /** 0 … 1 (Gesamt × Effekte, ab Etappe 5f) */
  volume?: number
}): null {
  // Beim Start (z. B. Spielstand laden) nichts Altes nachspielen
  const played = useRef(sounds.at(-1)?.n ?? 0)
  const newest = sounds.at(-1)?.n ?? 0
  useEffect(() => {
    // Neustart des Spiels: die Nummern beginnen wieder bei 1
    if (newest < played.current) played.current = 0
    for (const cue of sounds) {
      if (cue.n <= played.current) continue
      const url = resolveAsset(cue.assetId)
      if (url) playSound(url, cue.volume * volume, cue.music)
    }
    played.current = Math.max(played.current, newest)
  }, [newest])
  return null
}
