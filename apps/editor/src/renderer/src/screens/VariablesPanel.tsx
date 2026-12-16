import {
  VARIABLE_TYPES,
  addVariable,
  coerceValue,
  createVariable,
  removeVariable,
  reservedNames,
  updateVariable,
  variableNameProblem,
  type Value,
  type Variable,
  type VariableChange,
  type VariableType,
  valueUsage,
} from '@pathwerk/core'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Help } from '../components/Help'
import { useGoToLocation, useLocationLabel } from '../components/locations'
import { Popover } from '../components/Popover'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Reiter „Variablen“: Werte, die sich im Spiel ändern (Geld, Ruf …). */
export function VariablesPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const variables = data.variables.variables

  function add(): void {
    if (!data) return
    // Freien Namen finden: wert1, wert2, …
    const base = t('variables.newName')
    let n = 1
    while (variableNameProblem(`${base}${n}`, variables, null, reservedNames(data))) n++
    execute(addVariable(data, createVariable(`${base}${n}`, 'number', 0)))
  }

  return (
    <div className="variables-panel" data-testid="variables-panel">
      <div className="variables-toolbar">
        <button
          type="button"
          className="btn primary small"
          onClick={add}
          data-testid="add-variable"
        >
          + {t('variables.add')}
        </button>
        <span className="muted small-text">{t('variables.intro')}</span>
      </div>
      {variables.length === 0 ? (
        <p className="muted media-empty">{t('variables.empty')}</p>
      ) : (
        <table className="variables-table">
          <thead>
            <tr>
              <th>
                {t('variables.name')} <Help text={t('help.variableName')} />
              </th>
              <th>
                {t('variables.type')} <Help text={t('help.variableType')} />
              </th>
              <th>
                {t('variables.initial')} <Help text={t('help.variableInitial')} />
              </th>
              <th>
                {t('variables.min')} <Help text={t('help.variableMinMax')} />
              </th>
              <th>{t('variables.max')}</th>
              <th>
                {t('variables.description')} <Help text={t('help.variableDescription')} />
              </th>
              <th>
                {t('variables.usage')} <Help text={t('help.variableUsage')} />
              </th>
              <th aria-label={t('variables.remove')} />
            </tr>
          </thead>
          <tbody>
            {variables.map((v) => (
              <VariableRow
                key={v.id}
                variable={v}
                onChange={(change) => execute(updateVariable(data, v.id, change))}
                onRemove={() => execute(removeVariable(data, v.id))}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function VariableRow({
  variable: v,
  onChange,
  onRemove,
}: {
  variable: Variable
  onChange: (change: VariableChange) => void
  onRemove: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const variables = data?.variables.variables ?? []
  const [nameError, setNameError] = useState<string | null>(null)

  function commitName(input: HTMLInputElement): void {
    const problem = variableNameProblem(
      input.value,
      variables,
      v.id,
      reservedNames(data ?? undefined),
    )
    if (problem) {
      setNameError(t(`variables.nameProblem.${problem}`))
      input.value = v.name
      return
    }
    setNameError(null)
    if (input.value.trim() !== v.name) onChange({ name: input.value })
  }

  const numberCell = (value: number | null, key: 'min' | 'max'): React.JSX.Element => (
    <input
      key={`${key}${value}`}
      type="number"
      defaultValue={value ?? ''}
      placeholder="–"
      disabled={v.type !== 'number'}
      onBlur={(e) => {
        const raw = e.currentTarget.value.trim()
        const next = raw === '' ? null : Number(raw)
        if (next !== value && (next === null || Number.isFinite(next))) onChange({ [key]: next })
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      data-testid={`variable-${key}`}
    />
  )

  return (
    <>
      <tr data-testid="variable-row">
        <td>
          <input
            key={`n${v.name}`}
            type="text"
            className={nameError ? 'invalid code' : 'code'}
            defaultValue={v.name}
            onBlur={(e) => commitName(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                e.currentTarget.value = v.name
                setNameError(null)
                e.currentTarget.blur()
              }
            }}
            data-testid="variable-name"
          />
        </td>
        <td>
          <select
            value={v.type}
            onChange={(e) => onChange({ type: e.target.value as VariableType })}
            data-testid="variable-type"
          >
            {VARIABLE_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`variables.types.${type}`)}
              </option>
            ))}
          </select>
        </td>
        <td>
          <InitialValueInput variable={v} onCommit={(initial) => onChange({ initial })} />
        </td>
        <td>{numberCell(v.min, 'min')}</td>
        <td>{numberCell(v.max, 'max')}</td>
        <td>
          <input
            key={`d${v.description}`}
            type="text"
            defaultValue={v.description}
            placeholder={t('variables.descriptionPlaceholder')}
            onBlur={(e) =>
              e.currentTarget.value !== v.description &&
              onChange({ description: e.currentTarget.value })
            }
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        </td>
        <td>
          <UsageButton name={v.name} />
        </td>
        <td>
          <button
            type="button"
            className="icon-button small"
            title={t('variables.remove')}
            aria-label={t('variables.remove')}
            onClick={onRemove}
            data-testid="remove-variable"
          >
            ✕
          </button>
        </td>
      </tr>
      {nameError && (
        <tr>
          <td colSpan={8}>
            <small className="message error small" data-testid="variable-error">
              {nameError}
            </small>
          </td>
        </tr>
      )}
    </>
  )
}

/** Startwert passend zur Art: Zahl, Text, Ja/Nein-Haken oder Liste (mit Komma getrennt). */
function InitialValueInput({
  variable: v,
  onCommit,
}: {
  variable: Variable
  onCommit: (value: Value) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  if (v.type === 'bool') {
    return (
      <label className="check">
        <input
          type="checkbox"
          checked={v.initial === true}
          onChange={(e) => onCommit(e.target.checked)}
          data-testid="variable-initial"
        />
        {v.initial === true ? t('variables.yes') : t('variables.no')}
      </label>
    )
  }
  const shown = Array.isArray(v.initial) ? v.initial.join(', ') : String(v.initial)
  return (
    <input
      key={`i${shown}`}
      type={v.type === 'number' ? 'number' : 'text'}
      defaultValue={shown}
      placeholder={v.type === 'list' ? t('variables.listPlaceholder') : undefined}
      onBlur={(e) => {
        const raw = e.currentTarget.value
        const value =
          v.type === 'list'
            ? raw
                .split(',')
                .map((s) => s.trim())
                .filter((s) => s !== '')
            : coerceValue(raw, v.type)
        if (JSON.stringify(value) !== JSON.stringify(v.initial)) onCommit(value)
        else e.currentTarget.value = shown
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      data-testid="variable-initial"
    />
  )
}

/**
 * „Wo wird dieser Wert benutzt?“ – Zähler mit Liste aller Stellen. Solange die Liste offen ist,
 * leuchten im Ablauf alle Seiten und Logik-Kästen auf, die den Wert benutzen.
 */
function UsageButton({ name }: { name: string }): React.JSX.Element | null {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const setHighlight = useEditorUi((s) => s.setHighlightName)
  const goTo = useGoToLocation()
  const label = useLocationLabel()
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const uses = useMemo(() => (data ? valueUsage(data, name) : []), [data, name])
  if (!data) return null
  const reads = uses.filter((u) => u.access === 'read').length
  const writes = uses.length - reads
  const close = (): void => {
    setOpen(false)
    setHighlight(null)
  }

  return (
    <>
      <button
        type="button"
        ref={anchor}
        className={uses.length === 0 ? 'usage-button unused' : 'usage-button'}
        onClick={() => {
          if (open) return close()
          setOpen(true)
          setHighlight(name)
        }}
        title={t('help.variableUsage')}
        data-testid="variable-usage"
      >
        {uses.length === 0 ? t('variables.unused') : t('variables.usageCount', { reads, writes })}
      </button>
      {open && (
        <Popover anchor={anchor} onClose={close} width={360} testId="usage-popover">
          <strong>{t('variables.usageTitle', { name })}</strong>
          {uses.length === 0 && <p className="muted small-text">{t('variables.unusedHint')}</p>}
          <ul className="usage-list">
            {uses.map((u, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="menu-item usage-item"
                  onClick={() => {
                    goTo(u.location)
                    close()
                  }}
                  data-testid="usage-item"
                >
                  <span className={`usage-badge ${u.access}`}>
                    {u.access === 'write' ? t('variables.writes') : t('variables.reads')}
                  </span>
                  <span>
                    {label(u.location)}
                    <code>{u.src}</code>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Popover>
      )}
    </>
  )
}
