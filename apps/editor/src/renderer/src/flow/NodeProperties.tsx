import {
  addLandingFor,
  createActionsEntry,
  removeActionsEntry,
  type ActionsEntry,
  type ActionsNodeProps,
  createCaseRow,
  formatClock,
  getNodeType,
  nodeOutputs,
  parseClock,
  removeNodes,
  setNodeOutput,
  targetFromId,
  updateNode,
  type Action,
  type CaseRow,
  type CasesNodeProps,
  type ClockRange,
  type Id,
  type LogicNode,
  type NodeOutput,
  type TimeBranchProps,
} from '@pathwerk/core'
import { createElement as h, useCallback, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { ActionsEditor, getActionEditor } from '../components/ActionsEditor'
import { VideoCueFields } from '../components/MediaEffectFields'
import { TextField, Toggles } from '../components/Fields'
import { FormulaField } from '../components/FormulaField'
import { FieldLabel } from '../components/Help'
import { TargetSelect } from '../components/TargetSelect'
import { ObjectSelect } from '../components/ObjectSelect'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Eingabe für eine Knoten-Art – Grundregel 10: neue Arten hängen sich hier ein. */
export type NodeInspector = ComponentType<{
  node: LogicNode
  change: (props: Record<string, unknown>) => void
}>

const inspectors = new Map<string, NodeInspector>()

export function registerNodeInspector(type: string, inspector: NodeInspector): void {
  inspectors.set(type, inspector)
}

/** Beschriftung eines Ausgangs (Ja, Nein, Weiter, Montag, Morgen, 8:00 – 12:00 …) */
export function useOutputLabel(): (o: NodeOutput) => string {
  const { t } = useTranslation()
  return useCallback((o: NodeOutput) => o.text ?? (o.labelKey ? t(o.labelKey) : o.id), [t])
}

export { nodeTitle } from '@pathwerk/core'

function CalendarOffWarning(): React.JSX.Element | null {
  const { t } = useTranslation()
  const enabled = useProject((s) => s.data?.calendar.settings.enabled)
  return enabled ? null : <p className="message warning small">{t('nodes.calendarOff')}</p>
}

registerNodeInspector('condition', function ConditionInspector({ node, change }) {
  const { t } = useTranslation()
  return h(FormulaField, {
    label: t('nodes.conditionLabel'),
    help: t('help.nodeCondition'),
    value: String(node.props['condition'] ?? ''),
    kind: 'expression',
    placeholder: t('nodes.conditionPlaceholder'),
    onCommit: (condition: string) => change({ condition }),
    testId: 'node-condition',
  })
})

registerNodeInspector('actions', function ActionsInspector({ node, change }) {
  const { t } = useTranslation()
  const execute = useProject((s) => s.execute)
  const entries = (node.props as unknown as ActionsNodeProps).entries ?? []
  const set = (next: ActionsEntry[]): void => change({ entries: next })
  const update = (i: number, entry: Partial<ActionsEntry>): void =>
    set(entries.map((e, j) => (j === i ? { ...e, ...entry } : e)))
  const move = (i: number, by: number): void => {
    const next = [...entries]
    const [entry] = next.splice(i, 1)
    next.splice(i + by, 0, entry!)
    set(next)
  }
  const single = entries.length === 1
  return h(
    'div',
    { className: 'node-cases' },
    h(FieldLabel, { text: t('nodes.entriesLabel'), help: t('help.nodeEntries') }),
    entries.map((entry, i) =>
      h(
        'div',
        { key: entry.id, className: 'node-case', 'data-testid': 'node-entry' },
        !single &&
          h(
            'div',
            { className: 'node-case-head' },
            h('strong', null, `${i + 1}.`),
            h('span', { className: 'spacer' }),
            h(
              'button',
              {
                type: 'button',
                className: 'icon-button small',
                disabled: i === 0,
                title: t('nodes.caseUp'),
                onClick: () => move(i, -1),
              },
              '↑',
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'icon-button small',
                disabled: i === entries.length - 1,
                title: t('nodes.caseDown'),
                onClick: () => move(i, 1),
              },
              '↓',
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'icon-button small',
                title: t('nodes.entryRemove'),
                onClick: () => {
                  const data = useProject.getState().data
                  const cmd = data && removeActionsEntry(data, node.id, entry.id)
                  if (cmd) execute(cmd)
                },
                'data-testid': 'node-entry-remove',
              },
              '✕',
            ),
          ),
        !single &&
          h(TextField, {
            label: t('nodes.entryName'),
            help: t('help.nodeEntryName'),
            value: entry.name,
            placeholder: t('nodes.entryNamePlaceholder'),
            onCommit: (name: string) => update(i, { name }),
            testId: `node-entry-name-${i}`,
          }),
        !single &&
          h(ObjectSelect, {
            value: entry.context,
            onChange: (context: Id | null) => update(i, { context }),
            emptyLabel: t('objects.likeNode'),
            help: t('help.entryAppliesTo'),
            testId: `entry-context-${i}`,
          }),
        h(ActionsEditor, {
          actions: entry.actions,
          onChange: (actions: Action[]) => update(i, { actions }),
          label: t('nodes.actionsLabel'),
          help: t('help.nodeActions'),
        }),
      ),
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'btn small',
        onClick: () =>
          set([
            // Beim ersten Hinzufügen bekommt auch der bisherige Eintrag einen Namen
            ...entries.map((e, j) =>
              single && j === 0 && !e.name.trim()
                ? { ...e, name: t('nodes.entryDefault', { n: 1 }) }
                : e,
            ),
            createActionsEntry(t('nodes.entryDefault', { n: entries.length + 1 })),
          ]),
        'data-testid': 'node-entry-add',
      },
      `+ ${t('nodes.entryAdd')}`,
    ),
  )
})

