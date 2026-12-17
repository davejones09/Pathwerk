import {
  FRAME_COLORS,
  addFlowTab,
  assignToTab,
  setChapterJump,
  setCrossChapter,
  createFlowTab,
  moveFlowTab,
  nodeTitle as coreNodeTitle,
  removeFlowFrame,
  removeFlowTab,
  renameFlowTab,
  tabOfItem,
  updateFlowFrame,
  type FlowFrame,
} from '@pathwerk/core'
import { Handle, NodeResizer, Position, type Node, type NodeProps } from '@xyflow/react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { FieldLabel, Help } from '../components/Help'

/**
 * Davids Wunsch: Kapitel als Tabs im Ablauf, Platzhalter für Verbindungen in andere Kapitel,
 * farbige Rahmen und Suche (Strg+F).
 */

/** Kapitel, das gerade angezeigt wird (unbekannt/gelöscht = erstes) */
export function useActiveTab(): string {
  const tabs = useProject((s) => s.data?.flow.tabs)
  const flowTab = useEditorUi((s) => s.flowTab)
  if (!tabs || tabs.length === 0) return 'tab_1'
  return flowTab && tabs.some((t) => t.id === flowTab) ? flowTab : tabs[0]!.id
}

/** Leiste mit den Kapiteln über dem Ablauf */
export function ChapterTabs(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const setFlowTab = useEditorUi((s) => s.setFlowTab)
  const active = useActiveTab()
  const [renaming, setRenaming] = useState<string | null>(null)
  if (!data) return null
  const tabs = data.flow.tabs
  const count = (tabId: string): number =>
    [...data.pages, ...data.nodes].filter((x) => tabOfItem(data.flow, x.id) === tabId).length
  return (
    <div className="chapter-tabs" role="tablist" data-testid="chapter-tabs">
      {tabs.map((tab, i) => (
        <div
          key={tab.id}
          className={tab.id === active ? 'chapter-tab active' : 'chapter-tab'}
          role="tab"
          aria-selected={tab.id === active}
          onClick={() => setFlowTab(tab.id)}
          onDoubleClick={() => setRenaming(tab.id)}
          title={t('chapters.tabHint')}
          data-testid="chapter-tab"
        >
          {renaming === tab.id ? (
            <input
              autoFocus
              defaultValue={tab.name}
              className="chapter-rename"
              data-testid="chapter-rename"
              onBlur={(e) => {
                const cmd = renameFlowTab(useProject.getState().data!, tab.id, e.target.value)
                if (cmd) execute(cmd)
                setRenaming(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                if (e.key === 'Escape') setRenaming(null)
                e.stopPropagation()
              }}
            />
          ) : (
            <>
              <span>{tab.name}</span>
              <small className="muted">{count(tab.id)}</small>
            </>
          )}
          {tab.id === active && renaming !== tab.id && tabs.length > 1 && (
            <span className="chapter-tab-actions">
              {i > 0 && (
                <button
                  type="button"
                  className="icon-button small"
                  title={t('chapters.moveLeft')}
                  onClick={(e) => {
                    e.stopPropagation()
                    const cmd = moveFlowTab(data, tab.id, -1)
                    if (cmd) execute(cmd)
                  }}
                >
                  ◀
                </button>
              )}
              {i < tabs.length - 1 && (
                <button
                  type="button"
                  className="icon-button small"
                  title={t('chapters.moveRight')}
                  onClick={(e) => {
                    e.stopPropagation()
                    const cmd = moveFlowTab(data, tab.id, 1)
                    if (cmd) execute(cmd)
                  }}
                >
                  ▶
                </button>
              )}
              <button
                type="button"
                className="icon-button small"
                title={t('chapters.remove')}
                data-testid="chapter-remove"
                onClick={(e) => {
                  e.stopPropagation()
                  if (!window.confirm(t('chapters.removeConfirm', { name: tab.name }))) return
                  const cmd = removeFlowTab(data, tab.id)
                  if (cmd) {
                    execute(cmd)
                    setFlowTab(null)
                  }
                }}
              >
                ✕
              </button>
            </span>
          )}
        </div>
      ))}
      <button
        type="button"
        className="chapter-tab add"
        title={t('chapters.addHint')}
        data-testid="chapter-add"
        onClick={() => {
          const tab = createFlowTab(t('chapters.defaultName', { n: tabs.length + 1 }))
          execute(addFlowTab(data, tab))
          setFlowTab(tab.id)
        }}
      >
        + {t('chapters.add')}
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Platzhalter „→ Studio (Kapitel 2)“ für Verbindungen in andere Kapitel
// ---------------------------------------------------------------------------

export type XrefNodeType = Node<
  { label: string; chapter: string; targetId: string; tabId: string },
  'xref'
>

export const XrefNode = memo(function XrefNode({ data }: NodeProps<XrefNodeType>) {
  return (
    <div className="flow-xref" data-testid="flow-xref" title={data.chapter}>
      <Handle type="target" position={Position.Left} id="in" className="flow-handle in" />
      <span className="flow-xref-arrow" aria-hidden="true">
        ↪
      </span>
      <span>
        <strong>{data.label}</strong>
        <small className="muted">{data.chapter}</small>
      </span>
    </div>
  )
})

// ---------------------------------------------------------------------------
// Rahmen
// ---------------------------------------------------------------------------

export type FrameNodeType = Node<{ frame: FlowFrame }, 'frame'>

export const FrameNode = memo(function FrameNode({ data, selected }: NodeProps<FrameNodeType>) {
  const { t } = useTranslation()
  const execute = useProject((s) => s.execute)
  const [editing, setEditing] = useState(false)
  const f = data.frame
  const update = (change: Partial<FlowFrame>): void => {
    const current = useProject.getState().data
    if (!current) return
    const cmd = updateFlowFrame(current, f.id, change)
    if (cmd) execute(cmd)
  }
  return (
    <div
      className={selected ? 'flow-frame selected' : 'flow-frame'}
      style={{ borderColor: f.color, background: `${f.color}14` }}
      data-testid="flow-frame"
    >
      <NodeResizer
        isVisible={selected}
        minWidth={120}
        minHeight={80}
        color={f.color}
        onResizeEnd={(_e, p) => update({ x: p.x, y: p.y, width: p.width, height: p.height })}
      />
      <div className="flow-frame-head" style={{ background: f.color }}>
        {editing ? (
          <input
            autoFocus
            className="nodrag"
            defaultValue={f.title}
            data-testid="frame-title-input"
            onBlur={(e) => {
              update({ title: e.target.value })
              setEditing(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              e.stopPropagation()
            }}
          />
        ) : (
          <span
            onDoubleClick={() => setEditing(true)}
            title={t('chapters.frameRename')}
            data-testid="frame-title"
          >
            {f.title || t('chapters.frameUntitled')}
          </span>
        )}
        {selected && (
          <span className="flow-frame-actions nodrag">
            <button
              type="button"
              className="icon-button small"
              title={t('chapters.frameColor')}
              onClick={() => {
                const i = FRAME_COLORS.indexOf(f.color)
                update({ color: FRAME_COLORS[(i + 1) % FRAME_COLORS.length]! })
              }}
            >
              🎨
            </button>
            <button
              type="button"
              className="icon-button small"
              title={t('chapters.frameRemove')}
              data-testid="frame-remove"
              onClick={() => {
                const current = useProject.getState().data
                const cmd = current && removeFlowFrame(current, f.id)
                if (cmd) execute(cmd)
              }}
            >
              ✕
            </button>
          </span>
        )}
      </div>
    </div>
  )
})

// ---------------------------------------------------------------------------
// Suche (Strg+F)
// ---------------------------------------------------------------------------

export interface SearchHit {
  id: string
  kind: 'page' | 'node'
  name: string
  tabId: string
  chapter: string
}

/** Seiten und Kästen in allen Kapiteln nach Namen durchsuchen */
export function FlowSearch({ onPick }: { onPick: (hit: SearchHit) => void }): React.JSX.Element {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const activeArea = useEditorUi((s) => s.activeArea)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && activeArea === 'flow') {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeArea])

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase()
    if (!data || !q) return []
    const chapter = (id: string): { tabId: string; chapter: string } => {
      const tabId = tabOfItem(data.flow, id)
      return { tabId, chapter: data.flow.tabs.find((x) => x.id === tabId)?.name ?? '' }
    }
    return [
      ...data.pages
        .filter((p) => p.name.toLowerCase().includes(q))
        .map((p) => ({ id: p.id, kind: 'page' as const, name: p.name, ...chapter(p.id) })),
      ...data.nodes
        .map((n) => ({ n, name: coreNodeTitle(n, data.nodes) || n.name }))
        .filter(({ name }) => name.toLowerCase().includes(q))
        .map(({ n, name }) => ({ id: n.id, kind: 'node' as const, name, ...chapter(n.id) })),
    ].slice(0, 30)
  }, [data, query])

  return (
    <div className="flow-search">
      <input
        ref={input}
        type="search"
        placeholder={t('chapters.search')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          // Tippen soll keine Tastenkürzel des Ablaufs auslösen (Entf …) – Strg+S usw. schon
          if (!e.ctrlKey && !e.metaKey) e.stopPropagation()
          if (e.key === 'Enter' && hits[0]) {
            onPick(hits[0])
            setOpen(false)
            input.current?.blur()
          }
          if (e.key === 'Escape') setOpen(false)
        }}
        data-testid="flow-search"
      />
      {open && query.trim() !== '' && (
        <div className="flow-search-results" data-testid="flow-search-results">
          {hits.length === 0 && <p className="muted small">{t('chapters.searchNothing')}</p>}
          {hits.map((hit) => (
            <button
              key={hit.id}
              type="button"
              className="menu-item"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(hit)
                setOpen(false)
                input.current?.blur()
              }}
              data-testid="flow-search-hit"
            >
              <span aria-hidden="true">{hit.kind === 'page' ? '▭' : '◇'}</span> {hit.name}
              <small className="muted"> · {hit.chapter}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Felder in den Eigenschaften: Kapitel, „Kapitelübergreifend“, „Kapitelsprung“
// ---------------------------------------------------------------------------

export function ChapterFields({
  id,
  kind,
}: {
  id: string
  /** page/landing: darf angesprungen werden; jump: Kapitelsprung; node: nur Kapitel */
  kind: 'page' | 'node' | 'landing' | 'jump'
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const setFlowTab = useEditorUi((s) => s.setFlowTab)
  if (!data || data.flow.tabs.length < 2) return null
  const tab = tabOfItem(data.flow, id)
  return (
    <div className="inspector-section" data-testid="chapter-fields">
      <label className="field">
        <FieldLabel text={t('chapters.chapter')} help={t('help.chapter')} />
        <select
          value={tab}
          onChange={(e) => {
            const cmd = assignToTab(data, [id], e.target.value)
            if (cmd) {
              execute(cmd)
              setFlowTab(e.target.value)
            }
          }}
          data-testid="chapter-select"
        >
          {data.flow.tabs.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      {(kind === 'page' || kind === 'landing') && (
        <label className="check">
          <input
            type="checkbox"
            checked={data.flow.crossChapter.includes(id)}
            onChange={(e) => {
              const cmd = setCrossChapter(data, id, e.target.checked)
              if (cmd) execute(cmd)
            }}
            data-testid="cross-chapter"
          />
          {t('chapters.crossChapter')}
          <Help text={t('help.crossChapter')} />
        </label>
      )}
      {kind === 'jump' && (
        <label className="check">
          <input
            type="checkbox"
            checked={data.flow.chapterJumps.includes(id)}
            onChange={(e) => {
              const cmd = setChapterJump(data, id, e.target.checked)
              if (cmd) execute(cmd)
            }}
            data-testid="chapter-jump"
          />
          {t('chapters.chapterJump')}
          <Help text={t('help.chapterJump')} />
        </label>
      )}
    </div>
  )
}
