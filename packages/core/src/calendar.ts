import {
  mapActionFormulas,
  registerActionType,
  runActions,
  validateActions,
  type Action,
  type ActionRuntime,
} from './actions'
import type { Command } from './commands'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import type { Value } from './formula'
import { localized, resolveText, type Language, type LocalizedText } from './i18n'
import { createId, isId, type Id } from './ids'
import type { ProjectData } from './project-data'
import { registerFormulaWalker, registerSystemValues, type GameValues } from './variables'

/**
 * Spielzeit & Kalender (Etappe 4g, Davids Wunsch). Zeit vergeht nur durch Aktionen.
 * Pro Projekt wählbar: ganze Tage / Tage mit Tageszeiten / Uhrzeit – und echter oder vereinfachter Kalender.
 * Gespeichert in `kalender.json` (Einstellungen + wiederkehrende Ereignisse).
 */

export const CALENDAR_FILE = 'kalender.json'

export type TimeUnit = 'days' | 'dayparts' | 'clock'
export type CalendarKind = 'real' | 'simple'

export interface SimpleDate {
  year: number
  /** 1–12 (vereinfacht: 1 … Monate pro Jahr) */
  month: number
  day: number
}

export interface CalendarSettings {
  enabled: boolean
  unit: TimeUnit
  /** Namen der Tageszeiten, z. B. Morgen, Mittag, Abend, Nacht */
  dayparts: LocalizedText[]
  /** Uhrzeit beim Spielstart in Minuten nach Mitternacht (nur Uhrzeit) */
  startMinute: number
  /** Beginn eines neuen Tages bei „nächster Tag“ (nur Uhrzeit), z. B. 8:00 = 480 */
  dayStartMinute: number
  /** Tageszeit beim Spielstart (Index, nur Tageszeiten) */
  startPart: number
  calendar: CalendarKind
  startDate: SimpleDate
  /** Nur vereinfacht */
  daysPerMonth: number
  monthsPerYear: number
  /** Nur vereinfacht: Wochentag des Startdatums, 0 = Montag */
  startWeekday: number
  /**
   * Wie `{datum}` aussieht, z. B. „TT.MM.JJJJ“ → 14.12.2026, „T. MMMM JJJJ“ → 14. Dezember 2026.
   * Bausteine: T/TT (Tag), M/MM (Monat als Zahl), MMM/MMMM (Monatsname kurz/lang),
   * JJ/JJJJ (Jahr), WW/WWWW (Wochentag kurz/lang). Englische Buchstaben gehen auch (D, Y).
   */
  dateFormat: string
}

/** Fertige Vorschläge für das Datumsformat */
export const DATE_FORMAT_PRESETS = [
  'TT.MM.JJJJ',
  'T. MMMM JJJJ',
  'TT.MM.',
  'T. MMMM',
  'WW, TT.MM.JJJJ',
  'WWWW, T. MMMM JJJJ',
] as const

/** Wiederholung eines Ereignisses – wie im Handy-Kalender */
export type Recurrence =
  | { kind: 'daily' }
  | { kind: 'weekly'; weekdays: number[] }
  | { kind: 'interval'; every: number; unit: 'days' | 'weeks'; firstDay: number }
  | { kind: 'monthly'; day: number }
  | { kind: 'yearly'; month: number; day: number }
  | { kind: 'once'; day: number }

export interface CalendarEvent {
  id: Id
  name: string
  enabled: boolean
  when: Recurrence
  /** Zeitpunkt am Tag: Tageszeit-Index bzw. Minute; `null` = Tagesbeginn */
  at: number | null
  /** Nur ab/bis zu diesem Spieltag (1 = erster Tag) – `null` = ohne Grenze */
  from: number | null
  until: number | null
  actions: Action[]
  /** Danach auf diese Seite springen (optional) */
  goto: Id | null
}

export interface CalendarFile extends VersionedFile {
  settings: CalendarSettings
  events: CalendarEvent[]
}

export function defaultCalendarSettings(): CalendarSettings {
  const today = new Date()
  return {
    enabled: false,
    unit: 'dayparts',
    dayparts: [
      { de: 'Morgen', en: 'Morning', es: 'Mañana' },
      { de: 'Mittag', en: 'Noon', es: 'Mediodía' },
      { de: 'Abend', en: 'Evening', es: 'Tarde' },
      { de: 'Nacht', en: 'Night', es: 'Noche' },
    ],
    startMinute: 8 * 60,
    dayStartMinute: 8 * 60,
    startPart: 0,
    calendar: 'real',
    startDate: { year: today.getFullYear(), month: today.getMonth() + 1, day: today.getDate() },
    daysPerMonth: 28,
    monthsPerYear: 12,
    startWeekday: 0,
    dateFormat: 'TT.MM.JJJJ',
  }
}