registerNodeInspector('cases', function CasesInspector({ node, change }) {
  const { t } = useTranslation()
  const rows = (node.props as unknown as CasesNodeProps).cases
  const set = (next: CaseRow[]): void => change({ cases: next })
  const update = (i: number, row: Partial<CaseRow>): void =>
    set(rows.map((r, j) => (j === i ? { ...r, ...row } : r)))
  const move = (i: number, by: number): void => {
    const next = [...rows]
    const [row] = next.splice(i, 1)
    next.splice(i + by, 0, row!)
    set(next)
  }
  return h(
    'div',
    { className: 'node-cases' },
    h(FieldLabel, { text: t('nodes.casesLabel'), help: t('help.nodeCases') }),
    rows.map((row, i) =>
      h(
        'div',
        { key: row.id, className: 'node-case', 'data-testid': 'node-case' },
        h(
          'div',
          { className: 'node-case-head' },
          h('strong', null, `${i + 1}.`),
          h('span', { className: 'spacer' }),
          h(
            'button',
            {
              type: 'button',
              className: 'icon-button small',
              disabled: i === 0,
              title: t('nodes.caseUp'),
              onClick: () => move(i, -1),
            },
            '↑',
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'icon-button small',
              disabled: i === rows.length - 1,
              title: t('nodes.caseDown'),
              onClick: () => move(i, 1),
            },
            '↓',
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'icon-button small',
              title: t('nodes.caseRemove'),
              onClick: () => set(rows.filter((_, j) => j !== i)),
              'data-testid': 'node-case-remove',
            },
            '✕',
          ),
        ),
        h(TextField, {
          label: t('nodes.caseName'),
          help: t('help.nodeCaseName'),
          value: row.name,
          placeholder: t('nodes.caseNamePlaceholder'),
          onCommit: (name: string) => update(i, { name }),
          testId: `node-case-name-${i}`,
        }),
        h(FormulaField, {
          label: t('nodes.caseCondition'),
          help: t('help.nodeCaseCondition'),
          value: row.condition,
          kind: 'expression',
          placeholder: t('nodes.caseConditionPlaceholder'),
          onCommit: (condition: string) => update(i, { condition }),
          testId: `node-case-condition-${i}`,
        }),
        h(ActionsEditor, {
          actions: row.actions,
          onChange: (actions: Action[]) => update(i, { actions }),
          label: t('nodes.caseActions'),
          help: t('help.nodeCaseActions'),
        }),
      ),
    ),
    h(
      'button',
      {
        type: 'button',
        className: 'btn small',
        onClick: () => set([...rows, createCaseRow()]),
        'data-testid': 'node-case-add',
      },
      `+ ${t('nodes.caseAdd')}`,
    ),
  )
})

