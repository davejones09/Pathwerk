import type { AlignMode, MediaAsset, MediaKind, OrderMove } from '@pathwerk/core'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Help } from '../components/Help'
import { LANGUAGE_NAMES } from '../i18n'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

type ArrangeMode = AlignMode | 'distribute-h' | 'distribute-v'

interface Props {
  onAddText: () => void
  onAddImage: (asset: MediaAsset) => void
  /** Bild-Element, das sein Bild aus einem Objekt holt (Personen, Orte & Objekte) */
  onAddObjectImage: () => void
  onAddDialogBox: () => void
  /** Wiederholer (Liste aus allen Objekten einer Art) */
  onAddRepeater: () => void
  onAddButton: () => void
  onAddVideo: (asset: MediaAsset) => void
  onAddRandom: () => void
  onAddControl: (
    type:
      | 'slider'
      | 'toggle'
      | 'input'
      | 'bar'
      | 'chart'
      | 'levelImage'
      | 'achievementList'
      | 'tutorialHint',
  ) => void
  onFit: () => void
  onReorder: (move: OrderMove) => void
  onArrange: (mode: ArrangeMode) => void
  onGroup: (on: boolean) => void
  selectionCount: number
  groupSelected: boolean
}

/** Aufklapp-Menü, das sich bei einem Klick daneben schließt. */
function Dropdown({
  label,
  title,
  testId,
  disabled,
  children,
}: {
  label: ReactNode
  title?: string
  testId?: string
  disabled?: boolean
  children: (close: () => void) => ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])
  return (
    <div className="picker" ref={ref}>
      <button
        type="button"
        className="tool"
        title={title}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        data-testid={testId}
      >
        {label}
      </button>
      {open && children(() => setOpen(false))}
    </div>
  )
}

/** Erster Eintrag im Bild-Menü, sobald es Objekte gibt: „Bild aus Objekt“ */
function ObjectImageChoice({ onPick }: { onPick: () => void }): React.JSX.Element | null {
  const { t } = useTranslation()
  const has = useProject((s) => (s.data?.objects.length ?? 0) > 0)
  if (!has) return null
  return (
    <button type="button" onClick={onPick} data-testid="add-object-image">
      🖼 {t('canvas.addObjectImage')}
    </button>
  )
}

function MediaPicker({
  kind,
  onPick,
  close,
  testId,
  before,
}: {
  kind: MediaKind
  onPick: (a: MediaAsset) => void
  close: () => void
  testId: string
  before?: React.ReactNode
}): React.JSX.Element {
  const { t } = useTranslation()
  const { dir, data } = useProject()
  const assets = data?.media.assets.filter((a) => a.kind === kind) ?? []
  return (
    <div className="picker-menu" data-testid={testId}>
      {before}
      {assets.length === 0 && (
        <p className="muted">{t(kind === 'image' ? 'canvas.noImages' : 'canvas.noVideos')}</p>
      )}
      {assets.map((a) => (
        <button
          key={a.id}
          type="button"
          onClick={() => {
            close()
            onPick(a)
          }}
        >
          {dir && kind === 'image' && (
            <img src={window.pathwerk?.media.previewUrl(dir, a.id)} alt="" />
          )}
          {dir && kind === 'video' && (
            <video src={window.pathwerk?.media.previewUrl(dir, a.id)} preload="metadata" muted />
          )}
          <span>{a.name}</span>
        </button>
      ))}
    </div>
  )
}

