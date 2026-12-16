import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import {
  barState,
  chartData,
  chartMax,
  createChartRow,
  historyKey,
  recordHistory,
  type BarProps,
  type ChartProps,
} from './charts'
import { getElementType } from './elements'
import { createElement, createPage, validatePage } from './pages'
import { addElements, addPage } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import {
  addObject,
  addObjectType,
  createField,
  createGameObject,
  createObjectType,
} from './objects'
import {
  addVariable,
  createVariable,
  gameEnvironment,
  initialValues,
  updateVariable,
} from './variables'
import { followButton, startGame } from './flow'
import { TIME_DAY } from './calendar'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function setup() {
  const h = new CommandHistory<ProjectData>()
  let d = emptyProjectData(createProject({ name: 'Kampf' }))
  const run = (c: Parameters<typeof h.execute>[1] | null) => (d = h.execute(d, c!))
  const leben = createVariable('leben', 'number', 30)
  run(addVariable(d, leben))
  const page = createPage('Arena')
  run(addPage(d, page))
  return {
    h,
    run,
    leben,
    page,
    get d() {
      return d
    },
  }
}

describe('Balken & Diagramme (Etappe 6b)', () => {
  it('Balken: Anteil, Farbwechsel, Beschriftung', () => {
    const s = setup()
    const el = createElement('bar', ctx, { name: 'Leben' })
    const p = { ...(el.props as unknown as BarProps), value: 'leben', max: '120' }
    const env = gameEnvironment(s.d, initialValues(s.d.variables.variables))
    const st = barState(p, env)
    expect(st.fraction).toBeCloseTo(0.25)
    expect(st.color).toBe(p.midColor) // 25 % ist nicht unter 25 → noch gelb
    expect(st.text).toBe('30 / 120')
    expect(barState({ ...p, max: '200' }, env).color).toBe(p.lowColor)
    expect(barState({ ...p, label: 'percent' }, env).text).toBe('25 %')
    // Ohne Werte (Editor ohne Formel): Beispiel zwei Drittel
    expect(barState({ ...p, value: '' }, env).fraction).toBeCloseTo(0.66)
    expect(barState({ ...p, value: 'leben * 10' }, env).fraction).toBe(1)
  })

  it('Diagramm aus eigenen Werten und aus Objekten', () => {
    const s = setup()
    const values = initialValues(s.d.variables.variables)
    const el = createElement('chart', ctx, { name: 'Werte' })
    const p = el.props as unknown as ChartProps
    const rows = [
      { ...createChartRow(1), label: { de: 'Leben' }, formula: 'leben' },
      { ...createChartRow(2), label: {}, formula: 'leben * 2' },
    ]
    expect(chartData(s.d, values, { ...p, rows }, 'de')).toEqual([
      { label: 'Leben', value: 30 },
      { label: 'leben * 2', value: 60 },
    ])
    // Objekte: Foto-Wert je Kamera, sortiert
    const kamera = createObjectType('Kamera')
    const foto = { ...createField('foto'), initial: 10 }
    kamera.fields = [foto]
    s.run(addObjectType(s.d, kamera))
    const a = createGameObject(kamera, 'analog', 'Analog', 'de')
    a.values = { [foto.id]: 80 }
    const b = createGameObject(kamera, 'kompakt', 'Kompakt', 'de')
    s.run(addObject(s.d, a))
    s.run(addObject(s.d, b))
    const objects = {
      ...p,
      source: 'objects' as const,
      typeId: kamera.id,
      field: 'foto',
      sortBy: 'foto',
    }
    const pts = chartData(s.d, values, objects, 'de')
    expect(pts).toEqual([
      { label: 'Kompakt', value: 10 },
      { label: 'Analog', value: 80 },
    ])
    expect(chartMax(objects, pts, null)).toBe(80)
    expect(chartMax({ ...objects, max: '100' }, pts, gameEnvironment(s.d, values))).toBe(100)
  })

  it('Verlauf: bei jeder Änderung bzw. je Spieltag; Spiel schreibt ihn mit', () => {
    const s = setup()
    const chart = createElement('chart', ctx, { name: 'Verlauf' })
    chart.props = {
      ...chart.props,
      kind: 'line',
      source: 'history',
      history: 'leben',
      record: 'change',
    }
    const btn = createElement('button', ctx, { name: 'Treffer' })
    btn.props = { ...btn.props, actions: [{ type: 'change', formula: 'leben -= 10' }] }
    s.run(addElements(s.d, s.page.id, [chart, btn]))
    expect(validatePage(s.d.pages[0]!)).toEqual([])
    let state = startGame(s.d)
    const key = historyKey('change', 'leben')
    expect(state.values[key]).toEqual([30])
    state = followButton(s.d, state, s.d.pages[0]!.elements[1]!)
    state = followButton(s.d, state, s.d.pages[0]!.elements[1]!)
    expect(state.values[key]).toEqual([30, 20, 10])
    const pts = chartData(s.d, state.values, s.d.pages[0]!.elements[0]!.props as never, 'de')
    expect(pts.map((p) => p.value)).toEqual([30, 20, 10])

    // Je Spieltag: übersprungene Tage bekommen den aktuellen Wert, gleicher Tag überschreibt
    const dayChart = { ...chart, props: { ...chart.props, record: 'day' } }
    const d2 = { ...s.d, pages: [{ ...s.d.pages[0]!, elements: [dayChart] }] }
    const dk = historyKey('day', 'leben')
    const lebenId = s.leben.id
    let v = recordHistory(d2, null, { [lebenId]: 30, [TIME_DAY]: 1 })
    expect(v[dk]).toEqual([30])
    v = recordHistory(d2, v, { ...v, [lebenId]: 25 })
    expect(v[dk]).toEqual([25])
    v = recordHistory(d2, v, { ...v, [lebenId]: 20, [TIME_DAY]: 4 })
    expect(v[dk]).toEqual([25, 20, 20, 20])
  })

  it('Umbenennen ändert Formeln in Balken und Diagrammen', () => {
    const s = setup()
    const bar = createElement('bar', ctx, { name: 'B' })
    bar.props = { ...bar.props, value: 'leben', max: 'leben * 2' }
    const chart = createElement('chart', ctx, { name: 'C' })
    chart.props = {
      ...chart.props,
      source: 'history',
      history: 'leben',
      rows: [{ ...createChartRow(1), formula: 'leben + 1' }],
    }
    s.run(addElements(s.d, s.page.id, [bar, chart]))
    s.run(updateVariable(s.d, s.leben.id, { name: 'hp' }))
    const [b, c] = s.d.pages[0]!.elements
    expect(b!.props['value']).toBe('hp')
    expect(b!.props['max']).toBe('hp * 2')
    expect(c!.props['history']).toBe('hp')
    expect((c!.props['rows'] as { formula: string }[])[0]!.formula).toBe('hp + 1')
    expect(getElementType('bar')!.validateProps(b!.props)).toEqual([])
  })
})
