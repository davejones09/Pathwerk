import {
  addColorTo,
  alphaOf,
  baseColor,
  changeColorLibrary,
  isHexColor,
  withAlpha,
  type ColorLibrary,
} from '@pathwerk/core'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useColors } from '../store/colors'
import { useProject } from '../store/project'
import { Help } from './Help'
import { Popover } from './Popover'

/** Kleines Farbkästchen; durchsichtige Farben zeigen das Schachbrett dahinter. */
export function Swatch({
  color,
  title,
  onClick,
  testId,
}: {
  color: string
  title?: string
  onClick?: () => void
  testId?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="swatch"
      title={title ?? color}
      onClick={onClick}
      data-testid={testId}
    >
      <span style={{ background: color }} />
    </button>
  )
}

/** Alle Bibliotheken: erst die des Projekts, dann die für alle Projekte. */
function useAllLibraries(): { lib: ColorLibrary; scope: 'project' | 'global' }[] {
  const projectLibs = useProject((s) => s.data?.colors.libraries ?? [])
  const globalLibs = useColors((s) => s.globalLibraries)
  return [
    ...projectLibs.map((lib) => ({ lib, scope: 'project' as const })),
    ...globalLibs.map((lib) => ({ lib, scope: 'global' as const })),
  ]
}

/**
 * Farbfeld: Farbwähler, Farbcode, optional Deckkraft in %, darunter die 10 zuletzt benutzten Farben
 * und ein Knopf für die Farbbibliotheken.
 */
export function ColorField({
  label,
  help,
  value,
  onCommit,
  alpha = false,
}: {
  label: string
  help?: string
  value: string
  onCommit: (value: string) => void
  /** Deckkraft-Regler anzeigen (z. B. für Hintergründe) */
  alpha?: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  const picker = useRef<HTMLInputElement>(null)
  const libButton = useRef<HTMLButtonElement>(null)
  const [libOpen, setLibOpen] = useState(false)
  const recent = useColors((s) => s.recent)
  const pushRecent = useColors((s) => s.pushRecent)
  const changeGlobal = useColors((s) => s.changeGlobal)
  const { data, execute } = useProject()
  const libraries = useAllLibraries()
  const latest = useRef({ value, onCommit, alpha })
  useEffect(() => {
    latest.current = { value, onCommit, alpha }
  })

  const currentAlpha = alphaOf(value)

  function commit(next: string): void {
    const v = next.toLowerCase()
    if (v === value.toLowerCase()) return
    onCommit(v)
    pushRecent(v)
  }

  // Der Farbwähler meldet beim Ziehen viele Werte („input“) – übernommen wird erst beim Schließen („change“).
  // Die eingestellte Deckkraft bleibt dabei erhalten.
  useEffect(() => {
    const el = picker.current
    if (!el) return
    const onChange = (): void => {
      const { value: v, onCommit: c, alpha: a } = latest.current
      const next = a ? withAlpha(el.value, alphaOf(v)) : el.value
      if (next.toLowerCase() !== v.toLowerCase()) {
        c(next.toLowerCase())
        useColors.getState().pushRecent(next.toLowerCase())
      }
    }
    el.addEventListener('change', onChange)
    return () => el.removeEventListener('change', onChange)
  }, [value])

  function addToLibrary(lib: ColorLibrary, scope: 'project' | 'global'): void {
    if (scope === 'global') changeGlobal(lib.id, (l) => addColorTo(l, value))
    else if (data)
      execute(
        changeColorLibrary(data, lib.id, (l) => addColorTo(l, value), 'commands.addColorToLibrary'),
      )
  }

  return (
    <div className="field color-field">
      {label && (
        <span className="field-label">
          {label}
          {help && <Help text={help} />}
        </span>
      )}
      <div className="color-row">
        <input
          ref={picker}
          key={`c${value}`}
          type="color"
          defaultValue={baseColor(value)}
          aria-label={label}
        />
        <input
          key={`t${value}`}
          type="text"
          className="hex"
          defaultValue={value}
          onBlur={(e) => {
            const v = e.target.value.trim().toLowerCase()
            if (isHexColor(v)) commit(alpha ? v : baseColor(v))
            else e.target.value = value
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {alpha && (
          <label className="alpha" title={t('colors.alphaTitle')}>
            <input
              key={`a${value}`}
              type="number"
              min={0}
              max={100}
              step={5}
              defaultValue={Math.round(currentAlpha * 100)}
              data-testid="color-alpha"
              onBlur={(e) => {
                const n = Number(e.target.value)
                if (!Number.isFinite(n)) return
                commit(withAlpha(value, Math.max(0, Math.min(100, n)) / 100))
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <small>%</small>
          </label>
        )}
        <button
          ref={libButton}
          type="button"
          className="icon-button small library-button"
          title={t('colors.libraries')}
          aria-label={t('colors.libraries')}
          onClick={() => setLibOpen((v) => !v)}
          data-testid="open-color-libraries"
        >
          ▦
        </button>
      </div>
      {alpha && <small className="muted">{t('colors.alphaHint')}</small>}
      {recent.length > 0 && (
        <div className="swatches" aria-label={t('colors.recent')} data-testid="recent-colors">
          {recent.map((c) => (
            <Swatch key={c} color={c} onClick={() => commit(alpha ? c : baseColor(c))} />
          ))}
        </div>
      )}
      {libOpen && (
        <Popover
          anchor={libButton}
          onClose={() => setLibOpen(false)}
          width={300}
          testId="color-library-popover"
        >
          {libraries.length === 0 && <p className="muted small-text">{t('colors.noLibraries')}</p>}
          {libraries.map(({ lib, scope }) => (
            <div key={lib.id} className="library-block">
              <div className="library-head">
                <strong>{lib.name}</strong>
                <small className="muted">
                  {t(scope === 'global' ? 'colors.scopeGlobal' : 'colors.scopeProject')}
                </small>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => addToLibrary(lib, scope)}
                  data-testid="add-current-color"
                >
                  {t('colors.addCurrent')}
                </button>
              </div>
              <div className="swatches">
                {lib.colors.length === 0 && (
                  <small className="muted">{t('colors.emptyLibrary')}</small>
                )}
                {lib.colors.map((c) => (
                  <Swatch
                    key={c.id}
                    color={c.value}
                    title={c.name ? `${c.name} (${c.value})` : c.value}
                    onClick={() => {
                      commit(alpha ? c.value : baseColor(c.value))
                      setLibOpen(false)
                    }}
                    testId="library-color"
                  />
                ))}
              </div>
            </div>
          ))}
          <small className="muted small-text">{t('colors.manageHint')}</small>
        </Popover>
      )}
    </div>
  )
}
