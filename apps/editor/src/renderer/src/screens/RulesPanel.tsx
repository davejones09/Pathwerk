import {
  addRule,
  createRule,
  getRuleTrigger,
  knownNames,
  moveRule,
  removeRule,
  ruleTriggerKinds,
  updateRule,
  type Id,
  type Page,
  type Rule,
  type RuleTrigger,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ActionsEditor } from '../components/ActionsEditor'
import { Toggles } from '../components/Fields'
import { FormulaField } from '../components/FormulaField'
import { FieldLabel } from '../components/Help'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Wann löst die Regel aus? z. B. „Wenn tag sich ändert“ (auch für die Regel-Kästen im Ablauf) */
export function ruleWhen(rule: Rule, pages: readonly Page[], t: TFunction): string {
  const tr = rule.trigger
  return tr.kind === 'start'
    ? t('rules.summary.start')
    : tr.kind === 'enterPage'
      ? t('rules.summary.enterPage', {
          page: pages.find((p) => p.id === tr['pageId'])?.name ?? t('rules.anyPage'),
        })
      : tr.kind === 'valueChange'
        ? t('rules.summary.valueChange', { name: String(tr['name'] || '?') })
        : tr.kind
}

/** Kurze Beschreibung einer Regel, z. B. „Wenn tag sich ändert · jedes Mal“ */
function useRuleSummary(): (rule: Rule) => string {
  const { t } = useTranslation()
  const pages = useProject((s) => s.data?.pages ?? [])
  return (rule) =>
    `${ruleWhen(rule, pages, t)} · ${rule.once ? t('rules.once') : t('rules.always')}`
}

/** Reiter „Regeln“ unten: Liste links, Bearbeiten rechts */
export function RulesPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const [picked, setPicked] = useState<Id | null>(null)
  const focus = useEditorUi((s) => s.focus)
  const setFocus = useEditorUi((s) => s.setFocus)
  const summary = useRuleSummary()
  if (!data) return null
  const rules = data.rules
  // Aus der Übersicht oder „Prüfen“ angesprungen? Dann diese Regel zeigen
  const selected = focus?.kind === 'rule' ? focus.id : picked
  const setSelected = (id: Id): void => {
    setFocus(null)
    setPicked(id)
  }
  const current = rules.find((r) => r.id === selected) ?? rules[0] ?? null

  function add(): void {
    if (!data) return
    const rule = createRule(`${t('rules.newName')} ${rules.length + 1}`)
    execute(addRule(data, rule))
    setSelected(rule.id)
  }

  return (
    <div className="events-panel" data-testid="rules-panel">
      <div className="events-list">
        <button type="button" className="btn primary small" onClick={add} data-testid="add-rule">
          + {t('rules.add')}
        </button>
        {rules.length === 0 && <p className="muted small-text">{t('rules.empty')}</p>}
        <ul>
          {rules.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className={r.id === current?.id ? 'event-item active' : 'event-item'}
                onClick={() => setSelected(r.id)}
                data-testid="rule-item"
              >
                <strong className={r.enabled ? undefined : 'muted'}>{r.name}</strong>
                <small className="muted">{summary(r)}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {current && <RuleEditor key={current.id} rule={current} />}
    </div>
  )
}

function RuleEditor({ rule }: { rule: Rule }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const set = (change: Partial<Omit<Rule, 'id'>>): void =>
    execute(updateRule(useProject.getState().data!, rule.id, change))
  const tr = rule.trigger
  const index = data.rules.findIndex((r) => r.id === rule.id)
  const names = knownNames(data)

  return (
    <div className="event-editor form compact" data-testid="rule-editor">
      <div className="event-head">
        <label className="field">
          <FieldLabel text={t('rules.name')} />
          <input
            key={rule.name}
            defaultValue={rule.name}
            onBlur={(e) => set({ name: e.currentTarget.value.trim() || rule.name })}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            data-testid="rule-name"
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={rule.enabled}
            onChange={(e) => set({ enabled: e.target.checked })}
            data-testid="rule-enabled"
          />
          {t('rules.enabled')}
        </label>
        <button
          type="button"
          className="btn small icon"
          disabled={index <= 0}
          onClick={() => execute(moveRule(data, rule.id, -1))}
          title={t('rules.moveUp')}
          aria-label={t('rules.moveUp')}
        >
          ↑
        </button>
        <button
          type="button"
          className="btn small icon"
          disabled={index >= data.rules.length - 1}
          onClick={() => execute(moveRule(data, rule.id, 1))}
          title={t('rules.moveDown')}
          aria-label={t('rules.moveDown')}
        >
          ↓
        </button>
        <button
          type="button"
          className="btn small danger-outline"
          onClick={() => execute(removeRule(data, rule.id))}
          data-testid="remove-rule"
        >
          🗑 {t('rules.remove')}
        </button>
      </div>
      <div className="event-columns">
        <div>
          <label className="field">
            <FieldLabel text={t('rules.when')} help={t('help.ruleTrigger')} />
            <select
              value={tr.kind}
              onChange={(e) => {
                const def = getRuleTrigger(e.target.value)
                if (def) set({ trigger: def.create() as RuleTrigger })
              }}
              data-testid="rule-trigger"
            >
              {ruleTriggerKinds().map((k) => (
                <option key={k} value={k}>
                  {t(getRuleTrigger(k)!.labelKey)}
                </option>
              ))}
            </select>
          </label>
          {tr.kind === 'enterPage' && (
            <label className="field">
              <FieldLabel text={t('rules.page')} help={t('help.rulePage')} />
              <select
                value={String(tr['pageId'] ?? '')}
                onChange={(e) => set({ trigger: { ...tr, pageId: e.target.value || null } })}
                data-testid="rule-page"
              >
                <option value="">{t('rules.anyPage')}</option>
                {data.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tr.kind === 'valueChange' && (
            <label className="field">
              <FieldLabel text={t('rules.value')} help={t('help.ruleValue')} />
              <select
                value={String(tr['name'] ?? '')}
                className={tr['name'] ? '' : 'needs-target'}
                onChange={(e) => set({ trigger: { ...tr, name: e.target.value } })}
                data-testid="rule-value"
              >
                <option value="">{t('rules.chooseValue')}</option>
                {names.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <FormulaField
            label={t('rules.condition')}
            help={t('help.ruleCondition')}
            value={rule.condition}
            kind="expression"
            placeholder={t('rules.conditionPlaceholder')}
            onCommit={(condition) => set({ condition })}
            testId="rule-condition"
          />
          <Toggles<'always' | 'once'>
            label={t('rules.howOften')}
            help={t('help.ruleOnce')}
            value={rule.once ? 'once' : 'always'}
            options={[
              { value: 'always', label: t('rules.always') },
              { value: 'once', label: t('rules.once') },
            ]}
            onChange={(v) => set({ once: v === 'once' })}
          />
        </div>
        <div>
          <ActionsEditor
            actions={rule.actions}
            onChange={(actions) => set({ actions })}
            label={t('rules.actions')}
            help={t('help.ruleActions')}
          />
          <label className="field">
            <FieldLabel text={t('rules.goto')} help={t('help.ruleGoto')} />
            <select
              value={rule.goto ?? ''}
              onChange={(e) => set({ goto: (e.target.value || null) as Id | null })}
              data-testid="rule-goto"
            >
              <option value="">{t('rules.stay')}</option>
              {data.pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </div>
  )
}
