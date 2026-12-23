import {
  ARTBOARD,
  addPage,
  moveFlowNodes,
  addTemplate,
  applyTemplateToPage,
  createId,
  createPage,
  assignToTab,
  tabOfItem,
  createTemplate,
  defaultTemplate,
  findBoard,
  moveTemplate,
  pagesUsingTemplate,
  removeTemplate,
  updateTemplate,
  type Template,
  deletePage,
  movePage,
  setElementOrder,
  uniqueName,
  updateElements,
  updatePage,
  type Id,
  type Page,
} from '@pathwerk/core'
import { PageView, type RenderContext } from '@pathwerk/player'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { flowViewCenter } from '../flow/FlowEditor'

const PAGE_DRAG = 'application/x-pathwerk-page'
const LAYER_DRAG = 'application/x-pathwerk-layer'
const THUMB_WIDTH = 72

/** Name, der per Doppelklick direkt bearbeitet werden kann. */
function InlineName({
  value,
  editing,
  onEditing,
  onCommit,
  testId,
}: {
  value: string
  editing: boolean
  onEditing: (v: boolean) => void
  onCommit: (v: string) => void
  testId?: string
}): React.JSX.Element {
  if (!editing) {
    return (
      <span className="item-name" onDoubleClick={() => onEditing(true)} data-testid={testId}>
        {value}
      </span>
    )
  }
  return (
    <input
      type="text"
      className="inline-input"
      autoFocus
      defaultValue={value}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        onEditing(false)
        if (e.target.value.trim() && e.target.value !== value) onCommit(e.target.value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          e.currentTarget.value = value
          e.currentTarget.blur()
        }
      }}
    />
  )
}

