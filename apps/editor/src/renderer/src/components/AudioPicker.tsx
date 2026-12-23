import type { Id, MediaAsset } from '@pathwerk/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'
import { Popover } from './Popover'

const duration = (ms?: number): string => {
  if (!ms) return ''
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Nur ein Ton auf einmal: Vorhören beendet das vorige */
const player: { current: HTMLAudioElement | null } = { current: null }
function stopListening(): void {
  player.current?.pause()
  player.current = null
}
function startListening(url: string, onEnd: () => void): void {
  stopListening()
  const audio = new Audio(url)
  audio.onended = onEnd
  void audio.play().catch(() => undefined)
  player.current = audio
}

/**
 * Davids Wunsch: Sound- und Musik-Auswahl wie bei Bildern – Suche, Ordner, Vorhören (▶) und
 * Länge. Mit `onAdd` + `addLabel` wählt man mehrere auf einmal (Playlist).
 */
export function AudioPicker({
  kind,
  value,
  onChange,
  extra = [],
  onAdd,
  addLabel,
  testId,
}: {
  kind: 'sound' | 'music'
  value?: string
  onChange?: (value: string) => void
  /** Zusätzliche Einträge oben, z. B. „Standard“ und „Keiner“ */
  extra?: { value: string; label: string }[]
  onAdd?: (ids: Id[]) => void
  addLabel?: string
  testId: string
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { dir, media } = useProject()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [chosen, setChosen] = useState<Id[]>([])
  const [now, setNow] = useState<Id | null>(null)
  const multi = !!onAdd
  const assets = useMemo(() => (media?.assets ?? []).filter((a) => a.kind === kind), [media, kind])
  const folders = useMemo(() => [...new Set(assets.map((a) => a.category))].sort(), [assets])
  useEffect(() => stopListening, [])
  if (!media) return null
  const query = search.trim().toLowerCase()
  const shown = assets.filter(
    (a) =>
      (!folder || a.category === folder) &&
      (!query ||
        a.name.toLowerCase().includes(query) ||
        a.originalName.toLowerCase().includes(query)),
  )
  const label = (a: MediaAsset): string => a.file.split('/').pop() ?? a.name

  function listen(a: MediaAsset): void {
    if (now === a.id) {
      stopListening()
      setNow(null)
      return
    }
    const url = dir ? window.pathwerk?.media.previewUrl(dir, a.id) : null
    if (!url) return
    startListening(url, () => setNow((n) => (n === a.id ? null : n)))
    setNow(a.id)
  }

  function close(): void {
    stopListening()
    setNow(null)
    setOpen(false)
    setChosen([])
  }

  const current = value ? assets.find((a) => a.id === value) : undefined
  const currentLabel = current
    ? label(current)
    : (extra.find((e) => e.value === value)?.label ?? t('audioPicker.none'))
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={multi ? 'btn small' : 'audio-picker-button'}
        onClick={() => setOpen(true)}
        data-testid={testId}
      >
        {multi ? addLabel : `${kind === 'music' ? '🎵' : '🔊'} ${currentLabel}`}
      </button>
      {open && (
        <Popover anchor={anchor} onClose={close} width={360} testId={`${testId}-popover`}>
          <input
            autoFocus
            className="search"
            placeholder={t('audioPicker.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {folders.length > 1 && (
            <div className="asset-picker-folders">
              <button
                type="button"
                className={folder === null ? 'chip active' : 'chip'}
                onClick={() => setFolder(null)}
              >
                {t('audioPicker.all')}
              </button>
              {folders.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={folder === f ? 'chip active' : 'chip'}
                  onClick={() => setFolder(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
          <ul className="audio-picker-list">
            {!multi &&
              extra.map((e) => (
                <li key={e.value}>
                  <button
                    type="button"
                    className={e.value === value ? 'audio-row active' : 'audio-row'}
                    onClick={() => {
                      onChange?.(e.value)
                      close()
                    }}
                  >
                    <span className="audio-name">{e.label}</span>
                  </button>
                </li>
              ))}
            {shown.map((a) => {
              const selected = multi ? chosen.includes(a.id) : a.id === value
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    className="icon-button small"
                    title={t('audioPicker.listen')}
                    onClick={() => listen(a)}
                    data-testid="audio-listen"
                  >
                    {now === a.id ? '■' : '▶'}
                  </button>
                  <button
                    type="button"
                    className={selected ? 'audio-row active' : 'audio-row'}
                    onClick={() => {
                      if (multi)
                        setChosen((c) =>
                          c.includes(a.id) ? c.filter((x) => x !== a.id) : [...c, a.id],
                        )
                      else {
                        onChange?.(a.id)
                        close()
                      }
                    }}
                    data-testid="audio-item"
                  >
                    {multi && <span aria-hidden="true">{selected ? '✓ ' : ''}</span>}
                    <span className="audio-name">{label(a)}</span>
                    <small className="muted">{duration(a.durationMs)}</small>
                  </button>
                </li>
              )
            })}
            {shown.length === 0 && (
              <li className="muted small-text">
                {kind === 'music' ? t('music.noMusic') : t('audioPicker.noSounds')}
              </li>
            )}
          </ul>
          {multi && (
            <button
              type="button"
              className="btn primary small"
              disabled={chosen.length === 0}
              onClick={() => {
                onAdd?.(chosen)
                close()
              }}
              data-testid={`${testId}-confirm`}
            >
              {t('audioPicker.add', { count: chosen.length })}
            </button>
          )}
        </Popover>
      )}
    </>
  )
}
