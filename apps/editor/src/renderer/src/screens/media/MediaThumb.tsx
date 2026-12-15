import type { MediaAsset } from '@pathwerk/core'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Kleine Vorschau eines Mediums: Bild, stummes Video oder Abspiel-Knopf für Ton. */
export function MediaThumb({
  asset,
  dir,
  large = false,
}: {
  asset: MediaAsset
  dir: string
  large?: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const url = window.pathwerk?.media.previewUrl(dir, asset.id) ?? ''
  const className = large ? 'thumb large' : 'thumb'

  if (asset.kind === 'image') {
    return (
      <div className={className}>
        <img src={url} alt="" loading="lazy" draggable={false} />
      </div>
    )
  }
  if (asset.kind === 'video') {
    return (
      <div className={className}>
        <video src={url} preload="metadata" muted controls={large} />
      </div>
    )
  }
  return (
    <div className={`${className} audio`}>
      <button
        type="button"
        className="play-button"
        aria-label={playing ? t('media.stop') : t('media.play')}
        onClick={(e) => {
          e.stopPropagation()
          const el = audio.current
          if (!el) return
          if (el.paused) void el.play()
          else {
            el.pause()
            el.currentTime = 0
          }
        }}
      >
        {playing ? '■' : '▶'}
      </button>
      <span className="audio-kind">{t(`media.kind.${asset.kind}`)}</span>
      <audio
        ref={audio}
        src={url}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </div>
  )
}
