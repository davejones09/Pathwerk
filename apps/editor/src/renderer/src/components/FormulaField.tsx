import {
  checkFormula,
  completionsAt,
  isLanguage,
  knownNames,
  type Completion,
  type FormulaKind,
} from '@pathwerk/core'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'
import { FieldLabel } from './Help'

/**
 * Eingabefeld für Formeln: prüft beim Tippen (rot + verständliche Meldung) und schlägt
 * Namen vor (Pfeiltasten + Enter/Tab). Gespeichert wird beim Verlassen oder mit Enter.
 */
export function FormulaField({
  label,
  help,
  value,
  kind,
  onCommit,
  placeholder,
  testId,
}: {
  label?: string
  help?: string
  value: string
  kind: Exclude<FormulaKind, 'template'>
  onCommit: (value: string) => void
  placeholder?: string
  testId?: string
}): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const data = useProject((s) => s.data)
  const names = useMemo(() => (data ? knownNames(data) : []), [data])
  const [draft, setDraft] = useState<string | null>(null)
  const [cursor, setCursor] = useState(0)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const text = draft ?? value
  const language = isLanguage(i18n.language) ? i18n.language : 'de'
  const problem = text.trim() === '' ? null : checkFormula(text, kind, names, language)
  const completion = open ? completionsAt(text, cursor, names) : null
  const items = completion?.items ?? []

  function commit(): void {
    setOpen(false)
    if (draft !== null && draft !== value) onCommit(draft.trim())
    setDraft(null)
  }

  const pendingCursor = useRef<number | null>(null)

  function accept(item: Completion): void {
    if (!completion) return
    const suffix = item.kind === 'function' ? '(' : ''
    const next = text.slice(0, completion.from) + item.label + suffix + text.slice(completion.to)
    const pos = completion.from + item.label.length + suffix.length
    // Cursor gleich nach dem Neuzeichnen setzen (nicht erst im nächsten Bild) – sonst landen
    // schnell weitergetippte Zeichen hinter dem Cursor
    pendingCursor.current = pos
    setDraft(next)
    setOpen(false)
  }

  useLayoutEffect(() => {
    const pos = pendingCursor.current
    if (pos === null) return
    pendingCursor.current = null
    input.current?.setSelectionRange(pos, pos)
    setCursor(pos)
  }, [draft])

  return (
    <div className="field formula-field">
      {label && <FieldLabel text={label} help={help} />}
      <div className="formula-input">
        <input
          ref={input}
          type="text"
          className={problem ? 'code invalid' : 'code'}
          value={text}
          placeholder={
            placeholder ??
            t(kind === 'action' ? 'formula.actionPlaceholder' : 'formula.conditionPlaceholder')
          }
          spellCheck={false}
          autoComplete="off"
          data-testid={testId}
          aria-invalid={problem ? true : undefined}
          onChange={(e) => {
            setDraft(e.target.value)
            setCursor(e.target.selectionStart ?? e.target.value.length)
            setOpen(true)
            setActive(0)
          }}
          onClick={(e) => setCursor(e.currentTarget.selectionStart ?? 0)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (open && items.length > 0) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const step = e.key === 'ArrowDown' ? 1 : -1
                setActive((a) => (a + step + items.length) % items.length)
                return
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault()
                accept(items[active] ?? items[0]!)
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setOpen(false)
                return
              }
            }
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.stopPropagation()
              setDraft(null)
              setOpen(false)
              e.currentTarget.blur()
            }
          }}
        />
        {open && items.length > 0 && (
          <ul className="formula-suggestions" role="listbox" data-testid="formula-suggestions">
            {items.map((item, i) => (
              <li
                key={`${item.kind}:${item.label}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'active' : undefined}
                // mousedown statt click: sonst verliert das Feld vorher den Fokus und speichert
                onMouseDown={(e) => {
                  e.preventDefault()
                  accept(item)
                }}
              >
                <span className="code">{item.label}</span>
                <small className="muted">{t(`formula.kind.${item.kind}`)}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      {problem && (
        <small className="message error small formula-problem" data-testid="formula-problem">
          {problem.message}
        </small>
      )}
    </div>
  )
}

/** Prüfstein: zeigt unter Text-Feldern sofort, wenn ein `{…}` nicht lesbar ist */
export function TemplateProblem({ text }: { text: string }): React.JSX.Element | null {
  const { i18n } = useTranslation()
  const data = useProject((s) => s.data)
  const names = useMemo(() => (data ? knownNames(data) : []), [data])
  if (!text.includes('{')) return null
  const language = isLanguage(i18n.language) ? i18n.language : 'de'
  const problem = checkFormula(text, 'template', names, language)
  if (!problem) return null
  return (
    <small className="message error small formula-problem" data-testid="template-problem">
      ⚠ {problem.message}
    </small>
  )
}