registerNodeInspector('video', function VideoNodeInspector({ node, change }) {
  return h(VideoCueFields, {
    value: node.props as never,
    onChange: (v: Record<string, unknown>) => change(v),
    testId: 'node-video',
  })
})

registerNodeInspector('time', function TimeInspector({ node, change }) {
  const { t } = useTranslation()
  const Editor = getActionEditor('time')
  return h(
    'div',
    { className: 'field' },
    h(FieldLabel, { text: t('nodes.timeLabel'), help: t('help.nodeTime') }),
    h(CalendarOffWarning),
    Editor &&
      h(Editor, {
        action: node.props['action'] as Action,
        onChange: (action: Action) => change({ action }),
        index: 0,
      }),
  )
})

registerNodeInspector('back', function BackInspector() {
  const { t } = useTranslation()
  return h('p', { className: 'muted small-text' }, t('nodes.backHint'))
})

registerNodeInspector('timeBranch', function TimeBranchInspector({ node, change }) {
  const { t } = useTranslation()
  const unit = useProject((s) => s.data?.calendar.settings.unit)
  const p = node.props as unknown as TimeBranchProps
  const setRange = (i: number, r: ClockRange): void =>
    change({ ranges: p.ranges.map((x, j) => (j === i ? r : x)) })
  return h(
    'div',
    null,
    h(CalendarOffWarning),
    h(Toggles<TimeBranchProps['by']>, {
      label: t('nodes.branchBy'),
      help: t('help.nodeTimeBranch'),
      value: p.by,
      options: [
        { value: 'weekday', label: t('nodes.byWeekday') },
        { value: 'daypart', label: t('nodes.byDaypart') },
        { value: 'clock', label: t('nodes.byClock') },
      ],
      onChange: (by) => change({ by }),
    }),
    p.by === 'daypart' &&
      unit !== 'dayparts' &&
      h('p', { className: 'message warning small' }, t('nodes.needsDayparts')),
    p.by === 'clock' &&
      unit !== 'clock' &&
      h('p', { className: 'message warning small' }, t('nodes.needsClock')),
    p.by === 'clock' &&
      h(
        'div',
        { className: 'node-ranges' },
        p.ranges.map((r, i) =>
          h(
            'div',
            { key: i, className: 'node-range', 'data-testid': 'node-range' },
            h(TextField, {
              label: t('nodes.from'),
              value: formatClock(r.from),
              testId: `range-from-${i}`,
              onCommit: (v: string) => {
                const m = parseClock(v)
                if (m !== null) setRange(i, { ...r, from: m })
              },
            }),
            h(TextField, {
              label: t('nodes.to'),
              value: formatClock(r.to),
              testId: `range-to-${i}`,
              onCommit: (v: string) => {
                const m = parseClock(v)
                if (m !== null) setRange(i, { ...r, to: m })
              },
            }),
            h(
              'button',
              {
                type: 'button',
                className: 'btn small icon',
                title: t('common.remove'),
                'aria-label': t('common.remove'),
                onClick: () => change({ ranges: p.ranges.filter((_, j) => j !== i) }),
              },
              '✕',
            ),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'btn small',
            'data-testid': 'add-range',
            onClick: () => {
              const last = p.ranges.at(-1)
              const from = last ? last.to : 8 * 60
              change({ ranges: [...p.ranges, { from, to: Math.min(from + 240, 1439) }] })
            },
          },
          t('nodes.addRange'),
        ),
      ),
  )
})

