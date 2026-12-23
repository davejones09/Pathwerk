import { AssetPicker } from '../../components/AssetPicker'
import {
  ARTBOARD,
  MAX_PAGE_HEIGHT,
  type AnchorMode,
  type Page,
  deleteElements,
  findBoard,
  getElementType,
  isTemplateId,
  pagesUsingTemplate,
  resetBackgroundToTemplate,
  setPageTemplate,
  updateTemplate,
  updateElements,
  updatePage,
  type BackgroundFit,
  type ElementChange,
} from '@pathwerk/core'
import { createElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ChapterFields } from '../../flow/ChapterUi'
import { FieldLabel, Help } from '../../components/Help'
import { FormulaField } from '../../components/FormulaField'
import { ColorField, NumberField, Row, TextField } from '../../components/Fields'
import { useEditorUi } from '../../store/editor-ui'
import { useProject } from '../../store/project'
import { getInspector } from './inspectors'
import { StyleOverridesContext } from '../../components/StyleMark'
import { PageMusicSection } from '../../components/MusicFields'
import { PageEnterFields } from '../../components/PageEnterFields'
import { AnimationFields } from '../../components/MotionFields'
import { StyleSection, TemplateInfo } from './StyleSection'
import { ObjectSelect } from '../../components/ObjectSelect'

