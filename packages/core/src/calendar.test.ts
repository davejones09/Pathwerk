import { describe, expect, it } from 'vitest'
import { runActions } from './actions'
import {
  addCalendarEvent,
  calendarValueNames,
  createCalendarEvent,
  createCalendarFile,
  dayInfo,
  defaultCalendarSettings,
  dueEvents,
  formatClock,
  formatGameDate,
  nextTime,
  parseClock,
  updateCalendarSettings,
  validateCalendarFile,
  type CalendarFile,
  type CalendarSettings,
  type TimeAction,
} from './calendar'
import { followButton, startGame } from './flow'
import { addElements, addPage } from './page-commands'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import {
  addVariable,
  createVariable,
  gameEnvironment,
  knownNames,
  updateVariable,
  variableNameProblem,
  reservedNames,
} from './variables'

const settings = (change: Partial<CalendarSettings> = {}): CalendarSettings => ({
  ...defaultCalendarSettings(),
  enabled: true,
  startDate: { year: 2026, month: 12, day: 14 }, // ein Montag
  ...change,
})

const advance = (amount: number, unit: TimeAction['unit']): TimeAction => ({
  type: 'time',
  mode: 'advance',
  amount,
  unit,
  target: 0,
})

describe('Datum', () => {
  it('echter Kalender: Wochentage, Monatswechsel, Schaltjahr, Wochen zählen montags hoch', () => {
    const s = settings()
    expect(dayInfo(s, 0)).toMatchObject({ year: 2026, month: 12, day: 14, weekday: 0, week: 1 })
    expect(dayInfo(s, 6)).toMatchObject({ day: 20, weekday: 6, week: 1 })
    expect(dayInfo(s, 7)).toMatchObject({ day: 21, weekday: 0, week: 2 })
    expect(dayInfo(s, 18)).toMatchObject({ year: 2027, month: 1, day: 1 })
    const leap = settings({ startDate: { year: 2028, month: 2, day: 28 } })
    expect(dayInfo(leap, 1)).toMatchObject({ month: 2, day: 29, daysInMonth: 29 })
    expect(dayInfo(leap, 2)).toMatchObject({ month: 3, day: 1 })
    // Start an einem Mittwoch: die zweite Woche beginnt am folgenden Montag
    const wed = settings({ startDate: { year: 2026, month: 12, day: 16 } })
    expect(dayInfo(wed, 4).week).toBe(1)
    expect(dayInfo(wed, 5)).toMatchObject({ weekday: 0, week: 2 })
  })

  it('Jahre unter 100 bleiben, wie sie sind (nicht 1901)', () => {
    const s = settings({ startDate: { year: 1, month: 1, day: 1 } })
    expect(dayInfo(s, 0)).toMatchObject({ year: 1, month: 1, day: 1, weekday: 0 })
    expect(dayInfo(s, 31)).toMatchObject({ year: 1, month: 2, day: 1 })
    expect(dayInfo(settings({ startDate: { year: 99, month: 12, day: 31 } }), 1)).toMatchObject({
      year: 100,
      month: 1,
      day: 1,
    })
  })

  it('vereinfachter Kalender: feste Monatslänge', () => {
    const s = settings({
      calendar: 'simple',
      daysPerMonth: 28,
      monthsPerYear: 12,
      startDate: { year: 1, month: 12, day: 27 },
      startWeekday: 5,
    })
    expect(dayInfo(s, 0)).toMatchObject({
      year: 1,
      month: 12,
      day: 27,
      weekday: 5,
      daysInMonth: 28,
    })
    expect(dayInfo(s, 2)).toMatchObject({ year: 2, month: 1, day: 1, weekday: 0, week: 2 })
  })

  it('Uhrzeit lesen und schreiben', () => {
    expect(parseClock('8:05')).toBe(485)
    expect(parseClock('14.30')).toBe(870)
    expect(parseClock('25:00')).toBeNull()
    expect(formatClock(485)).toBe('08:05')
  })
})

describe('Zeit vorspulen', () => {
  it('Tageszeiten: weiter, über Mitternacht, bis zur nächsten Tageszeit, nächster Tag', () => {
    const s = settings({ unit: 'dayparts' }) // Morgen, Mittag, Abend, Nacht
    expect(nextTime(s, { day: 0, slot: 0 }, advance(1, 'parts'))).toEqual({ day: 0, slot: 1 })
    expect(nextTime(s, { day: 0, slot: 3 }, advance(2, 'parts'))).toEqual({ day: 1, slot: 1 })
    const until = (target: number): TimeAction => ({ ...advance(0, 'days'), mode: 'until', target })
    expect(nextTime(s, { day: 0, slot: 1 }, until(2))).toEqual({ day: 0, slot: 2 })
    expect(nextTime(s, { day: 0, slot: 2 }, until(0))).toEqual({ day: 1, slot: 0 })
    expect(nextTime(s, { day: 3, slot: 2 }, { ...advance(0, 'days'), mode: 'nextDay' })).toEqual({
      day: 4,
      slot: 0,
    })
  })

  it('Uhrzeit: Stunden und Minuten, neuer Tag beginnt um Tagesbeginn', () => {
    const s = settings({ unit: 'clock', dayStartMinute: 7 * 60 })
    expect(nextTime(s, { day: 0, slot: 22 * 60 }, advance(3, 'hours'))).toEqual({
      day: 1,
      slot: 60,
    })
    expect(nextTime(s, { day: 0, slot: 600 }, advance(45, 'minutes'))).toEqual({
      day: 0,
      slot: 645,
    })
    expect(nextTime(s, { day: 0, slot: 600 }, { ...advance(0, 'days'), mode: 'nextDay' })).toEqual({
      day: 1,
      slot: 420,
    })
  })
})

