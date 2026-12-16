import {
  addCalendarEvent,
  calendarValueNames,
  createCalendarEvent,
  DATE_FORMAT_PRESETS,
  dayInfo,
  formatClock,
  formatGameDate,
  isLanguage,
  parseClock,
  removeCalendarEvent,
  resolveText,
  startTime,
  updateCalendarEvent,
  updateCalendarSettings,
  weekdayName,
  type Action,
  type CalendarEvent,
  type SimpleDate,
  type CalendarSettings,
  type Id,
  type Language,
  type Recurrence,
  type TimeAction,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActionsEditor, registerActionEditor } from '../components/ActionsEditor'
import { NumberField, Row, TextField, Toggles } from '../components/Fields'
import { FieldLabel, Help } from '../components/Help'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

function useUiLanguage(): Language {
  const { i18n } = useTranslation()
  return isLanguage(i18n.language) ? i18n.language : 'de'
}

/** Uhrzeit-Feld „08:30“ – gespeichert als Minuten */
function ClockField({
  label,
  help,
  value,
  onCommit,
  testId,
}: {
  label: string
  help?: string
  value: number
  onCommit: (minute: number) => void
  testId?: string
}): React.JSX.Element {
  return (
    <label className="field">
      <FieldLabel text={label} help={help} />
      <input
        key={value}
        type="time"
        defaultValue={formatClock(value)}
        onBlur={(e) => {
          const m = parseClock(e.currentTarget.value)
          if (m !== null && m !== value) onCommit(m)
        }}
        data-testid={testId}
      />
    </label>
  )
}

function daypartName(settings: CalendarSettings, index: number, lang: Language): string {
  return resolveText(settings.dayparts[index] ?? {}, lang) || `${index + 1}`
}

/** Wochentag + Datum, ohne den Wochentag doppelt zu zeigen, wenn das Format ihn schon enthält */
export function clockLabel(
  settings: CalendarSettings,
  info: ReturnType<typeof dayInfo>,
  lang: Language,
): string {
  const date = formatGameDate(info, settings, lang)
  return /W/.test(settings.dateFormat) ? date : `${weekdayName(info.weekday, lang, true)}, ${date}`
}

