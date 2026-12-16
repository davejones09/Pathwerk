import {
  TIME_DAY,
  TIME_SLOT,
  fitValue,
  formatClock,
  parseClock,
  readTime,
  resolveText,
  type GameState,
  type ProjectData,
  type Value,
  type Variable,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'

export const DEBUG_WIDTH = 300

/**
 * Debug-Leiste im Test-Fenster: alle Werte live sehen und zum Ausprobieren ändern
 * (z. B. Geld hochsetzen, um den Shop zu testen). Ändert nur den laufenden Test, nie das Projekt.
 */
export function DebugPanel({
  data,
  state,
  onChange,
}: {
  data: ProjectData
  state: GameState
  onChange: (state: GameState) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const settings = data.calendar.settings
  const time = readTime(state.values, settings)
  const setValue = (id: string, value: Value): void =>
    onChange({ ...state, values: { ...state.values, [id]: value } })
  const pageName = (id: string): string => data.pages.find((p) => p.id === id)?.name ?? '?'
  const fired = state.firedRules ?? []

  return (
    <aside className="debug-panel" style={{ width: DEBUG_WIDTH }} data-testid="debug-panel">
      <h3>🐞 {t('debug.title')}</h3>
      <p className="muted small-text">{t('debug.hint')}</p>

      <section>
        <h4>{t('debug.variables')}</h4>
        {data.variables.variables.length === 0 && (
          <p className="muted small-text">{t('debug.noVariables')}</p>
        )}
        {data.variables.variables.map((v) => (
          <VariableValue
            key={v.id}
            variable={v}
            value={state.values[v.id] ?? v.initial}
            onCommit={(value) => setValue(v.id, fitValue(v, value))}
          />
        ))}
      </section>

      {settings.enabled && (
        <section>
          <h4>{t('debug.time')}</h4>
          <label className="debug-row">
            <code>tag</code>
            <input
              key={`d${time.day}`}
              type="number"
              min={1}
              defaultValue={time.day + 1}
              onBlur={(e) => {
                const n = Math.max(1, Math.round(Number(e.currentTarget.value) || 1))
                setValue(TIME_DAY, n - 1)
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              data-testid="debug-day"
            />
          </label>
          {settings.unit === 'dayparts' && (
            <label className="debug-row">
              <code>tageszeit</code>
              <select
                value={time.slot}
                onChange={(e) => setValue(TIME_SLOT, Number(e.target.value))}
              >
                {settings.dayparts.map((p, i) => (
                  <option key={i} value={i}>
                    {resolveText(p, data.project.mainLanguage, data.project.mainLanguage)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {settings.unit === 'clock' && (
            <label className="debug-row">
              <code>uhrzeit</code>
              <input
                key={`c${time.slot}`}
                defaultValue={formatClock(time.slot)}
                onBlur={(e) => {
                  const m = parseClock(e.currentTarget.value)
                  if (m !== null) setValue(TIME_SLOT, m)
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
          )}
          <small className="muted">{t('debug.timeHint')}</small>
        </section>
      )}

      {data.rules.some((r) => r.once) && (
        <section>
          <h4>{t('debug.onceRules')}</h4>
          {fired.length === 0 ? (
            <p className="muted small-text">{t('debug.noneFired')}</p>
          ) : (
            <>
              <ul className="debug-list">
                {fired.map((id) => (
                  <li key={id}>✓ {data.rules.find((r) => r.id === id)?.name ?? '?'}</li>
                ))}
              </ul>
              <button
                type="button"
                className="btn small"
                onClick={() => onChange({ ...state, firedRules: [] })}
              >
                {t('debug.resetOnce')}
              </button>
            </>
          )}
        </section>
      )}

      <section>
        <h4>{t('debug.history')}</h4>
        {state.history.length === 0 ? (
          <p className="muted small-text">{t('debug.noHistory')}</p>
        ) : (
          <ol className="debug-list" data-testid="debug-history">
            {state.history.map((id, i) => (
              <li key={i}>{pageName(id)}</li>
            ))}
          </ol>
        )}
      </section>
    </aside>
  )
}

function VariableValue({
  variable: v,
  value,
  onCommit,
}: {
  variable: Variable
  value: Value
  onCommit: (value: Value) => void
}): React.JSX.Element {
  if (v.type === 'bool')
    return (
      <label className="debug-row">
        <code>{v.name}</code>
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onCommit(e.target.checked)}
          data-testid={`debug-value-${v.name}`}
        />
      </label>
    )
  const text = Array.isArray(value) ? value.join(', ') : String(value)
  return (
    <label className="debug-row">
      <code>{v.name}</code>
      <input
        key={text}
        type={v.type === 'number' ? 'number' : 'text'}
        defaultValue={text}
        onBlur={(e) => {
          const raw = e.currentTarget.value
          if (raw === text) return
          onCommit(
            v.type === 'number'
              ? Number(raw.replace(',', '.'))
              : v.type === 'list'
                ? raw
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                : raw,
          )
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        data-testid={`debug-value-${v.name}`}
      />
    </label>
  )
}