export function createCalendarFile(): CalendarFile {
  return {
    formatVersion: FORMAT_VERSIONS.calendar,
    settings: defaultCalendarSettings(),
    events: [],
  }
}

export function createCalendarEvent(name: string): CalendarEvent {
  return {
    id: createId('event'),
    name,
    enabled: true,
    when: { kind: 'weekly', weekdays: [0] },
    at: null,
    from: null,
    until: null,
    actions: [],
    goto: null,
  }
}

const isInt = (v: unknown, min = -Infinity, max = Infinity): boolean =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

function validRecurrence(r: Recurrence | undefined): boolean {
  if (!r) return false
  switch (r.kind) {
    case 'daily':
      return true
    case 'weekly':
      return Array.isArray(r.weekdays) && r.weekdays.every((d) => isInt(d, 0, 6))
    case 'interval':
      return isInt(r.every, 1) && (r.unit === 'days' || r.unit === 'weeks') && isInt(r.firstDay, 1)
    case 'monthly':
      return isInt(r.day, 1, 31)
    case 'yearly':
      return isInt(r.month, 1, 99) && isInt(r.day, 1, 31)
    case 'once':
      return isInt(r.day, 1)
    default:
      return false
  }
}

export function validateCalendarFile(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return ['not-an-object']
  const f = data as Partial<CalendarFile>
  const errors: string[] = []
  if (f.formatVersion !== FORMAT_VERSIONS.calendar) errors.push('formatVersion')
  const s = f.settings
  if (
    !s ||
    typeof s.enabled !== 'boolean' ||
    !['days', 'dayparts', 'clock'].includes(s.unit) ||
    !Array.isArray(s.dayparts) ||
    s.dayparts.length === 0 ||
    !isInt(s.startMinute, 0, 1439) ||
    !isInt(s.dayStartMinute, 0, 1439) ||
    !isInt(s.startPart, 0, s.dayparts.length - 1) ||
    !['real', 'simple'].includes(s.calendar) ||
    !s.startDate ||
    !isInt(s.startDate.year, -9999, 99999) ||
    !isInt(s.startDate.month, 1, 99) ||
    !isInt(s.startDate.day, 1, 99) ||
    !isInt(s.daysPerMonth, 1, 99) ||
    !isInt(s.monthsPerYear, 1, 99) ||
    !isInt(s.startWeekday, 0, 6) ||
    typeof s.dateFormat !== 'string'
  ) {
    errors.push('settings')
  }
  if (!Array.isArray(f.events)) return [...errors, 'events']
  f.events.forEach((e, i) => {
    const ok =
      e &&
      isId(e.id, 'event') &&
      typeof e.name === 'string' &&
      typeof e.enabled === 'boolean' &&
      validRecurrence(e.when) &&
      (e.at === null || isInt(e.at, 0, 1439)) &&
      (e.from === null || isInt(e.from, 1)) &&
      (e.until === null || isInt(e.until, 1)) &&
      validateActions(e.actions) &&
      (e.goto === null || isId(e.goto, 'page'))
    if (!ok) errors.push(`events[${i}]`)
  })
  return errors
}

// ---------------------------------------------------------------------------
// Datum rechnen
// ---------------------------------------------------------------------------

/** Alles über einen Spieltag (0 = erster Tag) */
export interface DayInfo {
  year: number
  month: number
  day: number
  /** 0 = Montag … 6 = Sonntag */
  weekday: number
  daysInMonth: number
  /** 1 = erste (angefangene) Woche des Spiels; zählt jeden Montag hoch */
  week: number
}

const MS_PER_DAY = 86_400_000

/** Wie Date.UTC – aber Jahre unter 100 bleiben, was sie sind (Date.UTC macht aus Jahr 1 sonst 1901). */
function utc(year: number, monthIndex: number, day: number): number {
  const d = new Date(0)
  d.setUTCFullYear(year, monthIndex, day)
  return d.getTime()
}

