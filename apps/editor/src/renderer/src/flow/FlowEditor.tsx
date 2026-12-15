import '@xyflow/react/dist/style.css'
import {
  START_NODE,
  buttonTarget,
  layoutPositions,
  moveFlowNodes,
  pageButtons,
  resolveText,
  setButtonTarget,
  setStartPage,
  type Id,
  type Page,
  type PageElement,
} from '@pathwerk/core'
import { PageView, type RenderContext } from '@pathwerk/player'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { memo, useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { useSettings } from '../store/settings'

const THUMB_WIDTH = 220

type PageNodeData = {
  page: Page
  context: RenderContext
  isStart: boolean
  isCurrent: boolean
  /** IDs aller Seiten – um Ziele zu erkennen, die es nicht mehr gibt */
  pageIds: Set<string>
  language: string
  mainLanguage: string
}
type PageNodeType = Node<PageNodeData, 'page'>
type StartNodeType = Node<{ connected: boolean }, 'start'>

/** Seite als Knoten: Vorschaubild, Eingang links, je Button ein Anker rechts. */
const PageNode = memo(function PageNode({ data, selected }: NodeProps<PageNodeType>) {
  const { t } = useTranslation()
  const { page, context, isStart, isCurrent, pageIds } = data
  const buttons = pageButtons(page)
  const scale = THUMB_WIDTH / (context.orientation === 'portrait' ? 1080 : 1920)
  const height = (context.orientation === 'portrait' ? 1920 : 1080) * scale

  return (
    <div
      className={['flow-node', selected && 'selected', isCurrent && 'current']
        .filter(Boolean)
        .join(' ')}
      data-testid="flow-node"
    >
      <Handle type="target" position={Position.Left} id="in" className="flow-handle in" />
      <div className="flow-node-head">
        <span className="flow-node-title">{page.name}</span>
        {isStart && <span className="flow-badge">{t('flow.startBadge')}</span>}
      </div>
      <div className="flow-thumb" style={{ width: THUMB_WIDTH, height }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          <PageView page={page} context={context} />
        </div>
      </div>
      {buttons.length === 0 ? (
        <small className="flow-empty">{t('flow.noButtons')}</small>
      ) : (
        <ul className="flow-anchors">
          {buttons.map((b) => {
            const target = buttonTarget(b as unknown as PageElement)
            // Buttons mit Aktionen dürfen ohne Ziel auf der Seite bleiben (z. B. „Kaufen“)
            const hasActions = ((b.props as { actions?: unknown[] }).actions ?? []).length > 0
            const state = !target
              ? hasActions
                ? 'stay'
                : 'open'
              : pageIds.has(target.pageId)
                ? 'ok'
                : 'broken'
            const label =
              resolveText(b.props.label, data.language as never, data.mainLanguage as never) ||
              b.name
            return (
              <li key={b.id} className={`flow-anchor ${state}`} data-testid="flow-anchor">
                <span
                  title={
                    state === 'open'
                      ? t('flow.anchorOpen')
                      : state === 'broken'
                        ? t('flow.anchorBroken')
                        : state === 'stay'
                          ? t('flow.anchorStay')
                          : undefined
                  }
                >
                  {label}
                </span>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={b.id}
                  className={`flow-handle out ${state}`}
                />
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
})

const StartNode = memo(function StartNode({ data, selected }: NodeProps<StartNodeType>) {
  const { t } = useTranslation()
  return (
    <div className={selected ? 'flow-start selected' : 'flow-start'} data-testid="flow-start">
      <span>▶ {t('flow.start')}</span>
      <Handle
        type="source"
        position={Position.Right}
        id="out"
        className={`flow-handle out ${data.connected ? 'ok' : 'open'}`}
      />
    </div>
  )
})

const nodeTypes = { page: PageNode, start: StartNode }

function FlowInner(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { dir, data, execute } = useProject()
  const theme = useSettings((s) => s.theme)
  const { currentPageId, setPage, centerMode, setCenterMode, setActiveArea, contentLanguage } =
    useEditorUi()

  const context = useMemo<RenderContext | null>(() => {
    if (!data || !dir) return null
    const ids = new Set<string>(data.media.assets.map((a) => a.id))
    return {
      language: contentLanguage ?? data.project.mainLanguage,
      fallbackLanguage: data.project.mainLanguage,
      orientation: data.project.orientation,
      mode: 'thumbnail',
      resolveAsset: (id) =>
        ids.has(id) ? (window.pathwerk?.media.previewUrl(dir, id) ?? null) : null,
    }
  }, [data, dir, contentLanguage])

  // Knoten und Verbindungen aus den Projektdaten ableiten
  const derived = useMemo(() => {
    if (!data || !context) return { nodes: [] as Node[], edges: [] as Edge[] }
    const positions = layoutPositions(data.pages, data.flow)
    const pageIds = new Set<string>(data.pages.map((p) => p.id))
    const startId =
      data.project.startPageId && pageIds.has(data.project.startPageId)
        ? data.project.startPageId
        : null
    const nodes: Node[] = [
      {
        id: START_NODE,
        type: 'start',
        position: data.flow.start,
        data: { connected: startId !== null },
        deletable: false,
      },
      ...data.pages.map<PageNodeType>((page) => ({
        id: page.id,
        type: 'page',
        position: positions[page.id]!,
        deletable: false,
        data: {
          page,
          context,
          isStart: page.id === startId,
          isCurrent: page.id === currentPageId,
          pageIds,
          language: context.language,
          mainLanguage: data.project.mainLanguage,
        },
      })),
    ]
    const marker = { type: MarkerType.ArrowClosed, width: 18, height: 18 }
    const edges: Edge[] = []
    if (startId) {
      edges.push({
        id: 'start-edge',
        source: START_NODE,
        sourceHandle: 'out',
        target: startId,
        targetHandle: 'in',
        markerEnd: marker,
        className: 'flow-edge start',
      })
    }
    for (const page of data.pages) {
      for (const b of pageButtons(page)) {
        const target = buttonTarget(b as unknown as PageElement)
        if (target && pageIds.has(target.pageId)) {
          edges.push({
            id: `${page.id}:${b.id}`,
            source: page.id,
            sourceHandle: b.id,
            target: target.pageId,
            targetHandle: 'in',
            markerEnd: marker,
            className: 'flow-edge',
            data: { pageId: page.id, buttonId: b.id },
          })
        }
      }
    }
    return { nodes, edges }
  }, [data, context, currentPageId])

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(derived.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(derived.edges)

  // Nach Änderungen (auch Rückgängig) neu übernehmen – Auswahl bleibt erhalten
  useEffect(() => {
    setNodes((prev) => {
      const selected = new Set(prev.filter((n) => n.selected).map((n) => n.id))
      return derived.nodes.map((n) => ({ ...n, selected: selected.has(n.id) }))
    })
    setEdges((prev) => {
      const selected = new Set(prev.filter((e) => e.selected).map((e) => e.id))
      return derived.edges.map((e) => ({ ...e, selected: selected.has(e.id) }))
    })
  }, [derived, setNodes, setEdges])

  const connect = useCallback(
    (c: Connection) => {
      if (!data || !c.target || c.target === START_NODE) return
      if (c.source === START_NODE) execute(setStartPage(data, c.target as Id))
      else if (c.sourceHandle)
        execute(setButtonTarget(data, c.source as Id, c.sourceHandle as Id, c.target as Id))
    },
    [data, execute],
  )

  const removeEdges = useCallback(
    (removed: Edge[]) => {
      if (!data) return
      for (const edge of removed) {
        if (edge.source === START_NODE) execute(setStartPage(useProject.getState().data!, null))
        else if (edge.sourceHandle) {
          execute(
            setButtonTarget(
              useProject.getState().data!,
              edge.source as Id,
              edge.sourceHandle as Id,
              null,
            ),
          )
        }
      }
    },
    [data, execute],
  )

  if (!data) return null

  return (
    <div
      className="flow-area"
      onPointerDown={() => setActiveArea('flow')}
      data-testid="flow-editor"
    >
      {data.pages.length === 0 && <div className="flow-hint muted">{t('flow.empty')}</div>}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={connect}
        onReconnect={(old, next) => {
          // Pfeilspitze auf eine andere Seite ziehen = Ziel ändern
          connect({ ...next, source: old.source, sourceHandle: old.sourceHandle ?? null })
        }}
        edgesReconnectable
        onEdgesDelete={removeEdges}
        onConnectEnd={(event, state) => {
          // Linie irgendwo auf einer Seite losgelassen (nicht genau am Eingang) → trotzdem verbinden
          if (state.isValid || !state.fromNode || !state.fromHandle) return
          const point = 'changedTouches' in event ? event.changedTouches[0] : event
          if (!point) return
          const nodeEl = document
            .elementFromPoint(point.clientX, point.clientY)
            ?.closest('.react-flow__node')
          const targetId = nodeEl?.getAttribute('data-id')
          if (!targetId || targetId === state.fromNode.id) return
          connect({
            source: state.fromNode.id,
            sourceHandle: state.fromHandle.id ?? null,
            target: targetId,
            targetHandle: 'in',
          })
        }}
        onNodeDragStop={(_e, _node, moved) =>
          execute(
            moveFlowNodes(
              useProject.getState().data!,
              moved.map((n) => ({ id: n.id, position: n.position })),
            ),
          )
        }
        onNodeClick={(_e, node) => node.type === 'page' && setPage(node.id as Id)}
        onNodeDoubleClick={(_e, node) => {
          if (node.type !== 'page') return
          setPage(node.id as Id)
          if (centerMode === 'flow') setCenterMode('page')
        }}
        deleteKeyCode={['Delete', 'Backspace']}
        forceColorMode={theme}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  )
}

/** Ablauf: Seiten als Knoten, Buttons als Anker, Verbindungen = wohin ein Button führt. */
export function FlowEditor(): React.JSX.Element {
  return (
    <ReactFlowProvider>
      <FlowInner />
    </ReactFlowProvider>
  )
}