describe('Wiederkehrende Ereignisse', () => {
  const calendar = (events: CalendarFile['events'], s = settings()): CalendarFile => ({
    ...createCalendarFile(),
    settings: s,
    events,
  })

  it('jeden Montag, alle 2 Wochen, Monatsende, einmalig, ab/bis', () => {
    const monday = {
      ...createCalendarEvent('Montag'),
      when: { kind: 'weekly' as const, weekdays: [0] },
    }
    const biweekly = {
      ...createCalendarEvent('Alle 2 Wochen'),
      when: { kind: 'interval' as const, every: 2, unit: 'weeks' as const, firstDay: 3 },
    }
    const rent = {
      ...createCalendarEvent('Miete'),
      when: { kind: 'monthly' as const, day: 31 },
    }
    const once = { ...createCalendarEvent('Einmal'), when: { kind: 'once' as const, day: 5 } }
    const limited = {
      ...createCalendarEvent('Nur Woche 2'),
      when: { kind: 'daily' as const },
      from: 8,
      until: 9,
    }
    const cal = calendar([monday, biweekly, rent, once, limited])
    // Start Mo 14.12., 40 Tage weiter: Montage 21.12., 28.12., 4.1., 11.1., 18.1. (14.12. selbst ist „jetzt“)
    const hits = dueEvents(cal, { day: 0, slot: 0 }, { day: 40, slot: 0 })
    const names = (n: string) => hits.filter((h) => h.event.name === n).map((h) => h.time.day + 1)
    expect(names('Montag')).toEqual([8, 15, 22, 29, 36])
    expect(names('Alle 2 Wochen')).toEqual([3, 17, 31])
    expect(names('Miete')).toEqual([18]) // 31.12.
    expect(names('Einmal')).toEqual([5])
    expect(names('Nur Woche 2')).toEqual([8, 9])
    // In zeitlicher Reihenfolge
    expect(hits.map((h) => h.time.day)).toEqual(
      [...hits.map((h) => h.time.day)].sort((a, b) => a - b),
    )
  })

  it('Monatsende im Februar, Tageszeit-genaue Ereignisse', () => {
    const rent = { ...createCalendarEvent('Miete'), when: { kind: 'monthly' as const, day: 31 } }
    const cal = calendar([rent], settings({ startDate: { year: 2027, month: 2, day: 1 } }))
    expect(
      dueEvents(cal, { day: 0, slot: 0 }, { day: 30, slot: 0 }).map((h) => h.time.day + 1),
    ).toEqual([28])
    const evening = { ...createCalendarEvent('Abend'), when: { kind: 'daily' as const }, at: 2 }
    const cal2 = calendar([evening])
    expect(dueEvents(cal2, { day: 0, slot: 0 }, { day: 0, slot: 1 })).toEqual([])
    expect(dueEvents(cal2, { day: 0, slot: 1 }, { day: 0, slot: 2 })).toHaveLength(1)
    expect(dueEvents(cal2, { day: 0, slot: 2 }, { day: 0, slot: 3 })).toEqual([])
  })

  it('validiert die Datei', () => {
    const cal = calendar([createCalendarEvent('X')])
    expect(validateCalendarFile(cal)).toEqual([])
    expect(validateCalendarFile({ ...cal, events: [{ ...cal.events[0], at: 5000 }] })).toEqual([
      'events[0]',
    ])
  })
})