function realDaysInMonth(year: number, month: number): number {
  return new Date(utc(year, month, 0)).getUTCDate()
}

export function dayInfo(settings: CalendarSettings, dayIndex: number): DayInfo {
  const s = settings.startDate
  if (settings.calendar === 'real') {
    const start = utc(s.year, s.month - 1, Math.min(s.day, realDaysInMonth(s.year, s.month)))
    const d = new Date(start + dayIndex * MS_PER_DAY)
    const startWeekday = (new Date(start).getUTCDay() + 6) % 7
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      weekday: (d.getUTCDay() + 6) % 7,
      daysInMonth: realDaysInMonth(d.getUTCFullYear(), d.getUTCMonth() + 1),
      week: Math.floor((dayIndex + startWeekday) / 7) + 1,
    }
  }
  const dpm = settings.daysPerMonth
  const mpy = settings.monthsPerYear
  const startOrdinal =
    s.year * mpy * dpm + (Math.min(s.month, mpy) - 1) * dpm + (Math.min(s.day, dpm) - 1)
  const ordinal = startOrdinal + dayIndex
  const year = Math.floor(ordinal / (mpy * dpm))
  const inYear = ordinal - year * mpy * dpm
  return {
    year,
    month: Math.floor(inYear / dpm) + 1,
    day: (inYear % dpm) + 1,
    weekday: (((settings.startWeekday + dayIndex) % 7) + 7) % 7,
    daysInMonth: dpm,
    week: Math.floor((dayIndex + settings.startWeekday) / 7) + 1,
  }
}

const LOCALES: Record<Language, string> = { de: 'de-DE', en: 'en-US', es: 'es-ES' }

// Kurznamen fest, damit sie überall gleich aussehen (Intl kürzt je nach System unterschiedlich ab)
const SHORT_WEEKDAYS: Record<Language, string[]> = {
  de: ['Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.', 'So.'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  es: ['lun.', 'mar.', 'mié.', 'jue.', 'vie.', 'sáb.', 'dom.'],
}

/** Name des Wochentags (0 = Montag) in der Sprache */
export function weekdayName(weekday: number, language: Language, short = false): string {
  if (short) return SHORT_WEEKDAYS[language][weekday] ?? ''
  // 1. Januar 2024 war ein Montag
  const d = new Date(Date.UTC(2024, 0, 1 + weekday))
  return new Intl.DateTimeFormat(LOCALES[language], {
    weekday: short ? 'short' : 'long',
    timeZone: 'UTC',
  }).format(d)
}

export function monthName(settings: CalendarSettings, month: number, language: Language): string {
  if (settings.calendar === 'simple' && settings.monthsPerYear !== 12) {
    return { de: 'Monat', en: 'Month', es: 'Mes' }[language] + ` ${month}`
  }
  return new Intl.DateTimeFormat(LOCALES[language], { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, month - 1, 1)),
  )
}

export function formatClock(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** „08:30“ → 510; ungültig → null */
export function parseClock(text: string): number | null {
  const match = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(text)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  return h < 24 && m < 60 ? h * 60 + m : null
}

/**
 * Datum nach dem gewählten Format, z. B. „TT.MM.JJJJ“ → „14.12.2026“.
 * Längere Bausteine zuerst, damit „MMMM“ nicht als „MM“ + „MM“ gelesen wird.
 */
export function formatGameDate(
  info: DayInfo,
  settings: CalendarSettings,
  language: Language,
): string {
  const pad = (n: number, len = 2): string => String(n).padStart(len, '0')
  const tokens: [RegExp, () => string][] = [
    [/^(WWWW)/, () => weekdayName(info.weekday, language)],
    [/^(WW)/, () => weekdayName(info.weekday, language, true)],
    [/^(MMMM)/, () => monthName(settings, info.month, language)],
    [/^(MMM)/, () => shortMonthName(settings, info.month, language)],
    [/^(MM)/, () => pad(info.month)],
    [/^(M)/, () => String(info.month)],
    [/^(TT|DD)/, () => pad(info.day)],
    [/^(T|D)/, () => String(info.day)],
    [/^(JJJJ|YYYY)/, () => String(info.year)],
    [/^(JJ|YY)/, () => pad(((info.year % 100) + 100) % 100)],
  ]
  const format = settings.dateFormat?.trim() || 'TT.MM.JJJJ'
  let out = ''
  let i = 0
  outer: while (i < format.length) {
    const rest = format.slice(i)
    for (const [re, value] of tokens) {
      const m = re.exec(rest)
      if (m) {
        out += value()
        i += m[1]!.length
        continue outer
      }
    }
    out += format[i]
    i++
  }
  return out
}

function shortMonthName(settings: CalendarSettings, month: number, language: Language): string {
  if (settings.calendar === 'simple' && settings.monthsPerYear !== 12) return String(month)
  return new Intl.DateTimeFormat(LOCALES[language], { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, month - 1, 1)),
  )
}

