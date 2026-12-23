import '@xyflow/react/dist/style.css'
import {
  START_NODE,
  addFlowFrame,
  addNode,
  assignToTab,
  createFlowFrame,
  removeFlowFrame,
  tabOfItem,
  updateFlowFrame,
  buttonTarget,
  createNode,
  getNodeType,
  isId,
  isPageLocation,
  layoutPositions,
  moveFlowNodes,
  nodeInputs,
  nodeOutputs,
  nodeTypes as logicNodeTypes,
  pageButtons,
  removeNodes,
  removeRule,
  resolveText,
  updateRule,
  setButtonTarget,
  setNodeOutput,
  setStartPage,
  targetFromId,
  targetId,
  valueUsage,
  type Id,
  type FlowTarget,
  type LogicNode,
  type Page,
  type PageElement,
  type Rule,
} from '@pathwerk/core'
import { PageView, type RenderContext } from '@pathwerk/player'
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  useReactFlow,
} from '@xyflow/react'
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { useSettings } from '../store/settings'
import { Popover } from '../components/Popover'
import { nodeTitle, useOutputLabel } from './NodeProperties'
import { ruleWhen } from '../screens/RulesPanel'
import {
  ChapterTabs,
  FlowSearch,
  FrameNode,
  XrefNode,
  useActiveTab,
  type FrameNodeType,
  type SearchHit,
  type XrefNodeType,
} from './ChapterUi'

const THUMB_WIDTH = 220

type PageNodeData = {
  page: Page
  context: RenderContext
  isStart: boolean
  isCurrent: boolean
  /** IDs aller Seiten und Knoten – um Ziele zu erkennen, die es nicht mehr gibt */
  pageIds: Set<string>
  language: string
  mainLanguage: string
  /** Benutzt den Wert, der gerade in der Variablenliste angesehen wird */
  usesHighlighted: boolean
}
type PageNodeType = Node<PageNodeData, 'page'>
type StartNodeType = Node<{ connected: boolean }, 'start'>

