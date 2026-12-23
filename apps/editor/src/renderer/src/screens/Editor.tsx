import {
  ORIENTATIONS,
  SUPPORTED_LANGUAGES,
  isLanguage,
  isTemplateId,
  pagesUsingTemplate,
  renameProject,
  setLanguages,
  setMainLanguage,
  setOrientation,
  type Language,
} from '@pathwerk/core'
import { useEffect } from 'react'
import { BottomSplitter, useBottomHeight } from '../components/BottomSplitter'
import { useTranslation } from 'react-i18next'
import { StylesSection } from './StylesSection'
import { ClickSoundSection } from '../components/SoundFields'
import { VersionLabel } from '../components/VersionLabel'
import { MediaRadiusSection, TransitionSection } from '../components/MotionFields'
import { FieldLabel } from '../components/Help'
import { LANGUAGE_NAMES } from '../i18n'
import { formatTime } from '../lib/format'
import { Canvas } from '../canvas/Canvas'
import { FlowEditor } from '../flow/FlowEditor'
import { TestControls } from './TestControls'
import { useEditorUi, type BottomTab } from '../store/editor-ui'
import { useProject } from '../store/project'
import { ColorLibraries } from './ColorLibraries'
import { LayerList, PageList } from './PagesPanel'
import { PreviewDialog } from './PreviewDialog'
import { ElementProperties, PageProperties } from './properties/ElementProperties'
import './properties/inspectors'
import '../components/InventoryFields'
import { NodeProperties } from '../flow/NodeProperties'
import { AssetProperties } from './media/AssetProperties'
import { MediaPanel } from './media/MediaPanel'
import { VariablesPanel } from './VariablesPanel'
import { CalendarSettingsSection, EventsPanel } from './CalendarPanels'
import { RulesPanel } from './RulesPanel'
import { ObjectsPanel } from './ObjectsPanel'
import { CharactersPanel } from './CharactersPanel'
import { AchievementsPanel } from './AchievementsPanel'

const BOTTOM_TABS: { id: BottomTab; stage: string }[] = [
  { id: 'media', stage: '1' },
  { id: 'variables', stage: '4' },
  { id: 'objects', stage: '5' },
  { id: 'characters', stage: '6' },
  { id: 'achievements', stage: '6' },
  { id: 'calendar', stage: '4' },
  { id: 'rules', stage: '4' },
]