/** Leiste über der Arbeitsfläche: Elemente einfügen, Anordnen, Ansicht, Raster, Sprache, Vorschau. */
export function CanvasToolbar(props: Props): React.JSX.Element {
  const { t } = useTranslation()
  const { data } = useProject()
  const ui = useEditorUi()
  const languages = data?.project.languages ?? []
  const has = props.selectionCount > 0

  const align: { mode: ArrangeMode; icon: string; key: string }[] = [
    { mode: 'left', icon: '⇤', key: 'alignLeft' },
    { mode: 'center', icon: '↔', key: 'alignCenter' },
    { mode: 'right', icon: '⇥', key: 'alignRight' },
    { mode: 'top', icon: '⤒', key: 'alignTop' },
    { mode: 'middle', icon: '↕', key: 'alignMiddle' },
    { mode: 'bottom', icon: '⤓', key: 'alignBottom' },
  ]
  const order: { move: OrderMove; icon: string; key: string; keys: string }[] = [
    { move: 'front', icon: '⤒', key: 'toFront', keys: 'Ctrl+Shift+]' },
    { move: 'forward', icon: '↑', key: 'forward', keys: 'Ctrl+]' },
    { move: 'backward', icon: '↓', key: 'backward', keys: 'Ctrl+[' },
    { move: 'back', icon: '⤓', key: 'toBack', keys: 'Ctrl+Shift+[' },
  ]

  return (
    <div className="canvas-toolbar">
      <button
        type="button"
        className="tool"
        onClick={props.onAddText}
        data-testid="add-text"
        title={t('help.addText')}
      >
        <span aria-hidden="true">T</span> {t('canvas.addText')}
      </button>
      <Dropdown
        label={
          <>
            <span aria-hidden="true">▣</span> {t('canvas.addImage')}
          </>
        }
        testId="add-image"
        title={t('help.addImage')}
      >
        {(close) => (
          <>
            <ObjectImageChoice
              onPick={() => {
                close()
                props.onAddObjectImage()
              }}
            />
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('levelImage')
              }}
              data-testid="add-level-image"
              title={t('help.addLevelImage')}
            >
              🪜 {t('elements.levelImage')}
            </button>
            <MediaPicker
              kind="image"
              onPick={props.onAddImage}
              close={close}
              testId="image-picker"
            />
          </>
        )}
      </Dropdown>
      <button
        type="button"
        className="tool"
        onClick={props.onAddButton}
        data-testid="add-button"
        title={t('help.addButton')}
      >
        <span aria-hidden="true">◉</span> {t('canvas.addButton')}
      </button>
      <Dropdown
        label={
          <>
            <span aria-hidden="true">▶</span> {t('canvas.addVideo')}
          </>
        }
        testId="add-video"
        title={t('help.addVideo')}
      >
        {(close) => (
          <MediaPicker kind="video" onPick={props.onAddVideo} close={close} testId="video-picker" />
        )}
      </Dropdown>
      <button
        type="button"
        className="tool"
        onClick={props.onAddRandom}
        data-testid="add-random-media"
        title={t('help.addRandomMedia')}
      >
        <span aria-hidden="true">🎲</span> {t('canvas.addRandomMedia')}
      </button>
      <button
        type="button"
        className="tool"
        onClick={props.onAddRepeater}
        data-testid="add-repeater"
        title={t('help.addRepeater')}
      >
        <span aria-hidden="true">🔁</span> {t('canvas.addRepeater')}
      </button>
      <Dropdown
        label={
          <>
            <span aria-hidden="true">🎚</span> {t('canvas.addControl')}
          </>
        }
        testId="add-control"
        title={t('help.addControl')}
      >
        {(close) => (
          <div className="context-menu toolbar-menu">
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('slider')
              }}
              data-testid="add-slider"
            >
              🎚 {t('elements.slider')}
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('toggle')
              }}
              data-testid="add-toggle"
            >
              ⏻ {t('elements.toggle')}
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('input')
              }}
              data-testid="add-input"
            >
              ⌨ {t('elements.input')}
            </button>
          </div>
        )}
      </Dropdown>
      <Dropdown
        label={
          <>
            <span aria-hidden="true">📊</span> {t('canvas.addDisplay')}
          </>
        }
        testId="add-display"
        title={t('help.addDisplay')}
      >
        {(close) => (
          <div className="context-menu toolbar-menu">
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('bar')
              }}
              data-testid="add-bar"
            >
              ▬ {t('elements.bar')}
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('chart')
              }}
              data-testid="add-chart"
            >
              📊 {t('elements.chart')}
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddDialogBox()
              }}
              data-testid="add-dialog-box"
              title={t('help.addDialogBox')}
            >
              💬 {t('elements.dialogBox')}
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('tutorialHint')
              }}
              data-testid="add-tutorial-hint"
              title={t('help.addTutorialHint')}
            >
              💡 {t('elements.tutorialHint')}
            </button>
            <button
              type="button"
              onClick={() => {
                close()
                props.onAddControl('achievementList')
              }}
              data-testid="add-achievement-list"
              title={t('help.addAchievementList')}
            >
              🏆 {t('elements.achievementList')}
            </button>
          </div>
        )}
      </Dropdown>

      <span className="tool-separator" />
      <Dropdown
        label={t('canvas.arrange')}
        title={t('help.arrange')}
        disabled={!has}
        testId="arrange"
      >
        {(close) => (
          <div className="context-menu toolbar-menu" data-testid="arrange-menu">
            <small className="menu-hint">
              {props.selectionCount === 1 ? t('canvas.alignToPage') : t('canvas.alignToSelection')}
            </small>
            {align.map((a) => (
              <button
                key={a.mode}
                type="button"
                onClick={() => {
                  close()
                  props.onArrange(a.mode)
                }}
                data-testid={`arrange-${a.mode}`}
              >
                <span className="menu-icon">{a.icon}</span> {t(`canvas.${a.key}`)}
              </button>
            ))}
            <hr />
            {(['distribute-h', 'distribute-v'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                disabled={props.selectionCount < 2}
                title={
                  props.selectionCount === 2
                    ? t('canvas.distributeTwoHint')
                    : t('canvas.distributeHint')
                }
                data-testid={`arrange-${mode}`}
                onClick={() => {
                  close()
                  props.onArrange(mode)
                }}
              >
                <span className="menu-icon">{mode === 'distribute-h' ? '⋯' : '⋮'}</span>{' '}
                {t(mode === 'distribute-h' ? 'canvas.distributeH' : 'canvas.distributeV')}
              </button>
            ))}
            <hr />
            {order.map((o) => (
              <button
                key={o.move}
                type="button"
                onClick={() => {
                  close()
                  props.onReorder(o.move)
                }}
              >
                <span className="menu-icon">{o.icon}</span> {t(`canvas.${o.key}`)}{' '}
                <kbd>{o.keys}</kbd>
              </button>
            ))}
          </div>
        )}
      </Dropdown>
      <button
        type="button"
        className="tool"
        disabled={props.selectionCount < 2}
        onClick={() => props.onGroup(true)}
        title={`${t('help.group')} (Ctrl+G)`}
        data-testid="group"
      >
        {t('canvas.group')}
      </button>
      {props.groupSelected && (
        <button
          type="button"
          className="tool"
          onClick={() => props.onGroup(false)}
          title="Ctrl+Shift+G"
          data-testid="ungroup"
        >
          {t('canvas.ungroup')}
        </button>
      )}

      <span className="spacer" />

      {languages.length > 1 && (
        <label className="control">
          {t('canvas.contentLanguage')}
          <Help text={t('help.contentLanguage')} />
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
        title={t('help.grid')}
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
        title={t('help.snap')}
        onClick={() => ui.setGrid({ snap: !ui.snap })}
      >
        {t('canvas.snap')}
      </button>
      <span className="tool-separator" />
      <button
        type="button"
        className="tool"
        onClick={props.onFit}
        title={`${t('help.fit')} (Ctrl+0)`}
        data-testid="fit"
      >
        {t('canvas.fit')}
      </button>
      <span className="zoom-label" data-testid="zoom">
        {Math.round(ui.zoom * 100)} %
      </span>
      <button
        type="button"
        className="tool primary-tool"
        onClick={() => ui.setPreviewOpen(true)}
        data-testid="open-preview"
        title={`${t('help.preview')} (F5)`}
      >
        {t('canvas.preview')}
      </button>
    </div>
  )
}