function PageThumb({ page, context }: { page: Page; context: RenderContext }): React.JSX.Element {
  const board = ARTBOARD[context.orientation]
  const scale = THUMB_WIDTH / board.width
  return (
    <div className="page-thumb" style={{ width: THUMB_WIDTH, height: board.height * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
        <PageView page={page} context={context} />
      </div>
    </div>
  )
}

/** Seite samt Elementen verdoppeln – alles bekommt neue IDs. */
function clonePage(page: Page, name: string): Page {
  const copy = structuredClone(page)
  return {
    ...copy,
    id: createId('page'),
    name,
    elements: copy.elements.map((e) => ({ ...e, id: createId('element') })),
    alternateLayout: null,
  }
}

export function PageList(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { dir, data, execute } = useProject()
  const ui = useEditorUi()
  const [renaming, setRenaming] = useState<Id | null>(null)
  const [menuFor, setMenuFor] = useState<Id | null>(null)
  const [folderInput, setFolderInput] = useState<Id | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuFor) return
    const close = (e: PointerEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuFor(null)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menuFor])

  const context: RenderContext | null = useMemo(() => {
    if (!data || !dir) return null
    const ids = new Set<string>(data.media.assets.map((a) => a.id))
    return {
      language: data.project.mainLanguage,
      fallbackLanguage: data.project.mainLanguage,
      orientation: data.project.orientation,
      // Vorschaubildchen: still – Videos spielen hier nie (sonst läuft unsichtbarer Ton)
      mode: 'thumbnail',
      resolveAsset: (id) =>
        ids.has(id) ? (window.pathwerk?.media.previewUrl(dir, id) ?? null) : null,
      isVideo: (id) => data.media.assets.some((a) => a.id === id && a.kind === 'video'),
    }
  }, [data, dir])

  if (!data || !context) return null
  const pages = data.pages
  const folders = [...new Set(pages.map((p) => p.folder).filter((f) => f !== ''))]

  function add(): void {
    if (!data) return
    const current = pages.findIndex((p) => p.id === ui.currentPageId)
    const folder = current >= 0 ? (pages[current]?.folder ?? '') : ''
    // Neue Seiten bekommen die Standard-Vorlage (falls es eine gibt)
    const page = applyTemplateToPage(
      createPage(
        uniqueName(
          t('pages.newName'),
          pages.map((p) => p.name),
        ),
        folder,
      ),
      defaultTemplate(data),
    )
    execute(addPage(data, page, current >= 0 ? current + 1 : pages.length))
    // Davids Wunsch: ist der Ablauf zu sehen, kommt die neue Seite in seine Mitte (gleicher Schritt)
    const center = ui.centerMode !== 'page' ? flowViewCenter() : null
    if (center) {
      const latest = useProject.getState()
      latest.amend(
        moveFlowNodes(latest.data!, [
          {
            id: page.id,
            position: { x: Math.round(center.x - 110), y: Math.round(center.y - 90) },
          },
        ]),
      )
    }
    // Neue Seite landet im Kapitel, das im Ablauf gerade offen ist
    putIntoChapter(page.id, ui.flowTab)
    ui.setPage(page.id)
  }

  function putIntoChapter(pageId: Id, tabId: string | null): void {
    const now = useProject.getState().data
    if (!now || !tabId || tabId === now.flow.tabs[0]?.id) return
    const cmd = assignToTab(now, [pageId], tabId)
    if (cmd) execute(cmd)
  }

  function duplicate(page: Page): void {
    if (!data) return
    const copy = clonePage(
      page,
      uniqueName(
        t('pages.copyName', { name: page.name }),
        pages.map((p) => p.name),
      ),
    )
    execute({ ...addPage(data, copy, pages.indexOf(page) + 1), labelKey: 'commands.duplicatePage' })
    putIntoChapter(copy.id, tabOfItem(data.flow, page.id))
    ui.setPage(copy.id)
  }

  /** Seite als neue Vorlage speichern: Aussehen ja, Ziele nein (die legt jede Seite selbst fest). */
  function saveAsTemplate(page: Page): void {
    if (!data) return
    const template: Template = {
      ...createTemplate(
        uniqueName(
          page.name,
          data.templates.map((tpl) => tpl.name),
        ),
      ),
      background: structuredClone(page.background),
      elements: structuredClone(page.elements).map((e) => ({
        ...e,
        id: createId('element'),
        locked: false,
        fromTemplate: null,
        props: 'target' in e.props ? { ...e.props, target: null } : e.props,
      })),
    }
    execute(addTemplate(data, template))
    ui.setPage(template.id)
  }

  function remove(page: Page): void {
    if (!data) return
    const index = pages.indexOf(page)
    execute(deletePage(data, page.id))
    const next = pages[index + 1] ?? pages[index - 1]
    ui.setPage(next && next.id !== page.id ? next.id : null)
  }

  function dropOn(e: React.DragEvent, target: Page | null, folder: string): void {
    const id = e.dataTransfer.getData(PAGE_DRAG) as Id
    if (!id || !data) return
    e.preventDefault()
    let index: number
    if (target) index = pages.indexOf(target)
    else {
      // Auf einen Ordner gezogen: ans Ende dieses Ordners
      const last = pages
        .map((p, i) => (p.folder === folder ? i : -1))
        .filter((i) => i >= 0)
        .pop()
      index = last ?? pages.length - 1
    }
    execute(movePage(data, id, index, folder))
  }

  function renderPage(page: Page): React.JSX.Element {
    return (
      <li
        key={page.id}
        className={page.id === ui.currentPageId ? 'page-item selected' : 'page-item'}
        draggable={renaming !== page.id}
        onDragStart={(e) => e.dataTransfer.setData(PAGE_DRAG, page.id)}
        onDragOver={(e) => e.dataTransfer.types.includes(PAGE_DRAG) && e.preventDefault()}
        onDrop={(e) => dropOn(e, page, page.folder)}
        onClick={() => ui.setPage(page.id)}
        data-testid="page-item"
      >
        <PageThumb page={page} context={context!} />
        <InlineName
          value={page.name}
          editing={renaming === page.id}
          onEditing={(v) => setRenaming(v ? page.id : null)}
          onCommit={(name) => execute(updatePage(data!, page.id, { name }, 'commands.renamePage'))}
        />
        <button
          type="button"
          className="icon-button small"
          aria-label={t('pages.menu')}
          onClick={(e) => {
            e.stopPropagation()
            setMenuFor(menuFor === page.id ? null : page.id)
          }}
          data-testid="page-menu"
        >
          ⋯
        </button>
        {menuFor === page.id && (
          <div className="context-menu" ref={menuRef} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => {
                setMenuFor(null)
                setRenaming(page.id)
              }}
            >
              {t('pages.rename')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuFor(null)
                duplicate(page)
              }}
              data-testid="duplicate-page"
            >
              {t('pages.duplicate')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuFor(null)
                setFolderInput(page.id)
              }}
            >
              {t('pages.toFolder')}
            </button>
            {page.folder && (
              <button
                type="button"
                onClick={() => {
                  setMenuFor(null)
                  execute(updatePage(data!, page.id, { folder: '' }, 'commands.movePage'))
                }}
              >
                {t('pages.outOfFolder')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuFor(null)
                saveAsTemplate(page)
              }}
              data-testid="save-as-template"
            >
              {t('templates.saveFromPage')}
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                setMenuFor(null)
                remove(page)
              }}
              data-testid="delete-page"
            >
              {t('pages.delete')}
            </button>
          </div>
        )}
        {folderInput === page.id && (
          <div className="folder-input" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              autoFocus
              list="page-folders"
              placeholder={t('pages.folderPlaceholder')}
              defaultValue={page.folder}
              onBlur={(e) => {
                setFolderInput(null)
                execute(updatePage(data!, page.id, { folder: e.target.value }, 'commands.movePage'))
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') setFolderInput(null)
              }}
            />
            <datalist id="page-folders">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
        )}
      </li>
    )
  }

  // Ordner erscheinen an der Stelle ihrer ersten Seite
  const blocks: React.JSX.Element[] = []
  const shown = new Set<string>()
  for (const page of pages) {
    if (page.folder === '') {
      blocks.push(renderPage(page))
    } else if (!shown.has(page.folder)) {
      shown.add(page.folder)
      const folder = page.folder
      const collapsed = ui.collapsedFolders.includes(folder)
      const inFolder = pages.filter((p) => p.folder === folder)
      blocks.push(
        <li key={`folder:${folder}`} className="folder">
          <button
            type="button"
            className="folder-header"
            onClick={() => ui.toggleFolder(folder)}
            onDragOver={(e) => e.dataTransfer.types.includes(PAGE_DRAG) && e.preventDefault()}
            onDrop={(e) => dropOn(e, null, folder)}
          >
            <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span> {folder}
            <small>{inFolder.length}</small>
          </button>
          {!collapsed && <ul>{inFolder.map(renderPage)}</ul>}
        </li>,
      )
    }
  }

  return (
    <div className="pages-list">
      <div className="panel-head">
        <h3>{t('editor.pages')}</h3>
        <button type="button" className="btn small" onClick={add} data-testid="add-page">
          + {t('pages.add')}
        </button>
      </div>
      {pages.length === 0 ? <p className="muted">{t('pages.empty')}</p> : <ul>{blocks}</ul>}
      <TemplateList context={context} />
    </div>
  )
}

