import { useEffect, useRef, useState } from 'react'
import introUrl from './assets/pathwerk-intro.mp4?url'

/**
 * Davids Wunsch: Das Pathwerk-Intro (5 s) läuft beim Start der Software und vor jedem Spiel,
 * das mit Pathwerk gebaut wurde. Klick, Leertaste, Enter oder Esc überspringen es.
 * Lässt der Browser keinen Ton ohne Klick zu, läuft es stumm.
 */
export function PathwerkIntro({
  onDone,
  volume = 1,
}: {
  onDone: () => void
  /** 0–1 */
  volume?: number
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [leaving, setLeaving] = useState(false)
  const done = useRef(false)

  const finish = (): void => {
    if (done.current) return
    done.current = true
    setLeaving(true)
    window.setTimeout(onDone, 350)
  }

  useEffect(() => {
    const v = video.current
    if (!v) return
    v.volume = Math.max(0, Math.min(1, volume))
    v.play().catch(() => {
      // Autoplay mit Ton blockiert → stumm abspielen
      v.muted = true
      v.play().catch(() => finish())
    })
    const onKey = (e: KeyboardEvent): void => {
      if (['Escape', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        finish()
      }
    }
    window.addEventListener('keydown', onKey)
    // Sicherheitsnetz, falls das Video hängt
    const timeout = window.setTimeout(finish, 9000)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(timeout)
    }
  }, [])

  return (
    <div
      data-testid="pathwerk-intro"
      onClick={finish}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: '#0b1030',
        display: 'grid',
        placeItems: 'center',
        cursor: 'pointer',
        opacity: leaving ? 0 : 1,
        transition: 'opacity 350ms ease',
      }}
    >
      <video
        ref={video}
        src={introUrl}
        playsInline
        onEnded={finish}
        onError={finish}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </div>
  )
}

/** Soll das Intro gezeigt werden? (Adresse `?intro=0` = nein, z. B. in automatischen Tests) */
export function introWanted(): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('intro') !== '0'
}
