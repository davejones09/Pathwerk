import { keptSegments, cutDuration, type MediaAsset, type VideoCut } from '@pathwerk/core'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Help } from '../../components/Help'
import { Modal } from '../../components/Modal'
import { useProject } from '../../store/project'

/**
 * Etappe 5d: kleiner Video-Editor. Anfang und Ende kürzen, beliebig viele Stücke herausschneiden,
 * Ton entfernen oder leiser machen. „Schnitt anwenden“ erzeugt mit FFmpeg eine **neue Datei**
 * (Davids Entscheidung) – das Original bleibt unverändert im Projekt.
 */

const fmt = (ms: number): string => {
  const s = Math.max(0, ms) / 1000
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

/** „1:23,4“ oder „83.4“ → Millisekunden */
function parseTime(text: string): number | null {
  const clean = text.trim().replace(',', '.')
  const parts = clean.split(':')
  const nums = parts.map(Number)
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null
  const seconds = nums.length === 2 ? nums[0]! * 60 + nums[1]! : nums[0]!
  return Math.round(seconds * 1000)
}

function TimeInput({
  value,
  onChange,
  onNow,
  testId,
}: {
  value: number
  onChange: (ms: number) => void
  onNow: () => void
  testId: string
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <span className="time-input">
      <input
        key={value}
        type="text"
        defaultValue={fmt(value)}
        onBlur={(e) => {
          const ms = parseTime(e.target.value)
          if (ms !== null) onChange(ms)
          else e.target.value = fmt(value)
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        data-testid={testId}
      />
      <button type="button" className="btn small" onClick={onNow} title={t('videoEditor.nowHint')}>
        ⏱ {t('videoEditor.now')}
      </button>
    </span>
  )
}

export function VideoEditorDialog({
  asset,
  dir,
  onClose,
}: {
  asset: MediaAsset
  dir: string
  onClose: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const startImport = useProject((s) => s.startImport)
  const video = useRef<HTMLVideoElement>(null)
  const [duration, setDuration] = useState(asset.durationMs ?? 0)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState<number | null>(null)
  const [removed, setRemoved] = useState<{ from: number; to: number }[]>([])
  const [mute, setMute] = useState(false)
  const [volume, setVolume] = useState(100)
  const [name, setName] = useState(`${asset.name}_schnitt`)

  const stop = end ?? duration
  const keep = keptSegments(duration, start, stop, removed)
  const cut: VideoCut = { keep, mute, volume }
  const now = (): number => Math.round((video.current?.currentTime ?? 0) * 1000)
  const seek = (ms: number): void => {
    if (video.current) video.current.currentTime = ms / 1000
  }
  const pct = (ms: number): string => `${duration > 0 ? (ms / duration) * 100 : 0}%`

  function apply(): void {
    void startImport(
      [
        {
          path: '',
          kind: 'video',
          category: asset.category,
          fromAssetId: asset.id,
          cut,
          name,
        },
      ],
      false,
    )
    onClose()
  }

  return (
    <Modal
      title={t('videoEditor.title')}
      onClose={onClose}
      testId="video-editor"
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={keep.length === 0 || duration === 0}
            onClick={apply}
            data-testid="video-editor-apply"
          >
            ✂ {t('videoEditor.apply')}
          </button>
        </>
      }
    >
      <div className="video-editor">
        <video
          ref={video}
          src={window.pathwerk?.media.previewUrl(dir, asset.id)}
          controls
          onLoadedMetadata={(e) => {
            const ms = Math.round(e.currentTarget.duration * 1000)
            if (Number.isFinite(ms) && ms > 0) setDuration(ms)
          }}
        />
        {/* Zeitleiste: hell = bleibt, dunkel = fällt weg. Klick springt an die Stelle. */}
        <div
          className="video-timeline"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            seek(((e.clientX - rect.left) / rect.width) * duration)
          }}
          data-testid="video-timeline"
        >
          {keep.map((k, i) => (
            <span
              key={i}
              className="kept"
              style={{ left: pct(k.from), width: pct(k.to - k.from) }}
            />
          ))}
        </div>
        <small className="muted">
          {t('videoEditor.lengths', { before: fmt(duration), after: fmt(cutDuration(cut)) })}
        </small>

        <div className="video-editor-grid">
          <span>
            {t('videoEditor.start')} <Help text={t('help.videoStart')} />
          </span>
          <TimeInput
            value={start}
            onChange={setStart}
            onNow={() => setStart(now())}
            testId="video-start"
          />
          <span>
            {t('videoEditor.end')} <Help text={t('help.videoEnd')} />
          </span>
          <TimeInput
            value={stop}
            onChange={(ms) => setEnd(ms)}
            onNow={() => setEnd(now())}
            testId="video-end"
          />
        </div>

        <strong>
          {t('videoEditor.removed')} <Help text={t('help.videoRemoved')} />
        </strong>
        {removed.length === 0 && <small className="muted">{t('videoEditor.noRemoved')}</small>}
        {removed.map((r, i) => (
          <div key={i} className="video-editor-grid" data-testid="video-removed">
            <span>{t('videoEditor.from')}</span>
            <TimeInput
              value={r.from}
              onChange={(from) => setRemoved(removed.map((x, j) => (j === i ? { ...x, from } : x)))}
              onNow={() => setRemoved(removed.map((x, j) => (j === i ? { ...x, from: now() } : x)))}
              testId={`video-removed-from-${i}`}
            />
            <span>{t('videoEditor.to')}</span>
            <span className="time-input">
              <TimeInput
                value={r.to}
                onChange={(to) => setRemoved(removed.map((x, j) => (j === i ? { ...x, to } : x)))}
                onNow={() => setRemoved(removed.map((x, j) => (j === i ? { ...x, to: now() } : x)))}
                testId={`video-removed-to-${i}`}
              />
              <button
                type="button"
                className="icon-button small"
                onClick={() => setRemoved(removed.filter((_, j) => j !== i))}
                title={t('videoEditor.keepAgain')}
              >
                ✕
              </button>
            </span>
          </div>
        ))}
        <button
          type="button"
          className="btn small"
          onClick={() => {
            const from = now()
            setRemoved([...removed, { from, to: Math.min(stop, from + 2000) }])
          }}
          data-testid="video-add-removed"
        >
          + {t('videoEditor.addRemoved')}
        </button>

        <label className="check">
          <input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} />
          {t('videoEditor.mute')}
        </label>
        {!mute && (
          <label className="field">
            <span className="field-label">
              {t('videoEditor.volume')} <Help text={t('help.videoVolume')} />
            </span>
            <input
              type="range"
              min={0}
              max={200}
              step={5}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
            />
            <small className="muted">{volume} %</small>
          </label>
        )}
        <label className="field">
          <span className="field-label">
            {t('videoEditor.name')} <Help text={t('help.videoNewName')} />
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            data-testid="video-editor-name"
          />
        </label>
      </div>
    </Modal>
  )
}