/** Etappe 4½: Layout-Vorlagen unter der Seitenliste. Klick öffnet die Vorlage auf der Arbeitsfläche. */
function TemplateList({ context }: { context: RenderContext }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const ui = useEditorUi()
  const [renaming, setRenaming] = useState<Id | null>(null)
  const [menuFor, setMenuFor] = useState<Id | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuFor) return
    const close = (e: PointerEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuFor(null)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menuFor])

  if (!data) return null
  const templates = data.templates

  function add(): void {
    if (!data) return
    const template = createTemplate(
      uniqueName(
        t('templates.newName'),
        templates.map((tpl) => tpl.name),
      ),
    )
    execute(addTemplate(data, template))
    ui.setPage(template.id)
  }

  function remove(template: Template): void {
    if (!data) return
    execute(removeTemplate(data, template.id))
    if (ui.currentPageId === template.id) ui.setPage(data.pages[0]?.id ?? null)
  }

  return (
    <div className="template-list" data-testid="template-list">
      <div className="panel-head">
        <h3>{t('templates.title')}</h3>
        <button type="button" className="btn small" onClick={add} data-testid="add-template">
          + {t('templates.add')}
        </button>
      </div>
      {templates.length === 0 && <p className="muted">{t('templates.empty')}</p>}
      <ul>
        {templates.map((template, index) => (
          <li
            key={template.id}
            className={template.id === ui.currentPageId ? 'page-item selected' : 'page-item'}
            onClick={() => ui.setPage(template.id)}
            data-testid="template-item"
          >
            <PageThumb page={template} context={context} />
            <InlineName
              value={template.name}
              editing={renaming === template.id}
              onEditing={(v) => setRenaming(v ? template.id : null)}
              onCommit={(name) => execute(updateTemplate(data, template.id, { name }))}
            />
            {template.isDefault && (
              <span className="template-default" title={t('templates.isDefault')}>
                ★
              </span>
            )}
            <small
              className="muted"
              title={t('templates.usedOn', { count: pagesUsingTemplate(data, template.id).length })}
            >
              {pagesUsingTemplate(data, template.id).length}
            </small>
            <button
              type="button"
              className="icon-button small"
              aria-label={t('pages.menu')}
              onClick={(e) => {
                e.stopPropagation()
                setMenuFor(menuFor === template.id ? null : template.id)
              }}
              data-testid="template-menu"
            >
              ⋯
            </button>
            {menuFor === template.id && (
              <div className="context-menu" ref={menuRef} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setMenuFor(null)
                    setRenaming(template.id)
                  }}
                >
                  {t('pages.rename')}
                </button>
                {!template.isDefault && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuFor(null)
                      execute(updateTemplate(data, template.id, { isDefault: true }))
                    }}
                  >
                    {t('templates.makeDefault')}
                  </button>
                )}
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuFor(null)
                      execute(moveTemplate(data, template.id, index - 1))
                    }}
                  >
                    {t('templates.moveUp')}
                  </button>
                )}
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setMenuFor(null)
                    remove(template)
                  }}
                  data-testid="delete-template"
                >
                  {t('templates.delete')}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LayerList(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const ui = useEditorUi()
  const [renaming, setRenaming] = useState<Id | null>(null)
  const page = data ? findBoard(data, ui.currentPageId) : undefined
  if (!data || !page) return null
  const layers = [...page.elements].reverse() // oben in der Liste = ganz vorne

  function toggle(id: Id, change: { hidden?: boolean; locked?: boolean }, labelKey: string): void {
    execute(updateElements(data!, page!.id, [{ id, change }], labelKey))
  }

  function drop(e: React.DragEvent, targetId: Id): void {
    const id = e.dataTransfer.getData(LAYER_DRAG) as Id
    if (!id || id === targetId) return
    e.preventDefault()
    // Liste ist von vorne nach hinten sortiert; gespeichert wird hinten → vorne
    const front = layers.map((l) => l.id).filter((x) => x !== id)
    front.splice(front.indexOf(targetId), 0, id)
    execute(setElementOrder(data!, page!.id, [...front].reverse()))
  }

  return (
    <div className="layers">
      <div className="panel-head">
        <h3>{t('layers.title')}</h3>
      </div>
      {layers.length === 0 && <p className="muted">{t('layers.empty')}</p>}
      <ul>
        {layers.map((el) => (
          <li
            key={el.id}
            className={ui.selectedIds.includes(el.id) ? 'layer selected' : 'layer'}
            draggable={renaming !== el.id}
            onDragStart={(e) => e.dataTransfer.setData(LAYER_DRAG, el.id)}
            onDragOver={(e) => e.dataTransfer.types.includes(LAYER_DRAG) && e.preventDefault()}
            onDrop={(e) => drop(e, el.id)}
            onClick={(e) => {
              useProject.getState().selectAsset(null)
              const additive = e.shiftKey || e.ctrlKey || e.metaKey
              ui.select(
                additive
                  ? ui.selectedIds.includes(el.id)
                    ? ui.selectedIds.filter((x) => x !== el.id)
                    : [...ui.selectedIds, el.id]
                  : [el.id],
              )
            }}
            data-testid="layer"
          >
            <span className="layer-type" aria-hidden="true">
              {{ text: 'T', image: '▣', button: '◉', video: '▶' }[el.type] ?? '◆'}
            </span>
            {el.groupId && (
              <span
                className="group-dot"
                title={t('layers.grouped')}
                style={{ background: `hsl(${parseInt(el.groupId.slice(4, 8), 36) % 360} 60% 55%)` }}
              />
            )}
            {el.fromTemplate && (
              <span
                className={el.fromTemplate.detached ? 'layer-template detached' : 'layer-template'}
                title={t(
                  el.fromTemplate.detached ? 'templates.layerDetached' : 'templates.layerLinked',
                )}
                data-testid="layer-template"
              >
                {el.fromTemplate.detached ? '✎' : '🔗'}
              </span>
            )}
            {el.animation?.trigger === 'click' && (
              <span
                className="layer-click-step"
                title={t('motion.layerClickStep', { n: el.animation.step })}
                data-testid="layer-click-step"
              >
                👆{el.animation.step}
              </span>
            )}
            <InlineName
              value={el.name}
              editing={renaming === el.id}
              onEditing={(v) => setRenaming(v ? el.id : null)}
              onCommit={(name) =>
                execute(
                  updateElements(
                    data,
                    page.id,
                    [{ id: el.id, change: { name } }],
                    'commands.renameElement',
                  ),
                )
              }
            />
            <button
              type="button"
              className={el.hidden ? 'icon-button small off' : 'icon-button small'}
              title={el.hidden ? t('layers.show') : t('layers.hide')}
              onClick={(e) => {
                e.stopPropagation()
                toggle(
                  el.id,
                  { hidden: !el.hidden },
                  el.hidden ? 'commands.showElement' : 'commands.hideElement',
                )
              }}
              data-testid="toggle-hidden"
            >
              {el.hidden ? '◌' : '●'}
            </button>
            <button
              type="button"
              className={el.locked ? 'icon-button small on' : 'icon-button small'}
              title={el.locked ? t('layers.unlock') : t('layers.lock')}
              onClick={(e) => {
                e.stopPropagation()
                toggle(
                  el.id,
                  { locked: !el.locked },
                  el.locked ? 'commands.unlockElement' : 'commands.lockElement',
                )
              }}
              data-testid="toggle-locked"
            >
              {el.locked ? '🔒' : '🔓'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