/** Eigenschaften der ausgewählten Elemente (Position, Größe … plus die Felder der jeweiligen Art). */
export function ElementProperties(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const ui = useEditorUi()
  const page = data ? findBoard(data, ui.currentPageId) : undefined
  const selected = page?.elements.filter((e) => ui.selectedIds.includes(e.id)) ?? []
  if (!data || !page || selected.length === 0) return null

  const updateAll = (change: ElementChange, labelKey = 'commands.updateElement'): void => {
    execute(
      updateElements(
        data,
        page.id,
        selected.map((e) => ({ id: e.id, change })),
        labelKey,
      ),
    )
  }
  const remove = (): void => {
    execute(
      deleteElements(
        data,
        page.id,
        selected.map((e) => e.id),
      ),
    )
    ui.select([])
  }

  if (selected.length > 1) {
    return (
      <div className="form compact">
        <h3>{t('inspector.multiple', { count: selected.length })}</h3>
        <NumberField
          label={t('inspector.opacity')}
          help={t('help.opacity')}
          value={Math.round((selected[0]!.opacity ?? 1) * 100)}
          min={0}
          max={100}
          suffix="%"
          onCommit={(v) => updateAll({ opacity: v / 100 })}
        />
        <AnchorPicker
          horizontal={selected[0]!.anchor.horizontal}
          vertical={selected[0]!.anchor.vertical}
          onChange={(anchor) => updateAll({ anchor }, 'commands.anchorElement')}
        />
        <button type="button" className="btn" onClick={remove}>
          {t('inspector.delete')}
        </button>
      </div>
    )
  }

  const el = selected[0]!
  const f = el.frame
  const Inspector = getInspector(el.type)
  const update = (change: ElementChange, labelKey?: string): void => {
    execute(updateElements(data, page.id, [{ id: el.id, change }], labelKey))
  }
  const frame = (change: Partial<typeof f>, labelKey = 'commands.moveElement'): void =>
    update({ frame: change }, labelKey)

  return (
    <div className="form compact" data-testid="element-properties">
      <h3>{t(getElementType(el.type)?.labelKey ?? 'elements.unknown')}</h3>
      <TemplateInfo element={el} boardId={page.id} />
      <TextField
        label={t('inspector.name')}
        help={t('help.elementName')}
        value={el.name}
        onCommit={(name) => name.trim() && update({ name }, 'commands.renameElement')}
      />
      <Row>
        <NumberField
          label="X"
          help={t('help.position')}
          value={f.x}
          suffix="px"
          onCommit={(x) => frame({ x })}
          testId="prop-x"
        />
        <NumberField
          label="Y"
          help={t('help.position')}
          value={f.y}
          suffix="px"
          onCommit={(y) => frame({ y })}
          testId="prop-y"
        />
      </Row>
      <Row>
        <NumberField
          label={t('inspector.width')}
          help={t('help.size')}
          value={f.width}
          min={8}
          suffix="px"
          onCommit={(width) => frame({ width }, 'commands.resizeElement')}
          testId="prop-width"
        />
        <NumberField
          label={t('inspector.height')}
          help={t('help.size')}
          value={f.height}
          min={8}
          suffix="px"
          onCommit={(height) => frame({ height }, 'commands.resizeElement')}
        />
      </Row>
      <Row>
        <NumberField
          label={t('inspector.rotation')}
          help={t('help.rotation')}
          value={f.rotation}
          min={-180}
          max={180}
          suffix="°"
          onCommit={(rotation) => frame({ rotation }, 'commands.rotateElement')}
        />
        <NumberField
          label={t('inspector.opacity')}
          help={t('help.opacity')}
          value={Math.round(el.opacity * 100)}
          min={0}
          max={100}
          suffix="%"
          onCommit={(v) => update({ opacity: v / 100 })}
        />
      </Row>
      <StyleSection element={el} boardId={page.id} />
      <StyleOverridesContext.Provider
        value={el.props['styleId'] ? ((el.props['styleOverrides'] as string[]) ?? []) : null}
      >
        {Inspector ? createElement(Inspector, { element: el, update }) : null}
      </StyleOverridesContext.Provider>
      <AnimationFields
        value={el.animation}
        onChange={(animation) => update({ animation }, 'commands.animation')}
      />
      <FormulaField
        label={t('inspector.visibleIf')}
        help={t('help.visibleIf')}
        value={el.visibleIf}
        kind="expression"
        placeholder={t('inspector.visibleIfPlaceholder')}
        onCommit={(visibleIf) => update({ visibleIf }, 'commands.visibleIf')}
        testId="visible-if"
      />
      <FormulaField
        label={t('inspector.chance')}
        help={t('help.chance')}
        value={el.chance ?? ''}
        kind="expression"
        placeholder={t('inspector.chancePlaceholder')}
        onCommit={(chance) => update({ chance }, 'commands.chance')}
        testId="element-chance"
      />
      <ObjectSelect
        value={el.context}
        onChange={(context) => update({ context }, 'commands.appliesTo')}
        emptyLabel={t('objects.likePage')}
        testId="element-context"
      />
      <AnchorPicker
        horizontal={el.anchor.horizontal}
        vertical={el.anchor.vertical}
        onChange={(anchor) => update({ anchor }, 'commands.anchorElement')}
      />
      {el.groupId && <small className="muted">{t('inspector.inGroup')}</small>}
      <button type="button" className="btn" onClick={remove} data-testid="delete-element">
        {t('inspector.delete')}
      </button>
    </div>
  )
}

const MODES: AnchorMode[] = ['start', 'center', 'end']

/**
 * Verankerung: 3 × 3 Felder (links/mitte/rechts × oben/mitte/unten) plus „mitziehen“ je Richtung.
 * Wirkt, wenn das Spiel einen Bildschirm in anderem Format füllt (zum Ausprobieren: Vorschau).
 */
