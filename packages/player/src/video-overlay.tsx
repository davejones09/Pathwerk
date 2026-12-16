import { subtitleAt, type SubtitleCue, type VideoCue } from '@pathwerk/core'
import { useEffect, useRef, useState } from 'react'
import { holdMusic } from './sounds'
import { SubtitleLine } from './render'

/**
 * Etappe 5d: Video im Vollbild („Video abspielen“). Liegt über der Seite, zu der das Spiel schon
 * weitergegangen ist. Zu Ende oder (wenn erlaubt) weggeklickt → man sieht diese Seite.
 */
export function VideoOverlay({
  videos,
  resolveAsset,
  volume = 1,
  subtitles,
}: {
  videos: VideoCue[]
  resolveAsset: (id: string) => string | null
  volume?: number
  subtitles?: (assetId: string) => SubtitleCue[] | undefined
}) {
  const [subtitle, setSubtitle] = useState<string | null>(null)
  // Beim Laden eines Spielstands nichts Altes nachspielen
  const seen = useRef(videos.at(-1)?.n ?? 0)
  const [current, setCurrent] = useState<VideoCue | null>(null)
  const newest = videos.at(-1)
  const newestN = newest?.n ?? 0

  useEffect(() => {
    if (newestN < seen.current) seen.current = 0 // Neustart
    if (newest && newest.n > seen.current) {
      seen.current = newest.n
      setCurrent(newest)
    }
  }, [newestN, newest])

  const url = current ? resolveAsset(current.assetId) : null
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!current || current.music === 'keep') return
    const release = holdMusic(current.music)
    return release
  }, [current])

  useEffect(() => {
    if (ref.current) ref.current.volume = Math.max(0, Math.min(1, volume))
  }, [volume, url])

  if (!current) return null
  if (!url) {
    // Datei fehlt – nicht hängen bleiben
    queueMicrotask(() => setCurrent(null))
    return null
  }
  return (
    <div
      data-testid="game-video"
      onClick={() => current.skippable && setCurrent(null)}
      style={{
        position: 'absolute',
        inset: 0,
        background: '#000',
        zIndex: 20,
        cursor: current.skippable ? 'pointer' : 'default',
      }}
    >
      <video
        ref={ref}
        src={url}
        autoPlay
        playsInline
        controls={false}
        disablePictureInPicture
        onContextMenu={(e) => e.preventDefault()}
        onEnded={() => setCurrent(null)}
        onTimeUpdate={(e) => {
          const cues = subtitles?.(current.assetId)
          setSubtitle(cues ? subtitleAt(cues, e.currentTarget.currentTime * 1000) : null)
        }}
        onError={() => setCurrent(null)}
        style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
      />
      {subtitle && <SubtitleLine text={subtitle} size={28} />}
      {current.skippable && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: 18,
            bottom: 16,
            color: 'rgba(255,255,255,0.75)',
            font: '20px Inter, system-ui, sans-serif',
          }}
        >
          ⏭
        </div>
      )}
    </div>
  )
}