// ---------------------------------------------------------------------------
// Zeit im Spiel
// ---------------------------------------------------------------------------

/** Schlüssel in `GameState.values` (keine Variablen-IDs) */
export const TIME_DAY = '$day'
export const TIME_SLOT = '$slot'

export interface GameTime {
  /** 0 = erster Spieltag */
  day: number
  /** Tageszeit-Index bzw. Minute des Tages (bei ganzen Tagen immer 0) */
  slot: number
}

export function startTime(settings: CalendarSettings): GameTime {
  return {
    day: 0,
    slot:
      settings.unit === 'dayparts'
        ? settings.startPart
        : settings.unit === 'clock'
          ? settings.startMinute
          : 0,
  }
}

export function readTime(values: GameValues, settings: CalendarSettings): GameTime {
  const day = values[TIME_DAY]
  const slot = values[TIME_SLOT]
  return typeof day === 'number' && typeof slot === 'number' ? { day, slot } : startTime(settings)
}

function slotsPerDay(settings: CalendarSettings): number {
  return settings.unit === 'dayparts'
    ? settings.dayparts.length
    : settings.unit === 'clock'
      ? 1440
      : 1
}

/** Erster Zeitpunkt eines neuen Tages (Tageszeit 1 bzw. Tagesbeginn-Uhrzeit) */
function dayStartSlot(settings: CalendarSettings): number {
  return settings.unit === 'clock' ? settings.dayStartMinute : 0
}

function compareTime(a: GameTime, b: GameTime): number {
  return a.day - b.day || a.slot - b.slot
}

/** Die Aktion „Zeit vorspulen“ */
export interface TimeAction extends Action {
  type: 'time'
  mode: 'advance' | 'nextDay' | 'until'
  amount: number
  /** advance: Einheit */
  unit: 'minutes' | 'hours' | 'parts' | 'days' | 'weeks'
  /** until: Ziel-Tageszeit (Index) bzw. Uhrzeit (Minute) */
  target: number
}

export function nextTime(settings: CalendarSettings, now: GameTime, action: TimeAction): GameTime {
  const perDay = slotsPerDay(settings)
  switch (action.mode) {
    case 'nextDay':
      return { day: now.day + 1, slot: dayStartSlot(settings) }
    case 'until': {
      const target = Math.max(0, Math.min(perDay - 1, action.target))
      return target > now.slot ? { day: now.day, slot: target } : { day: now.day + 1, slot: target }
    }
    case 'advance': {
      const n = Math.max(0, Math.round(action.amount))
      if (action.unit === 'days') return { day: now.day + n, slot: now.slot }
      if (action.unit === 'weeks') return { day: now.day + 7 * n, slot: now.slot }
      const step =
        action.unit === 'hours' && settings.unit === 'clock'
          ? n * 60
          : action.unit === 'minutes' && settings.unit === 'clock'
            ? n
            : action.unit === 'parts' && settings.unit === 'dayparts'
              ? n
              : 0
      const total = now.slot + step
      return { day: now.day + Math.floor(total / perDay), slot: total % perDay }
    }
  }
}

/** Findet das Ereignis an diesem Tag statt? (ohne Uhrzeit) */
export function occursOnDay(
  event: CalendarEvent,
  settings: CalendarSettings,
  dayIndex: number,
): boolean {
  const gameDay = dayIndex + 1
  if (!event.enabled) return false
  if (event.from !== null && gameDay < event.from) return false
  if (event.until !== null && gameDay > event.until) return false
  const r = event.when
  switch (r.kind) {
    case 'daily':
      return true
    case 'once':
      return gameDay === r.day
    case 'interval': {
      const every = r.unit === 'weeks' ? r.every * 7 : r.every
      return gameDay >= r.firstDay && (gameDay - r.firstDay) % every === 0
    }
    default: {
      const info = dayInfo(settings, dayIndex)
      if (r.kind === 'weekly') return r.weekdays.includes(info.weekday)
      // 31. in einem kurzen Monat → am letzten Tag des Monats
      const monthDay = (d: number): boolean => info.day === Math.min(d, info.daysInMonth)
      if (r.kind === 'monthly') return monthDay(r.day)
      return info.month === r.month && monthDay(r.day)
    }
  }
}