/** Seite als Knoten: Vorschaubild, Eingang links, je Button ein Anker rechts. */
const PageNode = memo(function PageNode({ data, selected }: NodeProps<PageNodeType>) {
  const { t } = useTranslation()
  const { page, context, isStart, isCurrent, pageIds, usesHighlighted } = data
  const buttons = pageButtons(page)
  const scale = THUMB_WIDTH / (context.orientation === 'portrait' ? 1080 : 1920)
  const height = (context.orientation === 'portrait' ? 1920 : 1080) * scale

  return (
    <div
      className={[
        'flow-node',
        selected && 'selected',
        isCurrent && 'current',
        usesHighlighted && 'uses-value',
      ]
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
              : pageIds.has(targetId(target)!)
                ? 'ok'
                : 'broken'
            // Im Editor zählt der Name (so heißt der Button auch in der Ebenenliste);
            // die Beschriftung, die der Spieler sieht, steht klein dahinter
            const caption = resolveText(
              b.props.label,
              data.language as never,
              data.mainLanguage as never,
            )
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
                  {b.name}
                  {caption && caption !== b.name && (
                    <small className="flow-anchor-caption">„{caption}“</small>
                  )}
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

type LogicNodeData = {
  node: LogicNode
  title: string
  /** kurze Beschreibung, z. B. die Bedingung */
  summary: string
  outputs: { id: string; label: string; state: 'ok' | 'open' | 'broken' }[]
  /** IDs der Eingänge, wenn es mehrere gibt */
  inputs: string[]
  highlighted: boolean
}
type LogicNodeType = Node<LogicNodeData, 'logic'>

/** Logik-Kasten: Eingang links (außer Landepunkt), je Ausgang ein Anker rechts. */
const LogicNodeView = memo(function LogicNodeView({ data, selected }: NodeProps<LogicNodeType>) {
  const { t } = useTranslation()
  const { node, title, summary, outputs, inputs, highlighted } = data
  const definition = getNodeType(node.type)
  // Mehrere Eingänge (z. B. Einträge in „Werte ändern“): je Zeile links ein eigener Eingang
  const inputIds = new Set(inputs)
  return (
    <div
      className={[
        'flow-logic',
        `type-${node.type}`,
        selected && 'selected',
        highlighted && 'linked',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid="flow-logic"
      data-type={node.type}
    >
      {definition?.hasInput && inputIds.size === 0 && (
        <Handle type="target" position={Position.Left} id="in" className="flow-handle in" />
      )}
      <div className="flow-logic-head">
        <span aria-hidden="true">{definition?.icon}</span>
        <span>{definition ? t(definition.labelKey) : node.type}</span>
      </div>
      {title && <div className="flow-logic-title">{title}</div>}
      {summary && <div className="flow-logic-summary">{summary}</div>}
      {outputs.length > 0 && (
        <ul className="flow-anchors">
          {outputs.map((o) => (
            <li key={o.id} className={`flow-anchor ${o.state}`} data-testid="flow-logic-output">
              {inputIds.has(o.id) && (
                <Handle
                  type="target"
                  position={Position.Left}
                  id={o.id}
                  className="flow-handle in"
                  data-testid="flow-logic-input"
                />
              )}
              <span
                title={
                  o.state === 'open'
                    ? t('flow.anchorOpen')
                    : o.state === 'broken'
                      ? t('flow.anchorBroken')
                      : undefined
                }
              >
                {o.label}
              </span>
              <Handle
                type="source"
                position={Position.Right}
                id={o.id}
                className={`flow-handle out ${o.state}`}
              />
            </li>
          ))}
        </ul>
      )}
      {/* Unsichtbare Punkte für die Springer-Linie (nicht zum Verbinden gedacht) */}
      {node.type === 'jump' && (
        <Handle
          type="source"
          position={Position.Right}
          id="jump"
          isConnectable={false}
          className="flow-handle hidden-handle"
        />
      )}
      {node.type === 'landing' && (
        <Handle
          type="target"
          position={Position.Left}
          id="landing"
          isConnectable={false}
          className="flow-handle hidden-handle"
        />
      )}
      {node.type === 'jump' && !title && (
        <small className="flow-empty warning">{t('nodes.noLanding')}</small>
      )}
    </div>
  )
})

type RuleNodeData = {
  rule: Rule
  when: string
  /** Name der Zielseite – leer = bleibt auf der Seite */
  target: string
}
type RuleNodeType = Node<RuleNodeData, 'rule'>

/**
 * Etappe 5a: Jede globale Regel erscheint automatisch als Kasten im Ablauf (Davids Wunsch) –
 * so sieht man, warum das Spiel z. B. auf „Pleite“ springt. Ausgang = „Danach zur Seite“.
 */
const RuleNodeView = memo(function RuleNodeView({ data, selected }: NodeProps<RuleNodeType>) {
  const { t } = useTranslation()
  const { rule, when, target } = data
  return (
    <div
      className={['flow-logic', 'type-rule', selected && 'selected', !rule.enabled && 'disabled']
        .filter(Boolean)
        .join(' ')}
      data-testid="flow-rule"
      title={t('flow.ruleHint')}
    >
      <div className="flow-logic-head">
        <span aria-hidden="true">⚡</span>
        <span>{t('flow.rule')}</span>
        {!rule.enabled && <small className="muted">({t('flow.ruleOff')})</small>}
      </div>
      <div className="flow-logic-title">{rule.name}</div>
      <div className="flow-logic-summary">
        {when}
        {rule.condition.trim() && ` · ${rule.condition}`}
      </div>
      <ul className="flow-anchors">
        <li className={`flow-anchor ${target ? 'ok' : 'stay'}`} data-testid="flow-rule-output">
          <span>{t('flow.ruleGoto')}</span>
          <Handle
            type="source"
            position={Position.Right}
            id="goto"
            className={`flow-handle out ${target ? 'ok' : 'stay'}`}
          />
        </li>
      </ul>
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

const nodeTypes = {
  page: PageNode,
  start: StartNode,
  logic: LogicNodeView,
  rule: RuleNodeView,
  xref: XrefNode,
  frame: FrameNode,
}

/** Verbindung mit ✕-Knopf, solange sie ausgewählt ist – so sieht man, wie man sie löscht */
function DeletableEdge(props: EdgeProps): React.JSX.Element {
  const { t } = useTranslation()
  const flow = useReactFlow()
  const [path, labelX, labelY] = getBezierPath(props)
  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        markerEnd={props.markerEnd}
        style={props.style}
        interactionWidth={24}
      />
      {props.selected && props.deletable !== false && (
        <EdgeLabelRenderer>
          <button
            type="button"
            className="flow-edge-delete nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            onClick={() => void flow.deleteElements({ edges: [{ id: props.id }] })}
            title={t('flow.deleteEdge')}
            aria-label={t('flow.deleteEdge')}
            data-testid="edge-delete"
          >
            ✕
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

const edgeTypes = { default: DeletableEdge }

function FlowInner(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { dir, data, execute } = useProject()
  const theme = useSettings((s) => s.theme)
  const {
    currentPageId,
    setPage,
    centerMode,
    setCenterMode,
    setActiveArea,
    contentLanguage,
    selectedNodeId,
    selectNode,
    highlightName,
    setBottomTab,
    setFocus,
    setFlowTab,
  } = useEditorUi()
  const activeTab = useActiveTab()
  const [moveOpen, setMoveOpen] = useState(false)
  const moveAnchor = useRef<HTMLButtonElement>(null)
  const outputLabel = useOutputLabel()
  const flow = useReactFlow()
  const areaRef = useRef<HTMLDivElement>(null)
  // Davids Wunsch: neue Seiten erscheinen dort, wo man im Ablauf gerade hinschaut
  useEffect(() => {
    flowCenterSource = () => {
      const rect = areaRef.current?.getBoundingClientRect()
      return rect && rect.width > 0
        ? flow.screenToFlowPosition({
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          })
        : null
    }
    return () => {
      flowCenterSource = null
    }
  }, [flow])
  const [menuOpen, setMenuOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement>(null)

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
      isVideo: (id) => data.media.assets.some((a) => a.id === id && a.kind === 'video'),
    }
  }, [data, dir, contentLanguage])

  // Knoten und Verbindungen aus den Projektdaten ableiten
  const derived = useMemo(() => {
    if (!data || !context) return { nodes: [] as Node[], edges: [] as Edge[] }
    const positions = layoutPositions(data.pages, data.flow)
    const pageIds = new Set<string>(data.pages.map((p) => p.id))
    const targetIds = new Set<string>([...pageIds, ...data.nodes.map((n) => n.id)])
    const language = context.language
    const selectedLogic = data.nodes.find((n) => n.id === selectedNodeId)
    // Wo wird der Wert benutzt, der gerade in der Variablenliste angesehen wird?
    const using = new Set<string>()
    if (highlightName)
      for (const u of valueUsage(data, highlightName))
        using.add(isPageLocation(u.location) ? u.location.pageId : u.location.id)
    // Springer: die unsichtbare Linie wird nur gezeigt, solange Absprung oder Landepunkt ausgewählt ist
    const linked = new Set<string>()
    if (selectedLogic?.type === 'jump' && selectedLogic.props['landingId'])
      linked.add(String(selectedLogic.props['landingId']))
    if (selectedLogic?.type === 'landing')
      for (const n of data.nodes)
        if (n.type === 'jump' && n.props['landingId'] === selectedLogic.id) linked.add(n.id)
    // Regeln ohne gespeicherten Platz: in einer Reihe unter allem anderen
    const all = Object.values(positions).concat(Object.values(data.flow.positions), [
      data.flow.start,
    ])
    const bottom = all.reduce((m, p) => Math.max(m, p.y), 0) + 360
    const left = all.reduce((m, p) => Math.min(m, p.x), 0)
    const ruleSpot = (i: number) => ({ x: left + i * 280, y: bottom })
    const startId =
      data.project.startPageId && pageIds.has(data.project.startPageId)
        ? data.project.startPageId
        : null
    // Kapitel: nur zeigen, was im offenen Kapitel liegt
    const inTab = (id: string): boolean => tabOfItem(data.flow, id) === activeTab
    const nodes: Node[] = [
      ...data.flow.frames
        .filter((f) => f.tabId === activeTab)
        .map<FrameNodeType>((frame) => ({
          id: frame.id,
          type: 'frame',
          position: { x: frame.x, y: frame.y },
          width: frame.width,
          height: frame.height,
          style: { width: frame.width, height: frame.height },
          zIndex: -1,
          deletable: true,
          data: { frame },
        })),
      ...(inTab(START_NODE)
        ? [
            {
              id: START_NODE,
              type: 'start',
              position: data.flow.start,
              data: { connected: startId !== null },
              deletable: false,
            },
          ]
        : []),
      ...data.pages
        .filter((p) => inTab(p.id))
        .map<PageNodeType>((page) => ({
          id: page.id,
          type: 'page',
          position: positions[page.id]!,
          deletable: false,
          data: {
            page,
            context,
            isStart: page.id === startId,
            isCurrent: page.id === currentPageId,
            pageIds: targetIds,
            language: context.language,
            mainLanguage: data.project.mainLanguage,
            usesHighlighted: using.has(page.id),
          },
        })),
      ...data.nodes
        .filter((n) => inTab(n.id))
        .map<LogicNodeType>((node) => ({
          id: node.id,
          type: 'logic',
          position: data.flow.positions[node.id] ?? { x: 0, y: 0 },
          deletable: true,
          selected: node.id === selectedNodeId,
          data: {
            node,
            title: nodeTitle(node, data.nodes),
            summary: summaryOf(node),
            outputs: nodeOutputs(node, data, language).map((o) => {
              const target = node.next[o.id] ?? null
              const id = targetId(target)
              return {
                id: o.id,
                label: outputLabel(o),
                state: !id ? 'open' : targetIds.has(id) ? 'ok' : 'broken',
              }
            }),
            inputs: nodeInputs(node).map((i) => i.id),
            highlighted: linked.has(node.id) || using.has(node.id),
          },
        })),
      ...data.rules
        .filter((r) => inTab(r.id))
        .map<RuleNodeType>((rule, i) => ({
          id: rule.id,
          type: 'rule',
          position: data.flow.positions[rule.id] ?? ruleSpot(i),
          deletable: true,
          data: {
            rule,
            when: ruleWhen(rule, data.pages, t),
            target: data.pages.find((p) => p.id === rule.goto)?.name ?? '',
          },
        })),
    ]
    const marker = { type: MarkerType.ArrowClosed, width: 18, height: 18 }
    // Eingang am Ziel: bestimmter Eintrag, sonst der erste bzw. der einfache Eingang
    const handleFor = (t: FlowTarget): string => {
      if (t?.kind !== 'node') return 'in'
      const ins = nodeInputs(data.nodes.find((n) => n.id === t.nodeId) ?? ({} as LogicNode))
      if (ins.length === 0) return 'in'
      return ins.some((i) => i.id === t.input) ? t.input! : ins[0]!.id
    }
    const edges: Edge[] = []
    // Ziel in einem anderen Kapitel → Platzhalter „↪ Name (Kapitel)“ neben der Quelle
    const sourcePos = (id: string): { x: number; y: number } =>
      id === START_NODE
        ? data.flow.start
        : (positions[id] ?? data.flow.positions[id] ?? { x: 0, y: 0 })
    const xrefCount = new Map<string, number>()
    const viaXref = (source: string, handle: string, target: string): string => {
      if (inTab(target)) return target
      const id = `xref:${source}:${handle}`
      const n = xrefCount.get(source) ?? 0
      xrefCount.set(source, n + 1)
      const p = sourcePos(source)
      const page = data.pages.find((x) => x.id === target)
      const node = data.nodes.find((x) => x.id === target)
      const tabId = tabOfItem(data.flow, target)
      nodes.push({
        id,
        type: 'xref',
        position: { x: p.x + THUMB_WIDTH + 140, y: p.y + n * 64 },
        draggable: false,
        deletable: false,
        connectable: false,
        selectable: false,
        data: {
          label: page?.name ?? (node ? nodeTitle(node, data.nodes) || node.name : '?'),
          chapter: data.flow.tabs.find((x) => x.id === tabId)?.name ?? '',
          targetId: target,
          tabId,
        },
      } satisfies XrefNodeType)
      return id
    }
    if (startId && inTab(START_NODE)) {
      edges.push({
        id: 'start-edge',
        source: START_NODE,
        sourceHandle: 'out',
        target: viaXref(START_NODE, 'out', startId),
        targetHandle: 'in',
        markerEnd: marker,
        className: 'flow-edge start',
      })
    }
    for (const page of data.pages) {
      if (!inTab(page.id)) continue
      for (const b of pageButtons(page)) {
        const bt = buttonTarget(b as unknown as PageElement)
        const target = targetId(bt)
        if (target && targetIds.has(target)) {
          const shown = viaXref(page.id, b.id, target)
          edges.push({
            id: `${page.id}:${b.id}`,
            source: page.id,
            sourceHandle: b.id,
            target: shown,
            targetHandle: shown === target ? handleFor(bt) : 'in',
            markerEnd: marker,
            className: 'flow-edge',
            data: { pageId: page.id, buttonId: b.id },
          })
        }
      }
    }
    for (const node of data.nodes) {
      if (!inTab(node.id)) continue
      for (const [output, t] of Object.entries(node.next)) {
        const target = targetId(t)
        if (!target || !targetIds.has(target)) continue
        const shown = viaXref(node.id, output, target)
        edges.push({
          id: `${node.id}:${output}`,
          source: node.id,
          sourceHandle: output,
          target: shown,
          targetHandle: shown === target ? handleFor(t) : 'in',
          markerEnd: marker,
          className: 'flow-edge',
        })
      }
      const landing = node.type === 'jump' ? String(node.props['landingId'] ?? '') : ''
      if (landing && targetIds.has(landing) && inTab(landing)) {
        const visible = node.id === selectedNodeId || landing === selectedNodeId
        edges.push({
          id: `${node.id}:jump`,
          source: node.id,
          sourceHandle: 'jump',
          target: landing,
          targetHandle: 'landing',
          className: 'flow-edge jump',
          hidden: !visible,
          selectable: false,
          deletable: false,
          reconnectable: false,
          animated: true,
        })
      }
    }
    for (const rule of data.rules) {
      if (!rule.goto || !pageIds.has(rule.goto) || !inTab(rule.id)) continue
      edges.push({
        id: `${rule.id}:goto`,
        source: rule.id,
        sourceHandle: 'goto',
        target: viaXref(rule.id, 'goto', rule.goto),
        targetHandle: 'in',
        markerEnd: marker,
        className: 'flow-edge rule',
      })
    }
    return { nodes, edges }
  }, [data, context, currentPageId, selectedNodeId, outputLabel, highlightName, t, activeTab])

  // Seite oder Kasten in einem anderen Kapitel ausgewählt (Seitenliste, Prüfen, Suche) → dorthin
  useEffect(() => {
    const d = useProject.getState().data
    if (!d || !selectedNodeId) return
    const tab = tabOfItem(d.flow, selectedNodeId)
    if (tab !== useEditorUi.getState().flowTab) setFlowTab(tab)
  }, [selectedNodeId, setFlowTab])
  useEffect(() => {
    const d = useProject.getState().data
    if (!d || !currentPageId) return
    const tab = tabOfItem(d.flow, currentPageId)
    const shown = useEditorUi.getState().flowTab ?? d.flow.tabs[0]?.id
    if (tab !== shown) setFlowTab(tab)
  }, [currentPageId, setFlowTab])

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
      if (!data || !c.target || c.target === START_NODE || c.target === c.source) return
      if (c.target.startsWith('xref:') || c.target.startsWith('frm_')) return
      const target = data.nodes.find((n) => n.id === c.target)
      // Landepunkte erreicht man nur über Absprünge
      if (target && !getNodeType(target.type)?.hasInput) return
      if (isId(c.source, 'rule')) {
        // Regeln springen nur auf Seiten
        if (!target && data.pages.some((p) => p.id === c.target))
          execute(updateRule(data, c.source as Id, { goto: c.target as Id }))
        return
      }
      if (c.source === START_NODE) {
        // Das Spiel beginnt immer auf einer Seite
        if (!target) execute(setStartPage(data, c.target as Id))
        return
      }
      // Bestimmter Eingang eines Kastens mit mehreren Eingängen → „Kasten#Eintrag“
      const key = (
        target && c.targetHandle && c.targetHandle !== 'in'
          ? `${c.target}#${c.targetHandle}`
          : c.target
      ) as Id
      if (isId(c.source, 'node') && c.sourceHandle)
        execute(setNodeOutput(data, c.source, c.sourceHandle, targetFromId(key)))
      else if (c.sourceHandle)
        execute(setButtonTarget(data, c.source as Id, c.sourceHandle as Id, key))
    },
    [data, execute],
  )

  const removeEdges = useCallback(
    (removed: Edge[]) => {
      if (!data) return
      for (const edge of removed) {
        if (edge.source === START_NODE) execute(setStartPage(useProject.getState().data!, null))
        else if (isId(edge.source, 'rule'))
          execute(updateRule(useProject.getState().data!, edge.source as Id, { goto: null }))
        else if (isId(edge.source, 'node') && edge.sourceHandle)
          execute(setNodeOutput(useProject.getState().data!, edge.source, edge.sourceHandle, null))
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

  /** Neuen Logik-Kasten in die Mitte der Ansicht setzen und gleich auswählen */
  function add(type: string): void {
    const current = useProject.getState().data!
    const rect = areaRef.current?.getBoundingClientRect()
    const center = rect
      ? flow.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      : { x: 0, y: 0 }
    const count = current.nodes.filter((n) => n.type === type).length
    const definition = getNodeType(type)!
    const node = createNode(current, type, `${t(definition.labelKey)} ${count + 1}`)
    // Nicht genau auf einen anderen Kasten setzen – sonst rückt er ein Stück nach unten
    const taken = Object.values(current.flow.positions)
    const p = { x: Math.round(center.x - 90), y: Math.round(center.y - 40) }
    while (taken.some((q) => Math.abs(q.x - p.x) < 40 && Math.abs(q.y - p.y) < 40)) p.y += 90
    execute(addNode(current, node, p))
    // Neuer Kasten landet im offenen Kapitel
    if (activeTab !== current.flow.tabs[0]?.id) {
      const cmd = assignToTab(useProject.getState().data!, [node.id], activeTab)
      if (cmd) execute(cmd)
    }
    selectNode(node.id)
    setMenuOpen(false)
  }

  /** Rahmen in die Mitte der Ansicht setzen */
  function addFrame(): void {
    const current = useProject.getState().data!
    const rect = areaRef.current?.getBoundingClientRect()
    const center = rect
      ? flow.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      : { x: 0, y: 0 }
    execute(addFlowFrame(current, createFlowFrame(activeTab, center.x - 320, center.y - 200)))
  }

  const selectedItems = nodes
    .filter((n) => n.selected && (n.type === 'page' || n.type === 'logic' || n.type === 'rule'))
    .map((n) => n.id)

  function moveSelection(tabId: string): void {
    const cmd = assignToTab(useProject.getState().data!, selectedItems, tabId)
    if (cmd) execute(cmd)
    setMoveOpen(false)
    setFlowTab(tabId)
  }

  function pick(hit: SearchHit): void {
    setFlowTab(hit.tabId)
    if (hit.kind === 'page') setPage(hit.id as Id)
    else selectNode(hit.id as Id)
    // Nach dem Umschalten auf den Treffer zoomen
    window.setTimeout(
      () => void flow.fitView({ nodes: [{ id: hit.id }], maxZoom: 1, duration: 300 }),
      50,
    )
  }

  return (
    <div
      className="flow-area"
      ref={areaRef}
      onPointerDown={() => setActiveArea('flow')}
      data-testid="flow-editor"
    >
      {data.pages.length === 0 && <div className="flow-hint muted">{t('flow.empty')}</div>}
      <ChapterTabs />
      <div className="flow-toolbar">
        <button
          type="button"
          ref={menuAnchor}
          className="btn small"
          onClick={() => setMenuOpen((o) => !o)}
          data-testid="add-node"
          title={t('nodes.addHint')}
        >
          + {t('nodes.add')}
        </button>
        {menuOpen && (
          <Popover
            anchor={menuAnchor}
            onClose={() => setMenuOpen(false)}
            width={300}
            testId="add-node-menu"
          >
            {logicNodeTypes().map((type) => {
              const d = getNodeType(type)!
              return (
                <button
                  key={type}
                  type="button"
                  className="menu-item node-menu-item"
                  onClick={() => add(type)}
                  data-testid={`add-node-${type}`}
                >
                  <span className="menu-icon" aria-hidden="true">
                    {d.icon}
                  </span>
                  <span>
                    <strong>{t(d.labelKey)}</strong>
                    <small className="muted">{t(`nodes.about.${type}`)}</small>
                  </span>
                </button>
              )
            })}
          </Popover>
        )}
        <button
          type="button"
          className="btn small"
          onClick={addFrame}
          title={t('chapters.addFrameHint')}
          data-testid="add-frame"
        >
          ▭ {t('chapters.addFrame')}
        </button>
        {selectedItems.length > 0 && data.flow.tabs.length > 1 && (
          <>
            <button
              type="button"
              ref={moveAnchor}
              className="btn small"
              onClick={() => setMoveOpen((o) => !o)}
              data-testid="move-to-chapter"
            >
              ⇄ {t('chapters.moveTo')}
            </button>
            {moveOpen && (
              <Popover anchor={moveAnchor} onClose={() => setMoveOpen(false)} width={220}>
                {data.flow.tabs
                  .filter((tab) => tab.id !== activeTab)
                  .map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      className="menu-item"
                      onClick={() => moveSelection(tab.id)}
                      data-testid="move-to-chapter-option"
                    >
                      {tab.name}
                    </button>
                  ))}
              </Popover>
            )}
          </>
        )}
        <FlowSearch onPick={pick} />
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={connect}
        onReconnect={(old, next) => {
          // Pfeilspitze auf eine andere Seite ziehen = Ziel ändern
          connect({ ...next, source: old.source, sourceHandle: old.sourceHandle ?? null })
        }}
        onReconnectEnd={(event, edge, _handleType, state) => {
          if (state.isValid) return
          // Pfeilspitze irgendwo auf einer Seite losgelassen → dorthin; ins Leere → Verbindung löschen
          const point = 'changedTouches' in event ? event.changedTouches[0] : event
          const nodeEl =
            point &&
            document.elementFromPoint(point.clientX, point.clientY)?.closest('.react-flow__node')
          const targetId = nodeEl?.getAttribute('data-id')
          if (targetId?.startsWith('xref:')) return
          if (targetId && targetId !== edge.source)
            connect({
              source: edge.source,
              sourceHandle: edge.sourceHandle ?? null,
              target: targetId,
              targetHandle: 'in',
            })
          else if (!targetId && edge.deletable !== false) removeEdges([edge])
        }}
        edgesReconnectable
        onEdgesDelete={removeEdges}
        onNodesDelete={(removed) => {
          for (const f of removed.filter((n) => n.type === 'frame')) {
            const cmd = removeFlowFrame(useProject.getState().data!, f.id)
            if (cmd) execute(cmd)
          }
          for (const rule of removed.filter((n) => n.type === 'rule'))
            execute(removeRule(useProject.getState().data!, rule.id as Id))
          const ids = removed.filter((n) => n.type === 'logic').map((n) => n.id as Id)
          if (ids.length === 0) return
          execute(removeNodes(useProject.getState().data!, ids))
          selectNode(null)
        }}
        onPaneClick={() => selectNode(null)}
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
        onNodeDragStop={(_e, _node, moved) => {
          for (const f of moved.filter((n) => n.type === 'frame')) {
            const cmd = updateFlowFrame(useProject.getState().data!, f.id, {
              x: f.position.x,
              y: f.position.y,
            })
            if (cmd) execute(cmd)
          }
          const rest = moved.filter((n) => n.type !== 'frame' && n.type !== 'xref')
          if (rest.length === 0) return
          execute(
            moveFlowNodes(
              useProject.getState().data!,
              rest.map((n) => ({ id: n.id, position: n.position })),
            ),
          )
        }}
        onNodeClick={(_e, node) => {
          if (node.type === 'xref') {
            // Platzhalter: ins andere Kapitel springen und das Ziel auswählen
            const d = node.data as XrefNodeType['data']
            setFlowTab(d.tabId)
            if (data.pages.some((p) => p.id === d.targetId)) setPage(d.targetId as Id)
            else selectNode(d.targetId as Id)
            return
          }
          if (node.type === 'page') setPage(node.id as Id)
          else if (node.type === 'logic') selectNode(node.id as Id)
          else if (node.type === 'rule') {
            // Regel unten im Reiter „Regeln“ öffnen
            selectNode(null)
            setBottomTab('rules')
            setFocus({ kind: 'rule', id: node.id as Id })
          }
        }}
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

/** Kurze Beschreibung im Kasten (Bedingung, Anzahl Aktionen …) */
function summaryOf(node: LogicNode): string {
  if (node.type === 'condition') return String(node.props['condition'] ?? '')
  if (node.type === 'actions') {
    const entries =
      (node.props['entries'] as { actions: { type: string; formula?: string }[] }[]) ?? []
    // Mehrere Einträge stehen schon an den Ankern – dann keine Zusammenfassung
    if (entries.length !== 1) return ''
    return entries[0]!.actions
      .map((a) => (a.type === 'change' ? (a.formula ?? '') : ''))
      .filter(Boolean)
      .join(' · ')
  }
  return ''
}

/** Ablauf: Seiten als Knoten, Buttons als Anker, Verbindungen = wohin ein Button führt. */
let flowCenterSource: (() => { x: number; y: number } | null) | null = null

/** Mitte der sichtbaren Ablauf-Ansicht (oder null, wenn der Ablauf nicht zu sehen ist) */
export function flowViewCenter(): { x: number; y: number } | null {
  return flowCenterSource?.() ?? null
}

export function FlowEditor(): React.JSX.Element {
  return (
    <ReactFlowProvider>
      <FlowInner />
    </ReactFlowProvider>
  )
}
