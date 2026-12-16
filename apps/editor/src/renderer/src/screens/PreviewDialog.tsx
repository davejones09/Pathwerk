import {
  findBoard,
  resolveText,
  type Language,
  type PageElement,
  expandRepeaters,
  initialValues,
  objectImages,
  chartData,
  gameEnvironment,
} from '@pathwerk/core'
import { PageView, pageLayout, type RenderContext } from '@pathwerk/player'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Help } from '../components/Help'
import { LANGUAGE_NAMES } from '../i18n'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Bildschirmformate zum Ausprobieren der Verankerung (Breite : Höhe). `null` = genau die Arbeitsfläche. */
const SCREENS: { id: string; ratio: [number, number] | null }[] = [
  { id: 'board', ratio: null },
  { id: '16:9', ratio: [16, 9] },
  { id: '16:10', ratio: [16, 10] },
  { id: '4:3', ratio: [4, 3] },
  { id: '21:9', ratio: [21, 9] },
  { id: 'phoneLandscape', ratio: [19.5, 9] },
  { id: 'phonePortrait', ratio: [9, 19.5] },
  { id: 'tabletPortrait', ratio: [3, 4] },
]

const BAR_HEIGHT = 52

function useWindowSize(): { width: number; height: number } {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  useEffect(() => {
    const onResize = (): void => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

/**
 * Zeigt die aktuelle Seite so, wie der Spieler sie sieht – mit demselben Player wie später im Spiel.
 * Buttons reagieren auf die Maus; wohin sie führen, kommt in Etappe 3.
 */
export function PreviewDialog(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { dir, data } = useProject()
  const { currentPageId, setPage, setPreviewOpen, contentLanguage, previewScreen } = useEditorUi()
  const [screenId, setScreenId] = useState(previewScreen)
  const [language, setLanguage] = useState<Language | null>(contentLanguage)
  const [clicked, setClicked] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)
  const win = useWindowSize()

  const pages = useMemo(() => data?.pages ?? [], [data])
  const index = pages.findIndex((p) => p.id === currentPageId)
  // Vorlagen lassen sich auch ansehen (ohne Blättern)
  const page = pages[index] ?? (data ? findBoard(data, currentPageId) : undefined)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.key === 'F5') {
        e.preventDefault()
        setPreviewOpen(false)
      } else if (e.key === 'ArrowRight' && pages[index + 1]) setPage(pages[index + 1]!.id)
      else if (e.key === 'ArrowLeft' && pages[index - 1]) setPage(pages[index - 1]!.id)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [pages, index, setPage, setPreviewOpen])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  if (!data || !dir || !page) return null
  const main = data.project.mainLanguage
  const lang = language ?? main
  const assetIds = new Set<string>(data.media.assets.map((a) => a.id))

  const context: RenderContext = {
    language: lang,
    fallbackLanguage: main,
    orientation: data.project.orientation,
    mode: 'play',
    resolveAsset: (id) =>
      assetIds.has(id) ? (window.pathwerk?.media.previewUrl(dir, id) ?? null) : null,
    isVideo: (id) => data.media.assets.some((a) => a.id === id && a.kind === 'video'),
    // Wiederholer und Bilder aus Objekten mit den Startwerten zeigen
    expandPage: (p) => expandRepeaters(data, initialValues(data.variables.variables), p),
    objectImages: (objectId, folder) => objectImages(data, objectId, folder),
    objectId: page.context ?? null,
    previewEnv: gameEnvironment(data, initialValues(data.variables.variables)),
    dialogData: () => data,
    chartData: (props) =>
      chartData(data, initialValues(data.variables.variables), props, lang, main),
    onButtonClick: (el: PageElement) => {
      const label = resolveText(
        (el.props as { label?: Record<string, string> }).label ?? {},
        lang,
        main,
      )
      setClicked(label || el.name)
      window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setClicked(null), 2500)
    },
  }

  // Verfügbare Fläche → Bildschirm im gewählten Format → Seite darin
  const area = { width: win.width - 48, height: win.height - BAR_HEIGHT - 48 }
  const ratio = SCREENS.find((s) => s.id === screenId)?.ratio
  const board = pageLayout(data.project.orientation).board
  const [rw, rh] = ratio ?? [board.width, board.height]
  const fit = Math.min(area.width / rw, area.height / rh)
  const screen = { width: rw * fit, height: rh * fit }
  const layout = pageLayout(data.project.orientation, ratio ? screen : undefined, page)
  const scale = screen.width / layout.width

  return (
    <div className="preview" role="dialog" aria-label={t('preview.title')} data-testid="preview">
      <div className="preview-bar">
        <strong>{t('preview.title')}</strong>
        <span className="muted">
          {page.name} · {index + 1}/{pages.length}
        </span>
        <button
          type="button"
          className="btn small"
          disabled={index <= 0}
          onClick={() => setPage(pages[index - 1]!.id)}
        >
          ←
        </button>
        <button
          type="button"
          className="btn small"
          disabled={index >= pages.length - 1}
          onClick={() => setPage(pages[index + 1]!.id)}
        >
          →
        </button>
        <span className="spacer" />
        <label className="control">
          {t('preview.screen')}
          <Help text={t('help.previewScreen')} />
          <select
            value={screenId}
            onChange={(e) => setScreenId(e.target.value)}
            data-testid="preview-screen"
          >
            {SCREENS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(`preview.screens.${s.id.replace(':', '_')}`)}
              </option>
            ))}
          </select>
        </label>
        {data.project.languages.length > 1 && (
          <label className="control">
            {t('canvas.contentLanguage')}
            <select value={lang} onChange={(e) => setLanguage(e.target.value as Language)}>
              {data.project.languages.map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_NAMES[l]}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => setPreviewOpen(false)}
          data-testid="close-preview"
        >
          {t('common.close')} <kbd>Esc</kbd>
        </button>
      </div>
      <div className="preview-stage">
        <div
          key={page.id}
          className="preview-screen"
          // Lange Seiten: im Bildschirm scrollen wie im Spiel
          style={{
            width: screen.width,
            height: screen.height,
            overflowY: layout.scrolls ? 'auto' : 'hidden',
            overflowX: 'hidden',
          }}
          data-testid="preview-screen-box"
        >
          <div style={{ width: layout.width * scale, height: layout.height * scale }}>
            <div
              style={{
                transform: `scale(${scale})`,
                transformOrigin: '0 0',
                width: layout.width,
                height: layout.height,
              }}
            >
              <PageView page={page} context={context} {...(ratio ? { screen } : {})} />
            </div>
          </div>
        </div>
      </div>
      {ratio && <p className="preview-hint">{t('preview.anchorHint')}</p>}
      {clicked !== null && (
        <div className="toast" role="status" data-testid="preview-toast">
          {t('preview.buttonClicked', { name: clicked })}
        </div>
      )}
    </div>
  )
}