/** Ereignisse zwischen zwei Zeitpunkten: (von, bis] – in zeitlicher Reihenfolge */
export function dueEvents(
  calendar: CalendarFile,
  from: GameTime,
  to: GameTime,
): { event: CalendarEvent; time: GameTime }[] {
  const out: { event: CalendarEvent; time: GameTime }[] = []
  if (compareTime(to, from) <= 0) return out
  // Sicherung gegen riesige Sprünge (z. B. +100 Jahre): höchstens 10 Jahre durchgehen
  const lastDay = Math.min(to.day, from.day + 3660)
  for (let day = from.day; day <= lastDay; day++) {
    for (const event of calendar.events) {
      if (!occursOnDay(event, calendar.settings, day)) continue
      const time = { day, slot: event.at ?? dayStartSlot(calendar.settings) }
      if (compareTime(time, from) > 0 && compareTime(time, to) <= 0) out.push({ event, time })
    }
  }
  return out.sort((a, b) => compareTime(a.time, b.time))
}

const MAX_EVENT_DEPTH = 5

registerActionType<TimeAction>({
  type: 'time',
  labelKey: 'actions.time',
  create: () => ({ type: 'time', mode: 'nextDay', amount: 1, unit: 'days', target: 0 }),
  validate: (a) => {
    const t = a as TimeAction
    return (
      ['advance', 'nextDay', 'until'].includes(t.mode) &&
      typeof t.amount === 'number' &&
      ['minutes', 'hours', 'parts', 'days', 'weeks'].includes(t.unit) &&
      typeof t.target === 'number'
    )
  },
  run: (a, rt) => {
    const calendar = rt.data.calendar
    if (!calendar?.settings.enabled) return rt
    const now = readTime(rt.values, calendar.settings)
    const next = nextTime(calendar.settings, now, a)
    let result: ActionRuntime = {
      ...rt,
      values: { ...rt.values, [TIME_DAY]: next.day, [TIME_SLOT]: next.slot },
    }
    // Wiederkehrende Ereignisse in diesem Zeitraum auslösen
    const depth = rt.depth ?? 0
    if (depth >= MAX_EVENT_DEPTH) return result
    for (const { event } of dueEvents(calendar, now, next)) {
      result = runActions(event.actions, { ...result, depth: depth + 1 })
      if (event.goto) result = { ...result, goto: event.goto }
    }
    return { ...result, depth }
  },
})

// ---------------------------------------------------------------------------
// Fertige Werte für Formeln: tag, wochentag, woche, monat, jahr, datum, tageszeit, uhrzeit …
// ---------------------------------------------------------------------------

/** [deutsch, englisch] – beide Namen gehen in Formeln */
const VALUE_NAMES = {
  day: ['tag', 'day'],
  dayOfMonth: ['tag_im_monat', 'day_of_month'],
  weekday: ['wochentag', 'weekday'],
  weekdayNr: ['wochentag_nr', 'weekday_nr'],
  week: ['woche', 'week'],
  month: ['monat', 'month'],
  monthName: ['monatsname', 'month_name'],
  year: ['jahr', 'year'],
  date: ['datum', 'date'],
  daypart: ['tageszeit', 'daypart'],
  daypartNr: ['tageszeit_nr', 'daypart_nr'],
  time: ['uhrzeit', 'time'],
  hour: ['stunde', 'hour'],
  minute: ['minute', 'minutes'],
} as const

type ValueKey = keyof typeof VALUE_NAMES

function keysFor(settings: CalendarSettings): ValueKey[] {
  const base: ValueKey[] = [
    'day',
    'dayOfMonth',
    'weekday',
    'weekdayNr',
    'week',
    'month',
    'monthName',
    'year',
    'date',
  ]
  if (settings.unit === 'dayparts') base.push('daypart', 'daypartNr')
  if (settings.unit === 'clock') base.push('time', 'hour', 'minute')
  return base
}

/** Welche Namen der Kalender belegt (für Formeln und die Namensprüfung von Variablen) */
export function calendarValueNames(settings: CalendarSettings): string[] {
  return keysFor(settings).flatMap((k) => [...VALUE_NAMES[k]])
}