/** Werkzeugleiste in der Kopfzeile. */
export function EditorToolbar({
  onShowBackups,
  onCloseProject,
}: {
  onShowBackups: () => void
  onCloseProject: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const { canUndo, canRedo, undoLabelKey, redoLabelKey, undo, redo, save, dirty, saveStatus } =
    useProject()
  const later = (stage: string): string => t('common.comingInStage', { stage })

  return (
    <div className="toolbar" role="toolbar">
      <button
        type="button"
        className="tool"
        disabled={!canUndo}
        onClick={undo}
        title={undoLabelKey ? t('toolbar.undoWhat', { what: t(undoLabelKey) }) : t('toolbar.undo')}
        data-testid="undo"
      >
        <span aria-hidden="true">↶</span> {t('toolbar.undo')}
      </button>
      <button
        type="button"
        className="tool"
        disabled={!canRedo}
        onClick={redo}
        title={redoLabelKey ? t('toolbar.redoWhat', { what: t(redoLabelKey) }) : t('toolbar.redo')}
        data-testid="redo"
      >
        <span aria-hidden="true">↷</span> {t('toolbar.redo')}
      </button>
      <button
        type="button"
        className={dirty ? 'tool attention' : 'tool'}
        onClick={() => void save()}
        disabled={saveStatus === 'saving'}
        title={`${t('toolbar.save')} (Ctrl+S)`}
        data-testid="save"
      >
        {t('toolbar.save')}
      </button>
      <span className="tool-separator" />
      <TestControls />
      <button type="button" className="tool" disabled title={later('7')}>
        {t('toolbar.export')}
      </button>
      <span className="tool-separator" />
      <button type="button" className="tool" onClick={onShowBackups} data-testid="show-backups">
        {t('toolbar.backups')}
      </button>
      <button type="button" className="tool" onClick={onCloseProject} data-testid="close-project">
        {t('toolbar.closeProject')}
      </button>
    </div>
  )
}

function ProjectProperties(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { project, dir, executeOnProject: execute } = useProject()
  if (!project) return null

  function commitName(value: string): void {
    if (project && value.trim() !== '' && value.trim() !== project.name) {
      execute(renameProject(project, value))
    }
  }

  function toggleLanguage(lang: Language): void {
    if (!project) return
    const next = project.languages.includes(lang)
      ? project.languages.filter((l) => l !== lang)
      : [...project.languages, lang]
    execute(setLanguages(project, next))
  }

  return (
    <div className="form compact">
      <label className="field">
        <FieldLabel text={t('editor.projectName')} help={t('help.projectName')} />
        {/* key: nach Rückgängig zeigt das Feld wieder den aktuellen Namen */}
        <input
          key={project.name}
          type="text"
          defaultValue={project.name}
          maxLength={80}
          data-testid="property-name"
          onBlur={(e) => {
            if (e.target.value.trim() === '') e.target.value = project.name
            else commitName(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = project.name
              e.currentTarget.blur()
            }
          }}
        />
      </label>

      <label className="field">
        <FieldLabel text={t('newProject.mainLanguage')} help={t('help.mainLanguage')} />
        <select
          value={project.mainLanguage}
          onChange={(e) => {
            if (isLanguage(e.target.value)) execute(setMainLanguage(project, e.target.value))
          }}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {LANGUAGE_NAMES[lang]}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="field">
        <legend>
          <FieldLabel text={t('newProject.languages')} help={t('help.languages')} />
        </legend>
        {SUPPORTED_LANGUAGES.filter((l) => l !== project.mainLanguage).map((lang) => (
          <label key={lang} className="check">
            <input
              type="checkbox"
              checked={project.languages.includes(lang)}
              onChange={() => toggleLanguage(lang)}
            />
            {LANGUAGE_NAMES[lang]}
          </label>
        ))}
      </fieldset>

      <fieldset className="field">
        <legend>
          <FieldLabel text={t('newProject.orientation')} help={t('help.orientation')} />
        </legend>
        {ORIENTATIONS.map((o) => (
          <label key={o} className="check">
            <input
              type="radio"
              name="project-orientation"
              checked={project.orientation === o}
              onChange={() => execute(setOrientation(project, o))}
              data-testid={`orientation-${o}`}
            />
            {t(`newProject.${o}`)}
          </label>
        ))}
      </fieldset>

      <div className="field">
        <FieldLabel text={t('editor.folder')} help={t('help.projectFolder')} />
        <code className="path small">{dir}</code>
        <button
          type="button"
          className="btn"
          onClick={() => dir && void window.pathwerk?.projects.showInFolder(dir)}
        >
          {t('editor.showInFolder')}
        </button>
      </div>
      <hr className="divider" />
      <ColorLibraries />
      <hr className="divider" />
      <StylesSection />
      <hr className="divider" />
      <ClickSoundSection />
      <TransitionSection />
      <MediaRadiusSection />
      <hr className="divider" />
      <CalendarSettingsSection />
    </div>
  )
}

export function Editor(): React.JSX.Element | null {
  const { t } = useTranslation()
  const [bottomHeight, setBottomHeight] = useBottomHeight()
  const data = useProject((s) => s.data)
  const assetSelected = useProject((s) => s.selectedAssetId !== null)
  const {
    currentPageId,
    selectedIds,
    selectedNodeId,
    setPage,
    rightTab,
    setRightTab,
    previewOpen,
    centerMode,
    setCenterMode,
  } = useEditorUi()
  const tab = useEditorUi((s) => s.bottomTab)
  const setTab = useEditorUi((s) => s.setBottomTab)

  // Aktuelle Seite gibt es nicht (mehr)? Dann die erste nehmen.
  const pages = data?.pages
  const templates = data?.templates
  useEffect(() => {
    if (!pages) return
    const exists =
      pages.some((p) => p.id === currentPageId) ||
      (templates ?? []).some((tpl) => tpl.id === currentPageId)
    if (!currentPageId || !exists) setPage(pages[0]?.id ?? null)
  }, [pages, templates, currentPageId, setPage])

  // Vorlagen gibt es nur auf der Arbeitsfläche – im reinen Ablauf auf „Seite“ umschalten
  const editingTemplate = isTemplateId(currentPageId)
  useEffect(() => {
    if (editingTemplate && centerMode === 'flow') setCenterMode('page')
  }, [editingTemplate, centerMode, setCenterMode])
  const template = editingTemplate ? templates?.find((tpl) => tpl.id === currentPageId) : undefined

  if (!data) return null
  const activeTab = BOTTOM_TABS.find((b) => b.id === tab) ?? BOTTOM_TABS[0]!

  let properties: React.JSX.Element
  if (assetSelected) properties = <AssetProperties />
  else if (selectedNodeId && data.nodes.some((n) => n.id === selectedNodeId))
    properties = <NodeProperties id={selectedNodeId} />
  else if (selectedIds.length > 0) properties = <ElementProperties />
  else properties = <PageProperties />

  return (
    <main
      className="editor"
      data-testid="editor"
      style={{ gridTemplateRows: `minmax(0, 1fr) ${bottomHeight}px` }}
    >
      <aside className="panel pages">
        <PageList />
        <LayerList />
      </aside>

      <section className={`center-area mode-${centerMode}`}>
        <div className="center-switch" role="tablist" aria-label={t('flow.view')}>
          {(['page', 'flow', 'split'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={centerMode === m}
              onClick={() => setCenterMode(m)}
              data-testid={`center-${m}`}
              title={t(`help.center_${m}`)}
            >
              {t(`flow.mode_${m}`)}
            </button>
          ))}
        </div>
        {template && data && (
          <div className="template-banner" data-testid="template-banner">
            {t('templates.banner', {
              name: template.name,
              count: pagesUsingTemplate(data, template.id).length,
            })}
          </div>
        )}
        <div className="center-content">
          {centerMode !== 'flow' && <Canvas />}
          {centerMode !== 'page' && <FlowEditor />}
        </div>
      </section>

      <aside className="panel properties">
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'properties'}
            onClick={() => setRightTab('properties')}
          >
            {t('editor.properties')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === 'project'}
            onClick={() => setRightTab('project')}
            data-testid="project-tab"
          >
            {t('editor.projectSettings')}
          </button>
        </div>
        {rightTab === 'project' ? <ProjectProperties /> : properties}
      </aside>

      <section className="panel bottom">
        <BottomSplitter height={bottomHeight} onChange={setBottomHeight} />
        <div className="tabs" role="tablist">
          {BOTTOM_TABS.map((b) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={tab === b.id}
              onClick={() => setTab(b.id)}
              data-testid={`bottom-tab-${b.id}`}
            >
              {t(`editor.${b.id}`)}
            </button>
          ))}
        </div>
        {tab === 'media' ? (
          <MediaPanel />
        ) : tab === 'variables' ? (
          <VariablesPanel />
        ) : tab === 'calendar' ? (
          <EventsPanel />
        ) : tab === 'rules' ? (
          <RulesPanel />
        ) : tab === 'objects' ? (
          <ObjectsPanel />
        ) : tab === 'characters' ? (
          <CharactersPanel />
        ) : tab === 'achievements' ? (
          <AchievementsPanel />
        ) : (
          <p className="muted">{t('common.comingInStage', { stage: activeTab.stage })}</p>
        )}
      </section>
      {previewOpen && <PreviewDialog />}
    </main>
  )
}

export function EditorStatus(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { dirty, saveStatus, saveError, lastSavedAt, missingMedia } = useProject()

  let text: string
  if (saveStatus === 'saving') text = t('status.saving')
  else if (saveStatus === 'error')
    text = t('status.error', { reason: t(`errors.${saveError ?? 'unknown'}`) })
  else if (dirty) text = t('status.unsaved')
  else if (lastSavedAt) text = t('status.saved', { time: formatTime(lastSavedAt, i18n.language) })
  else text = t('status.upToDate')

  return (
    <>
      <span
        data-testid="save-status"
        className={saveStatus === 'error' ? 'status-error' : dirty ? 'status-dirty' : ''}
      >
        {text}
      </span>
      {missingMedia.length > 0 && (
        <span className="status-error">
          {t('status.missingMedia', { count: missingMedia.length })}
        </span>
      )}
      <span>{t('status.autosave')}</span>
      <VersionLabel className="status-version" />
    </>
  )
}