registerNodeInspector('jump', function JumpInspector({ node, change }) {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const landings = data.nodes.filter((n) => n.type === 'landing')
  return h(
    'label',
    { className: 'field' },
    h(FieldLabel, { text: t('nodes.landingLabel'), help: t('help.nodeJump') }),
    h(
      'select',
      {
        value: String(node.props['landingId'] ?? ''),
        className: node.props['landingId'] ? '' : 'needs-target',
        'data-testid': 'jump-landing',
        onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
          if (e.target.value === '__new') {
            // Neuen Landepunkt gleich mit anlegen – heißt wie der Absprung
            const pos = data.flow.positions[node.id] ?? { x: 0, y: 0 }
            execute(
              addLandingFor(data, node.id, `${t('nodes.landing')} ${landings.length + 1}`, {
                x: pos.x + 360,
                y: pos.y,
              }),
            )
            return
          }
          change({ landingId: e.target.value || null })
        },
      },
      h('option', { value: '' }, t('nodes.noLanding')),
      landings.map((l) => h('option', { key: l.id, value: l.id }, l.name)),
      h('option', { value: '__new' }, t('nodes.newLanding')),
    ),
  )
})

registerNodeInspector('landing', function LandingInspector({ node }) {
  const { t } = useTranslation()
  const count = useProject(
    (s) =>
      s.data?.nodes.filter((n) => n.type === 'jump' && n.props['landingId'] === node.id).length ??
      0,
  )
  return h('p', { className: 'muted small-text' }, t('nodes.landingHint', { count }))
})

/** Rechte Leiste, wenn im Ablauf ein Logik-Kasten ausgewählt ist */
export function NodeProperties({ id }: { id: Id }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const contentLanguage = useEditorUi((s) => s.contentLanguage)
  const selectNode = useEditorUi((s) => s.selectNode)
  const outputLabel = useOutputLabel()
  const node = data?.nodes.find((n) => n.id === id)
  if (!data || !node) return null
  const definition = getNodeType(node.type)
  const Inspector = inspectors.get(node.type)
  const language = contentLanguage ?? data.project.mainLanguage
  const outputs = nodeOutputs(node, data, language)
  const change = (props: Record<string, unknown>): void =>
    execute(updateNode(useProject.getState().data!, id, { props }))

  return (
    <div className="form compact" data-testid="node-properties">
      <h3>
        <span aria-hidden="true">{definition?.icon}</span>{' '}
        {definition ? t(definition.labelKey) : node.type}
      </h3>
      <p className="muted small-text">{t(`nodes.about.${node.type}`)}</p>
      {node.type !== 'jump' && (
        <TextField
          label={t('inspector.name')}
          help={t('help.nodeName')}
          value={node.name}
          testId="node-name"
          onCommit={(name) => execute(updateNode(data, id, { name }))}
        />
      )}
      {node.type !== 'jump' && node.type !== 'landing' && node.type !== 'back' && (
        <ObjectSelect
          value={node.context}
          onChange={(context) => execute(updateNode(data, id, { context }))}
          help={t('help.nodeAppliesTo')}
          testId="node-context"
        />
      )}
      {Inspector && h(Inspector, { node, change })}
      {outputs.length > 0 && (
        <div className="inspector-section" data-testid="node-outputs">
          <FieldLabel text={t('nodes.outputs')} help={t('help.nodeOutputs')} />
          {outputs.map((o) => (
            <label className="field node-output" key={o.id}>
              <span className="field-label">{outputLabel(o)}</span>
              <TargetSelect
                value={node.next[o.id] ?? null}
                onChange={(target) =>
                  execute(
                    setNodeOutput(useProject.getState().data!, id, o.id, targetFromId(target)),
                  )
                }
                highlightEmpty
                excludeNodeId={id}
                emptyLabel={t('nodes.stay')}
                testId={`node-output-${o.id}`}
              />
            </label>
          ))}
        </div>
      )}
      <button
        type="button"
        className="btn small danger-outline"
        data-testid="remove-node"
        onClick={() => {
          execute(removeNodes(data, [id]))
          selectNode(null)
        }}
      >
        🗑 {t('nodes.remove')}
      </button>
    </div>
  )
}