function AnchorPicker({
  horizontal,
  vertical,
  onChange,
}: {
  horizontal: AnchorMode
  vertical: AnchorMode
  onChange: (anchor: { horizontal?: AnchorMode; vertical?: AnchorMode }) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const setPreviewOpen = useEditorUi((s) => s.setPreviewOpen)
  return (
    <div className="field">
      <FieldLabel text={t('inspector.anchor')} help={t('help.anchor')} />
      <div className="anchor-row">
        <div className="anchor-grid" role="group" aria-label={t('inspector.anchor')}>
          {MODES.map((v) =>
            MODES.map((h) => (
              <button
                key={`${h}-${v}`}
                type="button"
                aria-pressed={
                  (horizontal === h || horizontal === 'stretch') &&
                  (vertical === v || vertical === 'stretch')
                }
                onClick={() => onChange({ horizontal: h, vertical: v })}
                title={t(`inspector.anchor_${v}_${h}`)}
                data-testid={`anchor-${h}-${v}`}
              />
            )),
          )}
        </div>
        <div className="anchor-stretch">
          <label className="check">
            <input
              type="checkbox"
              checked={horizontal === 'stretch'}
              onChange={(e) => onChange({ horizontal: e.target.checked ? 'stretch' : 'center' })}
            />
            {t('inspector.stretchH')}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={vertical === 'stretch'}
              onChange={(e) => onChange({ vertical: e.target.checked ? 'stretch' : 'center' })}
            />
            {t('inspector.stretchV')}
          </label>
        </div>
      </div>
      <small className="muted">{t('inspector.anchorHint')}</small>
      <div className="anchor-try">
        <button
          type="button"
          className="btn small"
          onClick={() => setPreviewOpen(true, '21:9')}
          data-testid="anchor-try-wide"
        >
          {t('inspector.anchorTryWide')}
        </button>
        <button type="button" className="btn small" onClick={() => setPreviewOpen(true, '4:3')}>
          {t('inspector.anchorTryNarrow')}
        </button>
      </div>
    </div>
  )
}

/** Eigenschaften der aktuellen Seite, wenn nichts ausgewählt ist. */
export function PageProperties(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, dir, execute } = useProject()
  const pageId = useEditorUi((s) => s.currentPageId)
  const page = data ? findBoard(data, pageId) : undefined
  if (!data || !page) return <p className="muted">{t('pages.noneSelected')}</p>
  const images = data.media.assets.filter((a) => a.kind === 'image')
  const folders = [...new Set(data.pages.map((p) => p.folder).filter(Boolean))]
  const bgAsset = images.find((a) => a.id === page.background.assetId)
  const isTemplate = isTemplateId(page.id)
  const template = data.templates.find((tpl) => tpl.id === page.templateId)

  return (
    <div className="form compact" data-testid="page-properties">
      <h3>{t(isTemplate ? 'templates.template' : 'pages.page')}</h3>
      <TextField
        label={t('inspector.name')}
        help={t('help.elementName')}
        value={page.name}
        testId="page-name"
        onCommit={(name) =>
          execute(
            isTemplate
              ? updateTemplate(data, page.id, { name })
              : updatePage(data, page.id, { name }, 'commands.renamePage'),
          )
        }
      />
      {!isTemplate && (
        <ObjectSelect
          value={page.context}
          onChange={(context) =>
            execute(updatePage(data, page.id, { context }, 'commands.appliesTo'))
          }
          help={t('help.pageAppliesTo')}
          testId="page-context"
        />
      )}
      {!isTemplate && <ChapterFields id={page.id} kind="page" />}
      {isTemplate ? (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={data.templates.find((tpl) => tpl.id === page.id)?.isDefault ?? false}
              onChange={(e) =>
                execute(updateTemplate(data, page.id, { isDefault: e.target.checked }))
              }
              data-testid="template-default"
            />
            {t('templates.isDefault')}
            <Help text={t('help.templateDefault')} />
          </label>
          <small className="muted">
            {t('templates.usedOn', { count: pagesUsingTemplate(data, page.id).length })}
          </small>
        </>
      ) : (
        <label className="field">
          <FieldLabel text={t('templates.template')} help={t('help.pageTemplate')} />
          <select
            value={page.templateId ?? ''}
            onChange={(e) =>
              execute(setPageTemplate(data, page.id, (e.target.value || null) as never))
            }
            data-testid="page-template"
          >
            <option value="">{t('templates.none')}</option>
            {data.templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {template && !page.backgroundLinked && (
        <button
          type="button"
          className="btn small"
          onClick={() => execute(resetBackgroundToTemplate(data, page.id))}
          data-testid="background-reset"
        >
          {t('templates.resetBackground')}
        </button>
      )}
      {!isTemplate && (
        <>
          <TextField
            label={t('pages.folder')}
            help={t('help.pageFolder')}
            value={page.folder}
            list="page-folders-props"
            placeholder={t('pages.folderPlaceholder')}
            onCommit={(folder) =>
              execute(updatePage(data, page.id, { folder }, 'commands.movePage'))
            }
          />
          <datalist id="page-folders-props">
            {folders.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </>
      )}
      {!isTemplate && <PageHeightField page={page} />}
      {!isTemplate && <PageEnterFields page={page} />}
      {!isTemplate && (
        <PageMusicSection
          music={page.music}
          onChange={(music) => execute(updatePage(data, page.id, { music }, 'commands.pageMusic'))}
        />
      )}
      <ColorField
        label={t('pages.backgroundColor')}
        help={t('help.pageBackgroundColor')}
        value={page.background.color}
        onCommit={(color) =>
          execute(updatePage(data, page.id, { background: { color } }, 'commands.pageBackground'))
        }
      />
      <div className="field">
        <FieldLabel text={t('pages.backgroundImage')} help={t('help.pageBackgroundImage')} />
        <AssetPicker
          value={page.background.assetId}
          kinds={['image']}
          emptyLabel={t('inspector.noImage')}
          onChange={(id) =>
            execute(
              updatePage(
                data,
                page.id,
                { background: { assetId: id as never } },
                'commands.pageBackground',
              ),
            )
          }
          testId="background-image"
        />
      </div>
      {bgAsset && dir && (
        <>
          <div className="thumb inspector-thumb">
            <img src={window.pathwerk?.media.previewUrl(dir, bgAsset.id)} alt="" />
          </div>
          <label className="field">
            <FieldLabel text={t('inspector.fit')} help={t('help.fit')} />
            <select
              value={page.background.fit}
              onChange={(e) =>
                execute(
                  updatePage(
                    data,
                    page.id,
                    { background: { fit: e.target.value as BackgroundFit } },
                    'commands.pageBackground',
                  ),
                )
              }
            >
              <option value="cover">{t('inspector.fit_cover')}</option>
              <option value="contain">{t('inspector.fit_contain')}</option>
            </select>
          </label>
        </>
      )}
      <small className="muted">{t('pages.hint')}</small>
    </div>
  )
}

/** Seitenhöhe: länger als ein Bildschirm → im Spiel wird gescrollt. */
function PageHeightField({ page }: { page: Page }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const screen = ARTBOARD[data.project.orientation].height
  const height = page.height ?? screen
  const commit = (v: number): void => {
    const next = Math.min(MAX_PAGE_HEIGHT, Math.max(screen, Math.round(v)))
    execute(
      updatePage(data, page.id, { height: next <= screen ? null : next }, 'commands.pageHeight'),
    )
  }
  return (
    <>
      <NumberField
        label={t('pages.height')}
        help={t('help.pageHeight', { screen })}
        value={height}
        min={screen}
        max={MAX_PAGE_HEIGHT}
        step={100}
        suffix="px"
        onCommit={commit}
        testId="page-height"
      />
      <div className="button-row">
        <button
          type="button"
          className="btn small"
          onClick={() => commit(height + screen)}
          disabled={height + screen > MAX_PAGE_HEIGHT}
          data-testid="page-height-add"
        >
          {t('pages.addScreen')}
        </button>
        <button
          type="button"
          className="btn small"
          onClick={() => commit(screen)}
          disabled={height <= screen}
        >
          {t('pages.oneScreen')}
        </button>
      </div>
      <small className="muted small-text">
        {t('pages.heightInScreens', { count: Math.round((height / screen) * 10) / 10 })}
      </small>
    </>
  )
}
