import { actionTypes, getActionType, type Action, type Language } from '@pathwerk/core'
import { createElement as h, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES } from '../i18n'
import { useProject } from '../store/project'
import { TextField } from './Fields'
import { FormulaField } from './FormulaField'
import { FieldLabel } from './Help'

/** Eingabe für eine Aktionsart – Grundregel 10: neue Arten hängen sich hier ein. */
export type ActionEditor = ComponentType<{
  action: Action
  onChange: (action: Action) => void
  index: number
}>

const editors = new Map<string, ActionEditor>()

export function registerActionEditor(type: string, editor: ActionEditor): void {
  editors.set(type, editor)
}

export function getActionEditor(type: string): ActionEditor | undefined {
  return editors.get(type)
}

function useLanguages(): Language[] {
  const project = useProject((s) => s.project)
  return project
    ? [project.mainLanguage, ...project.languages.filter((l) => l !== project.mainLanguage)]
    : ['de']
}

registerActionEditor('change', ({ action, onChange, index }) =>
  h(FormulaField, {
    value: String(action['formula'] ?? ''),
    kind: 'action',
    onCommit: (formula) => onChange({ ...action, formula }),
    testId: `action-formula-${index}`,
  }),
)

registerActionEditor('message', function MessageEditor({ action, onChange, index }) {
  const { t } = useTranslation()
  const languages = useLanguages()
  const text = (action['text'] ?? {}) as Partial<Record<Language, string>>
  return h(
    'div',
    null,
    languages.map((lang) =>
      h(TextField, {
        key: lang,
        label: languages.length > 1 ? LANGUAGE_NAMES[lang] : '',
        value: text[lang] ?? '',
        multiline: true,
        placeholder: t('actions.messagePlaceholder'),
        testId: `action-message-${index}-${lang}`,
        onCommit: (v: string) => onChange({ ...action, text: { ...text, [lang]: v } }),
      }),
    ),
  )
})

/**
 * Liste von Aktionen (Wert ändern, Meldung …) – der Reihe nach ausgeführt.
 * Benutzt bei Buttons, später auch bei Regeln, Knoten und Ereignissen.
 */
export function ActionsEditor({
  actions,
  onChange,
  label,
  help,
}: {
  actions: Action[]
  onChange: (actions: Action[], labelKey: string) => void
  label: string
  help: string
}): React.JSX.Element {
  const { t } = useTranslation()
  const types = actionTypes()

  const replace = (i: number, next: Action): void =>
    onChange(
      actions.map((a, j) => (j === i ? next : a)),
      'commands.editAction',
    )
  const move = (i: number, dir: -1 | 1): void => {
    const next = [...actions]
    const [item] = next.splice(i, 1)
    next.splice(i + dir, 0, item!)
    onChange(next, 'commands.moveAction')
  }

  return (
    <div className="actions-editor" data-testid="actions-editor">
      <FieldLabel text={label} help={help} />
      {actions.length === 0 && <small className="muted">{t('actions.none')}</small>}
      <ol className="action-list">
        {actions.map((action, i) => {
          const editor = editors.get(action.type)
          return (
            <li key={i} className="action-item" data-testid="action-item">
              <div className="action-head">
                <span className="action-number">{i + 1}.</span>
                <select
                  value={action.type}
                  onChange={(e) => replace(i, getActionType(e.target.value)!.create())}
                  data-testid={`action-type-${i}`}
                >
                  {types.map((type) => (
                    <option key={type} value={type}>
                      {t(getActionType(type)!.labelKey)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-button small"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  title={t('actions.up')}
                  aria-label={t('actions.up')}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-button small"
                  disabled={i === actions.length - 1}
                  onClick={() => move(i, 1)}
                  title={t('actions.down')}
                  aria-label={t('actions.down')}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-button small"
                  onClick={() =>
                    onChange(
                      actions.filter((_, j) => j !== i),
                      'commands.removeAction',
                    )
                  }
                  title={t('actions.remove')}
                  aria-label={t('actions.remove')}
                  data-testid={`action-remove-${i}`}
                >
                  ✕
                </button>
              </div>
              {editor && h(editor, { action, onChange: (a: Action) => replace(i, a), index: i })}
            </li>
          )
        })}
      </ol>
      <button
        type="button"
        className="btn small"
        onClick={() =>
          onChange([...actions, getActionType('change')!.create()], 'commands.addAction')
        }
        data-testid="add-action"
      >
        + {t('actions.add')}
      </button>
    </div>
  )
}