export function calendarValues(
  calendar: CalendarFile,
  values: GameValues,
  language: Language,
): Record<string, Value> {
  const settings = calendar.settings
  const time = readTime(values, settings)
  const info = dayInfo(settings, time.day)
  const all: Record<ValueKey, Value> = {
    day: time.day + 1,
    dayOfMonth: info.day,
    weekday: weekdayName(info.weekday, language),
    weekdayNr: info.weekday + 1,
    week: info.week,
    month: info.month,
    monthName: monthName(settings, info.month, language),
    year: info.year,
    date: formatGameDate(info, settings, language),
    daypart: resolveText(settings.dayparts[time.slot] ?? localized(''), language),
    daypartNr: time.slot + 1,
    time: formatClock(time.slot),
    hour: Math.floor(time.slot / 60),
    minute: time.slot % 60,
  }
  const out: Record<string, Value> = {}
  for (const key of keysFor(settings)) for (const name of VALUE_NAMES[key]) out[name] = all[key]
  return out
}

registerSystemValues(
  (data) => (data?.calendar?.settings.enabled ? calendarValueNames(data.calendar.settings) : []),
  ({ data, values }) =>
    data.calendar?.settings.enabled
      ? // Texte (Wochentag, Datum) in der Hauptsprache, damit Vergleiche wie wochentag == "Montag" stabil sind
        calendarValues(data.calendar, values, data.project?.mainLanguage ?? 'de')
      : {},
)

/** Startwerte der Zeit für ein neues Spiel */
export function initialTimeValues(calendar: CalendarFile | undefined): GameValues {
  if (!calendar?.settings.enabled) return {}
  const t = startTime(calendar.settings)
  return { [TIME_DAY]: t.day, [TIME_SLOT]: t.slot }
}

// Formeln in Ereignissen (Umbenennen, Prüfen, Übersicht)
registerFormulaWalker((data, map) => {
  const calendar = data.calendar
  if (!calendar) return data
  let changed = false
  const events = calendar.events.map((event) => {
    const actions = mapActionFormulas(
      event.actions,
      (src, kind, where) => map(src, kind, { kind: 'event', id: event.id, where }),
      'actions',
    )
    if (actions === event.actions) return event
    changed = true
    return { ...event, actions }
  })
  return changed ? { ...data, calendar: { ...calendar, events } } : data
})

// ---------------------------------------------------------------------------
// Befehle
// ---------------------------------------------------------------------------

function setCalendar(
  labelKey: string,
  data: ProjectData,
  next: CalendarFile,
): Command<ProjectData> {
  const before = data.calendar
  return {
    labelKey,
    apply: (state) => ({ ...state, calendar: next }),
    revert: (state) => ({ ...state, calendar: before }),
  }
}

export function updateCalendarSettings(
  data: ProjectData,
  change: Partial<CalendarSettings>,
): Command<ProjectData> | null {
  const settings = { ...data.calendar.settings, ...change }
  // Starttageszeit muss es geben, wenn Tageszeiten gelöscht werden
  settings.startPart = Math.min(settings.startPart, Math.max(0, settings.dayparts.length - 1))
  if (JSON.stringify(settings) === JSON.stringify(data.calendar.settings)) return null
  return setCalendar('commands.calendarSettings', data, { ...data.calendar, settings })
}

export function addCalendarEvent(data: ProjectData, event: CalendarEvent): Command<ProjectData> {
  return setCalendar('commands.addEvent', data, {
    ...data.calendar,
    events: [...data.calendar.events, event],
  })
}

export function updateCalendarEvent(
  data: ProjectData,
  id: Id,
  change: Partial<Omit<CalendarEvent, 'id'>>,
  labelKey = 'commands.updateEvent',
): Command<ProjectData> | null {
  const before = data.calendar.events.find((e) => e.id === id)
  if (!before) return null
  const after = { ...before, ...change }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return setCalendar(labelKey, data, {
    ...data.calendar,
    events: data.calendar.events.map((e) => (e.id === id ? after : e)),
  })
}

export function removeCalendarEvent(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.calendar.events.some((e) => e.id === id)) return null
  return setCalendar('commands.removeEvent', data, {
    ...data.calendar,
    events: data.calendar.events.filter((e) => e.id !== id),
  })
}