/** Datumsformat: Vorschläge zum Anklicken oder eigenes Muster, mit Vorschau */
function DateFormatField({
  settings,
  onCommit,
}: {
  settings: CalendarSettings
  onCommit: (format: string) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const main = useProject((st) => st.project?.mainLanguage ?? 'de')
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? settings.dateFormat
  const info = dayInfo(settings, 0)
  const isPreset = (DATE_FORMAT_PRESETS as readonly string[]).includes(settings.dateFormat)
  return (
    <div className="field">
      <FieldLabel text={t('calendar.dateFormat')} help={t('help.dateFormat')} />
      <select
        value={isPreset ? settings.dateFormat : ''}
        onChange={(e) => e.target.value && onCommit(e.target.value)}
        data-testid="date-format-preset"
      >
        {DATE_FORMAT_PRESETS.map((f) => (
          <option key={f} value={f}>
            {formatGameDate(info, { ...settings, dateFormat: f }, main)}
          </option>
        ))}
        <option value="">{t('calendar.dateFormatCustom')}</option>
      </select>
      <input
        type="text"
        className="code"
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== null && draft.trim() !== '' && draft !== settings.dateFormat)
            onCommit(draft.trim())
          setDraft(null)
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        data-testid="date-format"
      />
      <small className="muted">
        {t('calendar.dateFormatPreview')}:{' '}
        <strong data-testid="date-format-preview">
          {formatGameDate(info, { ...settings, dateFormat: value }, main)}
        </strong>
      </small>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Einstellungen (rechts im Reiter „Projekt“)
// ---------------------------------------------------------------------------

export function CalendarSettingsSection(): React.JSX.Element | null {
  const { t } = useTranslation()
  const lang = useUiLanguage()
  const { data, execute } = useProject()
  if (!data) return null
  const s = data.calendar.settings
  const main = data.project.mainLanguage
  const set = (change: Partial<CalendarSettings>): void =>
    execute(updateCalendarSettings(data, change))

  // Variablen, die genauso heißen wie fertige Kalender-Werte
  const clashes = s.enabled
    ? data.variables.variables.filter((v) =>
        calendarValueNames(s).some((n) => n.toLowerCase() === v.name.toLowerCase()),
      )
    : []
  const start = startTime(s)
  const info = dayInfo(s, 0)

  return (
    <div className="form compact calendar-settings" data-testid="calendar-settings">
      <h3>
        {t('calendar.title')} <Help text={t('help.calendar')} />
      </h3>
      <label className="check">
        <input
          type="checkbox"
          checked={s.enabled}
          onChange={(e) => set({ enabled: e.target.checked })}
          data-testid="calendar-enabled"
        />
        {t('calendar.enabled')}
      </label>
      {s.enabled && (
        <>
          <Toggles<CalendarSettings['unit']>
            label={t('calendar.unit')}
            help={t('help.calendarUnit')}
            value={s.unit}
            options={[
              { value: 'days', label: t('calendar.units.days') },
              { value: 'dayparts', label: t('calendar.units.dayparts') },
              { value: 'clock', label: t('calendar.units.clock') },
            ]}
            onChange={(unit) => set({ unit })}
          />
          {s.unit === 'dayparts' && (
            <div className="field">
              <FieldLabel text={t('calendar.dayparts')} help={t('help.dayparts')} />
              <ol className="daypart-list">
                {s.dayparts.map((part, i) => (
                  <li key={i}>
                    <input
                      key={`${i}${part[main] ?? ''}`}
                      type="text"
                      defaultValue={part[main] ?? ''}
                      onBlur={(e) => {
                        if (e.currentTarget.value === (part[main] ?? '')) return
                        const dayparts = s.dayparts.map((p, j) =>
                          j === i ? { ...p, [main]: e.currentTarget.value } : p,
                        )
                        set({ dayparts })
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      data-testid={`daypart-${i}`}
                    />
                    <button
                      type="button"
                      className="icon-button small"
                      disabled={s.dayparts.length <= 1}
                      onClick={() => set({ dayparts: s.dayparts.filter((_, j) => j !== i) })}
                      aria-label={t('calendar.removeDaypart')}
                      title={t('calendar.removeDaypart')}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="btn small"
                onClick={() =>
                  set({
                    dayparts: [
                      ...s.dayparts,
                      { [main]: `${t('calendar.newDaypart')} ${s.dayparts.length + 1}` },
                    ],
                  })
                }
                data-testid="add-daypart"
              >
                + {t('calendar.addDaypart')}
              </button>
              <label className="field">
                <FieldLabel text={t('calendar.startPart')} />
                <select
                  value={s.startPart}
                  onChange={(e) => set({ startPart: Number(e.target.value) })}
                >
                  {s.dayparts.map((_, i) => (
                    <option key={i} value={i}>
                      {daypartName(s, i, main)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {s.unit === 'clock' && (
            <Row>
              <ClockField
                label={t('calendar.startClock')}
                help={t('help.startClock')}
                value={s.startMinute}
                onCommit={(startMinute) => set({ startMinute })}
              />
              <ClockField
                label={t('calendar.dayStart')}
                help={t('help.dayStart')}
                value={s.dayStartMinute}
                onCommit={(dayStartMinute) => set({ dayStartMinute })}
              />
            </Row>
          )}
          <Toggles<CalendarSettings['calendar']>
            label={t('calendar.kind')}
            help={t('help.calendarKind')}
            value={s.calendar}
            options={[
              { value: 'real', label: t('calendar.kinds.real') },
              { value: 'simple', label: t('calendar.kinds.simple') },
            ]}
            onChange={(calendar) => set({ calendar })}
          />
          {s.calendar === 'real' ? (
            <label className="field">
              <FieldLabel text={t('calendar.startDate')} help={t('help.startDate')} />
              <StartDateInput value={s.startDate} onCommit={(startDate) => set({ startDate })} />
            </label>
          ) : (
            <>
              <Row>
                <NumberField
                  label={t('calendar.daysPerMonth')}
                  value={s.daysPerMonth}
                  min={1}
                  max={99}
                  onCommit={(daysPerMonth) => set({ daysPerMonth })}
                />
                <NumberField
                  label={t('calendar.monthsPerYear')}
                  value={s.monthsPerYear}
                  min={1}
                  max={99}
                  onCommit={(monthsPerYear) => set({ monthsPerYear })}
                />
              </Row>
              <Row>
                <NumberField
                  label={t('calendar.startDay')}
                  value={s.startDate.day}
                  min={1}
                  max={s.daysPerMonth}
                  onCommit={(day) => set({ startDate: { ...s.startDate, day } })}
                />
                <NumberField
                  label={t('calendar.startMonth')}
                  value={s.startDate.month}
                  min={1}
                  max={s.monthsPerYear}
                  onCommit={(month) => set({ startDate: { ...s.startDate, month } })}
                />
                <NumberField
                  label={t('calendar.startYear')}
                  value={s.startDate.year}
                  onCommit={(year) => set({ startDate: { ...s.startDate, year } })}
                />
              </Row>
              <label className="field">
                <FieldLabel text={t('calendar.startWeekday')} />
                <select
                  value={s.startWeekday}
                  onChange={(e) => set({ startWeekday: Number(e.target.value) })}
                >
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>
                      {weekdayName(d, lang)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <DateFormatField settings={s} onCommit={(dateFormat) => set({ dateFormat })} />
          <p className="small-text calendar-preview" data-testid="calendar-preview">
            {t('calendar.preview')}: <strong>{clockLabel(s, info, main)}</strong>
            {s.unit === 'dayparts' && ` · ${daypartName(s, start.slot, main)}`}
            {s.unit === 'clock' && ` · ${formatClock(start.slot)}`}
          </p>
          <p className="small-text muted">
            {t('calendar.valuesHint')}{' '}
            <span className="code">
              {calendarValueNames(s)
                .filter((_, i) => i % 2 === 0)
                .join(', ')}
            </span>
          </p>
          {clashes.length > 0 && (
            <p className="message warning small">
              {t('calendar.clash', { names: clashes.map((v) => v.name).join(', ') })}
            </p>
          )}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Aktion „Zeit vorspulen“
// ---------------------------------------------------------------------------

function TimeActionEditor({
  action,
  onChange,
  index,
}: {
  action: Action
  onChange: (a: Action) => void
  index: number
}): React.JSX.Element {
  const { t } = useTranslation()
  const settings = useProject((s) => s.data?.calendar.settings)
  const main = useProject((s) => s.project?.mainLanguage ?? 'de')
  const a = action as TimeAction
  if (!settings?.enabled) {
    return <small className="message warning small">{t('calendar.disabledHint')}</small>
  }
  const units: TimeAction['unit'][] =
    settings.unit === 'clock'
      ? ['minutes', 'hours', 'days', 'weeks']
      : settings.unit === 'dayparts'
        ? ['parts', 'days', 'weeks']
        : ['days', 'weeks']
  return (
    <div className="time-action" data-testid={`time-action-${index}`}>
      <select
        value={a.mode}
        onChange={(e) => onChange({ ...a, mode: e.target.value as TimeAction['mode'] })}
        data-testid={`time-mode-${index}`}
      >
        <option value="nextDay">{t('timeAction.nextDay')}</option>
        <option value="advance">{t('timeAction.advance')}</option>
        {settings.unit !== 'days' && <option value="until">{t('timeAction.until')}</option>}
      </select>
      {a.mode === 'advance' && (
        <span className="time-advance">
          <input
            key={a.amount}
            type="number"
            min={1}
            defaultValue={a.amount}
            onBlur={(e) => {
              const n = Math.max(1, Math.round(Number(e.currentTarget.value) || 1))
              if (n !== a.amount) onChange({ ...a, amount: n })
            }}
            data-testid={`time-amount-${index}`}
          />
          <select
            value={units.includes(a.unit) ? a.unit : units[0]}
            onChange={(e) => onChange({ ...a, unit: e.target.value as TimeAction['unit'] })}
            data-testid={`time-unit-${index}`}
          >
            {units.map((u) => (
              <option key={u} value={u}>
                {t(`timeAction.units.${u}`)}
              </option>
            ))}
          </select>
        </span>
      )}
      {a.mode === 'until' && settings.unit === 'dayparts' && (
        <select
          value={a.target}
          onChange={(e) => onChange({ ...a, target: Number(e.target.value) })}
          data-testid={`time-target-${index}`}
        >
          {settings.dayparts.map((_, i) => (
            <option key={i} value={i}>
              {daypartName(settings, i, main)}
            </option>
          ))}
        </select>
      )}
      {a.mode === 'until' && settings.unit === 'clock' && (
        <input
          key={a.target}
          type="time"
          defaultValue={formatClock(a.target)}
          onBlur={(e) => {
            const m = parseClock(e.currentTarget.value)
            if (m !== null && m !== a.target) onChange({ ...a, target: m })
          }}
        />
      )}
    </div>
  )
}

registerActionEditor('time', TimeActionEditor)

// ---------------------------------------------------------------------------
// Reiter „Kalender“ unten: wiederkehrende Ereignisse
// ---------------------------------------------------------------------------

/** Kurze Beschreibung, z. B. „Jeden Montag · Abend“ */
function useEventSummary(): (event: CalendarEvent) => string {
  const { t } = useTranslation()
  const lang = useUiLanguage()
  const settings = useProject((s) => s.data?.calendar.settings)
  const main = useProject((s) => s.project?.mainLanguage ?? 'de')
  return (event) => {
    const r = event.when
    let text: string
    switch (r.kind) {
      case 'daily':
        text = t('events.summary.daily')
        break
      case 'weekly':
        text = t('events.summary.weekly', {
          days: r.weekdays.map((d) => weekdayName(d, lang)).join(', ') || '–',
        })
        break
      case 'interval':
        text = t(`events.summary.interval_${r.unit}`, { count: r.every, first: r.firstDay })
        break
      case 'monthly':
        text = t('events.summary.monthly', { day: r.day })
        break
      case 'yearly':
        text = t('events.summary.yearly', { day: r.day, month: r.month })
        break
      case 'once':
        text = t('events.summary.once', { day: r.day })
        break
    }
    if (settings && event.at !== null) {
      text +=
        settings.unit === 'clock'
          ? ` · ${formatClock(event.at)}`
          : settings.unit === 'dayparts'
            ? ` · ${daypartName(settings, event.at, main)}`
            : ''
    }
    return text
  }
}

export function EventsPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const [picked, setPicked] = useState<Id | null>(null)
  const focus = useEditorUi((s) => s.focus)
  const setFocus = useEditorUi((s) => s.setFocus)
  const summary = useEventSummary()
  if (!data) return null
  const { settings, events } = data.calendar
  // Aus der Übersicht oder „Prüfen“ angesprungen? Dann dieses Ereignis zeigen
  const selected = focus?.kind === 'event' ? focus.id : picked
  const setSelected = (id: Id): void => {
    setFocus(null)
    setPicked(id)
  }

  if (!settings.enabled) {
    return (
      <div className="events-panel off" data-testid="events-panel">
        <p className="muted">{t('events.calendarOff')}</p>
        <button
          type="button"
          className="btn primary small"
          onClick={() => execute(updateCalendarSettings(data, { enabled: true }))}
          data-testid="enable-calendar"
        >
          {t('events.enableCalendar')}
        </button>
      </div>
    )
  }

  const current = events.find((e) => e.id === selected) ?? events[0] ?? null

  function add(): void {
    if (!data) return
    const event = createCalendarEvent(`${t('events.newName')} ${events.length + 1}`)
    execute(addCalendarEvent(data, event))
    setSelected(event.id)
  }

  return (
    <div className="events-panel" data-testid="events-panel">
      <div className="events-list">
        <button type="button" className="btn primary small" onClick={add} data-testid="add-event">
          + {t('events.add')}
        </button>
        {events.length === 0 && <p className="muted small-text">{t('events.empty')}</p>}
        <ul>
          {events.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                className={e.id === current?.id ? 'event-item active' : 'event-item'}
                onClick={() => setSelected(e.id)}
                data-testid="event-item"
              >
                <strong className={e.enabled ? undefined : 'muted'}>{e.name}</strong>
                <small className="muted">{summary(e)}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {current && <EventEditor key={current.id} event={current} />}
    </div>
  )
}

function EventEditor({ event }: { event: CalendarEvent }): React.JSX.Element | null {
  const { t } = useTranslation()
  const lang = useUiLanguage()
  const { data, execute } = useProject()
  if (!data) return null
  const settings = data.calendar.settings
  const main = data.project.mainLanguage
  const set = (change: Partial<Omit<CalendarEvent, 'id'>>, labelKey?: string): void =>
    execute(updateCalendarEvent(data, event.id, change, labelKey))
  const setWhen = (when: Recurrence): void => set({ when })
  const r = event.when

  const kinds: Recurrence['kind'][] = ['daily', 'weekly', 'interval', 'monthly', 'yearly', 'once']
  const defaultFor = (kind: Recurrence['kind']): Recurrence => {
    switch (kind) {
      case 'daily':
        return { kind }
      case 'weekly':
        return { kind, weekdays: [0] }
      case 'interval':
        return { kind, every: 7, unit: 'days', firstDay: 7 }
      case 'monthly':
        return { kind, day: 1 }
      case 'yearly':
        return { kind, month: 1, day: 1 }
      case 'once':
        return { kind, day: 1 }
    }
  }

  return (
    <div className="event-editor form compact" data-testid="event-editor">
      <div className="event-head">
        <TextField
          label={t('events.name')}
          value={event.name}
          onCommit={(name) => set({ name })}
          testId="event-name"
        />
        <label className="check">
          <input
            type="checkbox"
            checked={event.enabled}
            onChange={(e) => set({ enabled: e.target.checked })}
          />
          {t('events.enabled')}
        </label>
        <button
          type="button"
          className="btn small danger-outline"
          onClick={() => execute(removeCalendarEvent(data, event.id))}
          title={t('events.removeHint', { name: event.name })}
          data-testid="remove-event"
        >
          🗑 {t('events.remove')}
        </button>
      </div>
      <div className="event-columns">
        <div>
          <label className="field">
            <FieldLabel text={t('events.when')} help={t('help.eventWhen')} />
            <select
              value={r.kind}
              onChange={(e) => setWhen(defaultFor(e.target.value as Recurrence['kind']))}
              data-testid="event-kind"
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {t(`events.kinds.${k}`)}
                </option>
              ))}
            </select>
          </label>
          {r.kind === 'weekly' && (
            <Toggles<string>
              label={t('events.weekdays')}
              value={r.weekdays.map(String)}
              options={[0, 1, 2, 3, 4, 5, 6].map((d) => ({
                value: String(d),
                label: weekdayName(d, lang, true),
                title: weekdayName(d, lang),
              }))}
              onChange={(v) => {
                const d = Number(v)
                const weekdays = r.weekdays.includes(d)
                  ? r.weekdays.filter((x) => x !== d)
                  : [...r.weekdays, d].sort()
                setWhen({ ...r, weekdays })
              }}
            />
          )}
          {r.kind === 'interval' && (
            <Row>
              <NumberField
                label={t('events.every')}
                value={r.every}
                min={1}
                onCommit={(every) => setWhen({ ...r, every })}
                testId="event-every"
              />
              <label className="field">
                <FieldLabel text={t('events.unit')} />
                <select
                  value={r.unit}
                  onChange={(e) => setWhen({ ...r, unit: e.target.value as 'days' | 'weeks' })}
                >
                  <option value="days">{t('timeAction.units.days')}</option>
                  <option value="weeks">{t('timeAction.units.weeks')}</option>
                </select>
              </label>
              <NumberField
                label={t('events.firstDay')}
                help={t('help.eventFirstDay')}
                value={r.firstDay}
                min={1}
                onCommit={(firstDay) => setWhen({ ...r, firstDay })}
              />
            </Row>
          )}
          {r.kind === 'monthly' && (
            <NumberField
              label={t('events.dayOfMonth')}
              help={t('help.eventDayOfMonth')}
              value={r.day}
              min={1}
              max={31}
              onCommit={(day) => setWhen({ ...r, day })}
              testId="event-day"
            />
          )}
          {r.kind === 'yearly' && (
            <Row>
              <NumberField
                label={t('events.dayOfMonth')}
                value={r.day}
                min={1}
                max={31}
                onCommit={(day) => setWhen({ ...r, day })}
              />
              <NumberField
                label={t('events.month')}
                value={r.month}
                min={1}
                max={settings.calendar === 'simple' ? settings.monthsPerYear : 12}
                onCommit={(month) => setWhen({ ...r, month })}
              />
            </Row>
          )}
          {r.kind === 'once' && (
            <NumberField
              label={t('events.gameDay')}
              help={t('help.eventGameDay')}
              value={r.day}
              min={1}
              onCommit={(day) => setWhen({ ...r, day })}
            />
          )}
          {settings.unit !== 'days' && (
            <label className="field">
              <FieldLabel text={t('events.at')} help={t('help.eventAt')} />
              {settings.unit === 'dayparts' ? (
                <select
                  value={event.at ?? ''}
                  onChange={(e) =>
                    set({ at: e.target.value === '' ? null : Number(e.target.value) })
                  }
                  data-testid="event-at"
                >
                  <option value="">{t('events.atDayStart')}</option>
                  {settings.dayparts.map((_, i) => (
                    <option key={i} value={i}>
                      {daypartName(settings, i, main)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  key={event.at ?? 'start'}
                  type="time"
                  defaultValue={event.at === null ? '' : formatClock(event.at)}
                  onBlur={(e) => {
                    const m =
                      e.currentTarget.value === '' ? null : parseClock(e.currentTarget.value)
                    if (m !== event.at) set({ at: m })
                  }}
                />
              )}
            </label>
          )}
          <Row>
            <NumberField
              label={t('events.from')}
              help={t('help.eventRange')}
              value={event.from ?? 0}
              min={0}
              onCommit={(v) => set({ from: v > 0 ? v : null })}
            />
            <NumberField
              label={t('events.until')}
              value={event.until ?? 0}
              min={0}
              onCommit={(v) => set({ until: v > 0 ? v : null })}
            />
          </Row>
        </div>
        <div>
          <ActionsEditor
            label={t('events.actions')}
            help={t('help.eventActions')}
            actions={event.actions}
            onChange={(actions, labelKey) => set({ actions }, labelKey)}
          />
          <label className="field">
            <FieldLabel text={t('events.goto')} help={t('help.eventGoto')} />
            <select
              value={event.goto ?? ''}
              onChange={(e) => set({ goto: (e.target.value || null) as Id | null })}
              data-testid="event-goto"
            >
              <option value="">{t('events.noGoto')}</option>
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

const isoDate = (d: SimpleDate): string =>
  `${String(d.year).padStart(4, '0')}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`

/**
 * Startdatum: übernimmt jedes vollständige Datum sofort (nicht erst beim Verlassen des Felds).
 * Jahre unter 1000 gelten erst beim Verlassen – sonst würde schon beim Tippen von „2026“ das Jahr 2 gesetzt.
 */
function StartDateInput({
  value,
  onCommit,
}: {
  value: SimpleDate
  onCommit: (d: SimpleDate) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const parse = (v: string): SimpleDate | null => {
    const m = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(v)
    return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : null
  }
  const commit = (v: string): void => {
    const d = parse(v)
    if (d && isoDate(d) !== isoDate(value)) onCommit(d)
  }
  return (
    <input
      type="date"
      value={draft ?? isoDate(value)}
      onChange={(e) => {
        const v = e.currentTarget.value
        setDraft(v)
        const d = parse(v)
        if (d && d.year >= 1000) commit(v)
      }}
      onBlur={(e) => {
        commit(e.currentTarget.value)
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit(e.currentTarget.value)
      }}
      data-testid="calendar-start-date"
    />
  )
}
