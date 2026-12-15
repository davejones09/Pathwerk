import type { MediaAsset, OrderMove } from '@pathwerk/core'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES } from '../i18n'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

interface Props {
  onAddText: () => void
  onAddImage: (asset: MediaAsset) => void
  onFit: () => void
  onReorder: (move: OrderMove) => void
  hasSelection: boolean
}

/** Leiste über der Arbeitsfläche: Elemente einfügen, Reihenfolge, Ansicht, Raster, Sprache. */
export function CanvasToolbar({
  onAddText,
  onAddImage,
  onFit,
  onReorder,
  hasSelection,
}: Props): React.JSX.Element {
  const { t } = useTranslation()
  const { dir, data } = useProject()
  const ui = useEditorUi()
  const [picking, setPicking] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)
  const images = data?.media.assets.filter((a) => a.kind === 'image') ?? []
  const languages = data?.project.languages ?? []

  useEffect(() => {
    if (!picking) return
    const close = (e: PointerEvent): void => {
      if (!pickerRef.current?.contains(e.target as Node)) setPicking(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [picking])

  return (
    <div className="canvas-toolbar">
      <button type="button" className="tool" onClick={onAddText} data-testid="add-text">
        <span aria-hidden="true">T</span> {t('canvas.addText')}
      </button>
      <div className="picker" ref={pickerRef}>
        <button
          type="button"
          className="tool"
          onClick={() => setPicking((v) => !v)}
          data-testid="add-image"
        >
          <span aria-hidden="true">▣</span> {t('canvas.addImage')}
        </button>
        {picking && (
          <div className="picker-menu" data-testid="image-picker">
            {images.length === 0 && <p className="muted">{t('canvas.noImages')}</p>}
            {images.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setPicking(false)
                  onAddImage(a)
                }}
              >
                {dir && <img src={window.pathwerk?.media.previewUrl(dir, a.id)} alt="" />}
                <span>{a.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <span className="tool-separator" />
      <button
        type="button"
        className="tool icon"
        disabled={!hasSelection}
        onClick={() => onReorder('front')}
        title={`${t('canvas.toFront')} (Ctrl+Shift+])`}
      >
        ⤒
      </button>
      <button
        type="button"
        className="tool icon"
        disabled={!hasSelection}
        onClick={() => onReorder('forward')}
        title={`${t('canvas.forward')} (Ctrl+])`}
      >
        ↑
      </button>
      <button
        type="button"
        className="tool icon"
        disabled={!hasSelection}
        onClick={() => onReorder('backward')}
        title={`${t('canvas.backward')} (Ctrl+[)`}
      >
        ↓
      </button>
      <button
        type="button"
        className="tool icon"
        disabled={!hasSelection}
        onClick={() => onReorder('back')}
        title={`${t('canvas.toBack')} (Ctrl+Shift+[)`}
      >
        ⤓
      </button>

      <span className="spacer" />

      {languages.length > 1 && (
        <label className="control">
          {t('canvas.contentLanguage')}
          <select
            value={ui.contentLanguage ?? data?.project.mainLanguage}
            onChange={(e) =>
              ui.setContentLanguage(
                e.target.value === data?.project.mainLanguage ? null : (e.target.value as never),
              )
            }
            data-testid="content-language"
          >
            {languages.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        className="tool"
        aria-pressed={ui.showGrid}
        onClick={() => ui.setGrid({ showGrid: !ui.showGrid })}
        data-testid="toggle-grid"
      >
        {t('canvas.grid')}
      </button>
      {ui.showGrid && (
        <select
          value={ui.gridSize}
          onChange={(e) => ui.setGrid({ gridSize: Number(e.target.value) })}
          title={t('canvas.gridSize')}
        >
          {[10, 20, 40, 60, 120].map((n) => (
            <option key={n} value={n}>
              {n} px
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="tool"
        aria-pressed={ui.snap}
        onClick={() => ui.setGrid({ snap: !ui.snap })}
      >
        {t('canvas.snap')}
      </button>
      <span className="tool-separator" />
      <button type="button" className="tool" onClick={onFit} title={`${t('canvas.fit')} (Ctrl+0)`}>
        {t('canvas.fit')}
      </button>
      <span className="zoom-label" data-testid="zoom">
        {Math.round(ui.zoom * 100)} %
      </span>
    </div>
  )
}
