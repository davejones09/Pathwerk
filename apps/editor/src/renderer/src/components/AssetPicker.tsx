import type { Id, MediaAsset } from '@pathwerk/core'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'
import { Popover } from './Popover'

type Kind = 'image' | 'video'

/**
 * Auswahl eines Bildes oder Videos mit kleinen Vorschaubildern statt einer langen Namensliste.
 * Knopf zeigt das gewählte Medium; Klick öffnet ein Raster mit Suche und Ordnern.
 * `addLabel`: Knopf heißt „+ …“ und zeigt nichts Gewähltes (zum Hinzufügen zu einer Liste).
 * Dann wählt man mehrere aus (Klick = an/aus, Umschalt + Klick = Bereich, „Alle“ = alles
 * Sichtbare, z. B. einen ganzen Ordner) und fügt sie mit einem Klick hinzu (`onAdd`).
 */
export function AssetPicker({
  value,
  kinds,
  onChange,
  onAdd,
  emptyLabel,
  addLabel,
  exclude = [],
  testId,
}: {
  value?: Id | null
  kinds: Kind[]
  onChange?: (id: Id | null) => void
  /** Hinzufügen-Knopf: alle gewählten Medien auf einmal */
  onAdd?: (ids: Id[]) => void
  /** Text für „kein Bild“ – ohne Angabe gibt es diese Kachel nicht */
  emptyLabel?: string
  /** gesetzt = Hinzufügen-Knopf statt Auswahlfeld */
  addLabel?: string
  exclude?: Id[]
  testId?: string
}): React.JSX.Element {
  const { t } = useTranslation()
  const { dir, media } = useProject()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [chosen, setChosen] = useState<Id[]>([])
  const [lastClicked, setLastClicked] = useState<Id | null>(null)
  const multi = !!addLabel

  const assets = useMemo(
    () =>
      (media?.assets ?? []).filter(
        (a) => (kinds as string[]).includes(a.kind) && !exclude.includes(a.id),
      ),
    [media, kinds, exclude],
  )
  const folders = useMemo(() => [...new Set(assets.map((a) => a.category))].sort(), [assets])
  const query = search.trim().toLowerCase()
  const shown = assets.filter(
    (a) =>
      (!folder || a.category === folder) &&
      (!query ||
        a.name.toLowerCase().includes(query) ||
        a.file.toLowerCase().includes(query) ||
        a.originalName.toLowerCase().includes(query)),
  )
  const current = value ? media?.assets.find((a) => a.id === value) : undefined
  const url = (a: MediaAsset): string => (dir && window.pathwerk?.media.previewUrl(dir, a.id)) || ''

  function pick(id: Id | null): void {
    onChange?.(id)
    setOpen(false)
  }

  function close(): void {
    setOpen(false)
    setChosen([])
    setLastClicked(null)
  }

  /** Mehrfachauswahl: Klick schaltet um, Umschalt + Klick wählt den Bereich bis zum letzten Klick */
  function toggle(id: Id, range: boolean): void {
    if (range && lastClicked) {
      const ids = shown.map((a) => a.id)
      const from = ids.indexOf(lastClicked)
      const to = ids.indexOf(id)
      if (from >= 0 && to >= 0) {
        const part = ids.slice(Math.min(from, to), Math.max(from, to) + 1)
        setChosen((c) => [...c, ...part.filter((x) => !c.includes(x))])
        setLastClicked(id)
        return
      }
    }
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
    setLastClicked(id)
  }

  function addChosen(): void {
    // Reihenfolge wie im Raster, nicht wie angeklickt
    const order = assets.map((a) => a.id)
    const ids = [...chosen].sort((a, b) => order.indexOf(a) - order.indexOf(b))
    if (ids.length > 0) {
      if (onAdd) onAdd(ids)
      else ids.forEach((id) => onChange?.(id))
    }
    close()
  }

  const allShownChosen = shown.length > 0 && shown.every((a) => chosen.includes(a.id))

  const preview = (a: MediaAsset): React.JSX.Element =>
    a.kind === 'video' ? (
      <video src={url(a)} preload="metadata" muted />
    ) : (
      <img src={url(a)} alt="" loading="lazy" draggable={false} />
    )

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={addLabel ? 'btn small asset-picker add' : 'asset-picker'}
        onClick={() => (open ? close() : setOpen(true))}
        data-testid={testId}
      >
        {addLabel ? (
          <span>+ {addLabel}</span>
        ) : (
          <>
            <span className="asset-picker-thumb">{current && preview(current)}</span>
            <span className="asset-picker-name">
              {current ? current.name : value ? t('picker.missing') : (emptyLabel ?? '–')}
            </span>
            <span className="asset-picker-arrow" aria-hidden="true">
              ▾
            </span>
          </>
        )}
      </button>
      {open && (
        <Popover
          anchor={anchor}
          onClose={close}
          width={420}
          testId={testId ? `${testId}-menu` : undefined}
        >
          <input
            type="search"
            autoFocus
            placeholder={t('picker.search')}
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
                {t('picker.all')}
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
          <div className="asset-picker-grid">
            {emptyLabel !== undefined && !addLabel && (
              <button
                type="button"
                className={!value ? 'asset-tile selected' : 'asset-tile'}
                onClick={() => pick(null)}
                data-testid={testId ? `${testId}-none` : undefined}
              >
                <span className="asset-tile-thumb empty">∅</span>
                <span className="asset-tile-name">{emptyLabel}</span>
              </button>
            )}
            {shown.map((a) => (
              <button
                key={a.id}
                type="button"
                className={
                  (multi ? chosen.includes(a.id) : a.id === value)
                    ? 'asset-tile selected'
                    : 'asset-tile'
                }
                title={`${a.name} (${a.category})`}
                onClick={(e) => (multi ? toggle(a.id, e.shiftKey) : pick(a.id))}
                aria-pressed={multi ? chosen.includes(a.id) : undefined}
                data-testid={testId ? `${testId}-option` : undefined}
                data-asset={a.id}
              >
                <span className="asset-tile-thumb">
                  {preview(a)}
                  {a.kind === 'video' && <span className="asset-tile-badge">🎬</span>}
                  {multi && chosen.includes(a.id) && (
                    <span className="asset-tile-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </span>
                <span className="asset-tile-name">{a.name}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 && <p className="muted small">{t('picker.nothing')}</p>}
          {multi && (
            <div className="asset-picker-footer">
              <button
                type="button"
                className="btn small"
                disabled={shown.length === 0}
                onClick={() =>
                  setChosen((c) =>
                    allShownChosen
                      ? c.filter((id) => !shown.some((a) => a.id === id))
                      : [...c, ...shown.map((a) => a.id).filter((id) => !c.includes(id))],
                  )
                }
                data-testid={testId ? `${testId}-all` : undefined}
              >
                {allShownChosen ? t('picker.selectNone') : t('picker.selectAll')}
              </button>
              <span className="muted small">{t('picker.multiHint')}</span>
              <button
                type="button"
                className="btn small primary"
                disabled={chosen.length === 0}
                onClick={addChosen}
                data-testid={testId ? `${testId}-confirm` : undefined}
              >
                {t('picker.addCount', { count: chosen.length })}
              </button>
            </div>
          )}
        </Popover>
      )}
    </>
  )
}