describe('Kalender im Spiel', () => {
  function setup() {
    let d: ProjectData = emptyProjectData(createProject({ name: 'Zeit' }))
    d = updateCalendarSettings(d, settings({ unit: 'dayparts' }))!.apply(d)
    const geld = createVariable('geld', 'number', 1000)
    d = addVariable(d, geld).apply(d)
    const home = createPage('Wohnung')
    const bill = createPage('Rechnung')
    d = addPage(d, home).apply(d)
    d = addPage(d, bill).apply(d)
    const sleep = createElement(
      'button',
      { language: 'de', orientation: 'landscape' },
      {
        name: 'Schlafen',
      },
    )
    sleep.props = {
      ...sleep.props,
      target: { kind: 'page', pageId: home.id },
      actions: [{ type: 'time', mode: 'nextDay', amount: 1, unit: 'days', target: 0 }],
    }
    d = addElements(d, home.id, [sleep])!.apply(d)
    const rent = {
      ...createCalendarEvent('Miete'),
      when: { kind: 'weekly' as const, weekdays: [0] },
      actions: [
        { type: 'change', formula: 'geld -= 300' },
        { type: 'message', text: { de: 'Miete bezahlt – {wochentag}, {datum}' } },
      ],
      goto: bill.id,
    }
    d = addCalendarEvent(d, rent).apply(d)
    return { d, geld, home, bill, sleep: d.pages[0]!.elements[0]! }
  }

  it('fertige Werte, Schlafen bis Montag löst Miete aus und springt zur Rechnung', () => {
    const { d, geld, home, bill, sleep } = setup()
    let state = startGame(d)
    let env = gameEnvironment(d, state.values)
    expect(env.get('tag')).toBe(1)
    expect(env.get('wochentag')).toBe('Montag')
    expect(env.get('weekday')).toBe('Montag')
    expect(env.get('tageszeit')).toBe('Morgen')
    expect(env.get('datum')).toBe('14.12.2026')
    expect(env.get('uhrzeit')).toBeUndefined() // nur bei Uhrzeit

    for (let i = 0; i < 6; i++) state = followButton(d, { ...state, pageId: home.id }, sleep)
    expect(state.pageId).toBe(home.id)
    expect(state.values[geld.id]).toBe(1000)
    state = followButton(d, state, sleep) // Tag 8 = Montag
    expect(state.pageId).toBe(bill.id)
    expect(state.values[geld.id]).toBe(700)
    expect(state.messages).toEqual(['Miete bezahlt – Montag, 21.12.2026'])
    env = gameEnvironment(d, state.values)
    expect(env.get('tag')).toBe(8)
    expect(env.get('woche')).toBe(2)
  })

  it('Zeit-Aktion ohne Kalender macht nichts; Namen werden reserviert', () => {
    const { d } = setup()
    const off = updateCalendarSettings(d, { enabled: false })!.apply(d)
    const rt = runActions([{ type: 'time', mode: 'nextDay', amount: 1, unit: 'days', target: 0 }], {
      data: off,
      values: {},
      messages: [],
      language: 'de',
      fallbackLanguage: 'de',
    })
    expect(rt.values).toEqual({})
    expect(reservedNames(off)).not.toContain('wochentag')
    expect(reservedNames(d)).toContain('wochentag')
    expect(knownNames(d)).toContain('tageszeit')
    expect(variableNameProblem('tag', d.variables.variables, null, reservedNames(d))).toBe(
      'reserved',
    )
    expect(calendarValueNames(settings({ unit: 'clock' }))).toContain('uhrzeit')
  })

  it('Umbenennen erreicht auch Ereignisse', () => {
    const { d, geld } = setup()
    const after = updateVariable(d, geld.id, { name: 'konto' })!.apply(d)
    expect(after.calendar.events[0]!.actions[0]).toEqual({
      type: 'change',
      formula: 'konto -= 300',
    })
  })
})

describe('Datumsformat', () => {
  it('Bausteine wie TT.MM.JJJJ, T. MMMM, WW – ohne Doppelungen', () => {
    const s = settings()
    const info = dayInfo(s, 0) // Mo 14.12.2026
    const f = (dateFormat: string, lang: 'de' | 'en' = 'de') =>
      formatGameDate(info, { ...s, dateFormat }, lang)
    expect(f('TT.MM.JJJJ')).toBe('14.12.2026')
    expect(f('T. MMMM JJJJ')).toBe('14. Dezember 2026')
    expect(f('TT.MM.')).toBe('14.12.')
    expect(f('WW, TT.MM.JJ')).toBe('Mo., 14.12.26')
    expect(f('WWWW, T. MMMM')).toBe('Montag, 14. Dezember')
    expect(f('MMMM D, YYYY', 'en')).toBe('December 14, 2026')
    expect(f('')).toBe('14.12.2026')
    const early = dayInfo(s, -13) // 1.12.
    expect(formatGameDate(early, { ...s, dateFormat: 'TT.M.' }, 'de')).toBe('01.12.')
  })

  it('Migration kalender.json 1 → 2 ergänzt das Format', async () => {
    const { migrateFile, CALENDAR_MIGRATIONS } = await import('./migrations')
    const { FORMAT_VERSIONS } = await import('./format')
    const file = createCalendarFile()
    const { dateFormat: _d, ...oldSettings } = file.settings
    void _d
    const result = migrateFile(
      { ...file, formatVersion: 1, settings: oldSettings },
      CALENDAR_MIGRATIONS,
      FORMAT_VERSIONS.calendar,
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(validateCalendarFile(result.data)).toEqual([])
      expect((result.data['settings'] as CalendarSettings).dateFormat).toBe('TT.MM.JJJJ')
    }
  })
})
