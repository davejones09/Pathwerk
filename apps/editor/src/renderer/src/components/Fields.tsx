import { type ReactNode } from 'react'
import { Help } from './Help'

/** Eingabefelder, die erst beim Verlassen (oder Enter) übernehmen – ein Rückgängig-Schritt pro Änderung. */

export function NumberField({
  label,
  help,
  value,
  onCommit,
  step = 1,
  min,
  max,
  suffix,
  testId,
}: {
  help?: string
  label: string
  value: number
  onCommit: (value: number) => void
  step?: number
  min?: number
  max?: number
  suffix?: string
  testId?: string
}): React.JSX.Element {
  return (
    <label className="field number">
      <span className="field-label">
        {label}
        {help && <Help text={help} />}
      </span>
      <div className="with-suffix">
        <input
          key={value}
          type="number"
          defaultValue={Number.isInteger(value) ? value : Number(value.toFixed(2))}
          step={step}
          min={min}
          max={max}
          data-testid={testId}
          onBlur={(e) => {
            const n = Number(e.target.value)
            if (e.target.value === '' || !Number.isFinite(n)) {
              e.target.value = String(value)
              return
            }
            const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))
            if (clamped !== value) onCommit(clamped)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        {suffix && <small>{suffix}</small>}
      </div>
    </label>
  )
}

export function TextField({
  label,
  help,
  value,
  onCommit,
  multiline = false,
  list,
  placeholder,
  testId,
}: {
  help?: string
  label: ReactNode
  value: string
  onCommit: (value: string) => void
  multiline?: boolean
  list?: string
  placeholder?: string
  testId?: string
}): React.JSX.Element {
  const common = {
    key: value,
    defaultValue: value,
    placeholder,
    'data-testid': testId,
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.target.value !== value) onCommit(e.target.value)
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Escape') {
        e.currentTarget.value = value
        e.currentTarget.blur()
      }
      if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) e.currentTarget.blur()
    },
  }
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {help && <Help text={help} />}
      </span>
      {multiline ? (
        <textarea rows={3} {...common} />
      ) : (
        <input type="text" list={list} {...common} />
      )}
    </label>
  )
}

export { ColorField } from './ColorField'

export function Toggles<T extends string>({
  label,
  help,
  options,
  value,
  onChange,
}: {
  help?: string
  label: string
  options: { value: T; label: string; title?: string }[]
  value: T | T[]
  onChange: (value: T) => void
}): React.JSX.Element {
  const active = (v: T): boolean => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className="field">
      <span className="field-label">
        {label}
        {help && <Help text={help} />}
      </span>
      <div className="segmented small fill" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={active(o.value)}
            title={o.title}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Row({ children }: { children: ReactNode }): React.JSX.Element {
  return <div className="field-row tight">{children}</div>
}
