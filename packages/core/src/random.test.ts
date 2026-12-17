import { afterEach, describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { evaluateValue } from './formula'
import { createElement, createPage, validatePage } from './pages'
import { effectValue } from './elements'
import { addElements, addPage } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { chanceHits, pickWeighted, setRandomSource } from './random'
import { mediaWeights } from './video'
import {
  calcRowValue,
  createCalcRow,
  createNode,
  createRandomRow,
  getNodeType,
  type CalcNodeProps,
  type RandomNodeProps,
} from './nodes'
import { addNode } from './nodes'
import {
  addVariable,
  createVariable,
  gameEnvironment,
  initialValues,
  updateVariable,
} from './variables'
import { checkFlow } from './flow'
import { migrateFile, PAGE_MIGRATIONS } from './migrations'
import { FORMAT_VERSIONS } from './format'
import { valueUsage } from './usage'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }
const env = { get: () => undefined, names: () => [] }

afterEach(() => setRandomSource())

describe('Zufall (Etappe 6a)', () => {
  it('zufall(a, b) liefert ganze Zahlen von a bis b', () => {
    setRandomSource(() => 0)
    expect(evaluateValue('zufall(1, 6)', env)).toBe(1)
    setRandomSource(() => 0.9999)
    expect(evaluateValue('zufall(1, 6)', env)).toBe(6)
    expect(evaluateValue('zufall(6, 1)', env)).toBe(6)
    setRandomSource(() => 0.25)
    expect(evaluateValue('zufall()', env)).toBe(0.25)
  })

  it('pickWeighted wählt nach Gewichten, chanceHits würfelt Prozent', () => {
    expect(pickWeighted([70, 30], () => 0.69)).toBe(0)
    expect(pickWeighted([70, 30], () => 0.71)).toBe(1)
    expect(pickWeighted([0, 0], () => 0.5)).toBe(-1)
    expect(pickWeighted([-5, 10], () => 0)).toBe(1)
    expect(chanceHits(20, () => 0.19)).toBe(true)
    expect(chanceHits(20, () => 0.2)).toBe(false)
    expect(chanceHits(100, () => 0.999)).toBe(true)
    expect(chanceHits(0, () => 0)).toBe(false)
    expect(chanceHits(Number.NaN, () => 0)).toBe(false)
  })

  it('Gewichte im Zufalls-Medium: leere Felder teilen sich den Rest bis 100', () => {
    const n = (src: string) => Number(src)
    expect(mediaWeights(['', '', ''], n)).toEqual([1, 1, 1])
    expect(mediaWeights(['60', '', ''], n)).toEqual([60, 20, 20])
    expect(mediaWeights(['60', '30', '10'], n)).toEqual([60, 30, 10])
    expect(mediaWeights(['120', ''], n)).toEqual([120, 0])
  })

  it('Kasten „Zufall“ geht über den gewürfelten Ausgang, Formeln zählen mit', () => {
    const def = getNodeType('random')!
    const d = emptyProjectData(createProject({ name: 'Z' }))
    const props: RandomNodeProps = { rows: [createRandomRow('70'), createRandomRow('10 + ruf')] }
    const run = (r: number, values = {}) => {
      setRandomSource(() => r)
      return def.run(props as never, {
        data: d,
        values,
        messages: [],
        language: 'de',
        fallbackLanguage: 'de',
      }).output
    }
    const h = new CommandHistory<ProjectData>()
    const ruf = createVariable('ruf', 'number', 20)
    const withRuf = h.execute(d, addVariable(d, ruf))
    const runRuf = (r: number) => {
      setRandomSource(() => r)
      return def.run(props as never, {
        data: withRuf,
        values: initialValues(withRuf.variables.variables),
        messages: [],
        language: 'de',
        fallbackLanguage: 'de',
      }).output
    }
    expect(run(0.5)).toBe(props.rows[0]!.id) // ruf unbekannt → zweiter Ausgang hat 0
    expect(runRuf(0.69)).toBe(props.rows[0]!.id) // 70 : 30
    expect(runRuf(0.71)).toBe(props.rows[1]!.id)
    expect(def.validate(props)).toBe(true)
  })

  it('Kasten „Berechnen“: rundet, begrenzt, schreibt in die Variable; Umbenennen schreibt um', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'B' }))
    const honorar = createVariable('honorar', 'number', 0)
    const bonus = createVariable('bonus', 'number', 500)
    d = h.execute(d, addVariable(d, honorar))
    d = h.execute(d, addVariable(d, bonus))
    const node = createNode(d, 'calc', 'Honorar')
    const row = {
      ...createCalcRow(),
      target: 'honorar',
      formula: '150.6 + bonus',
      round: 'down' as const,
      max: '300',
    }
    node.props = { rows: [row] } satisfies CalcNodeProps
    d = h.execute(d, addNode(d, node, { x: 0, y: 0 }))
    const def = getNodeType('calc')!
    const step = def.run(node.props as never, {
      data: d,
      values: initialValues(d.variables.variables),
      messages: [],
      language: 'de',
      fallbackLanguage: 'de',
    })
    expect(step.values[honorar.id]).toBe(300)
    const ten = { ...initialValues(d.variables.variables), [bonus.id]: 10 }
    expect(calcRowValue({ ...row, max: '' }, gameEnvironment(d, ten))).toBe(160)
    expect(
      calcRowValue({ ...row, round: 'up', max: '', min: '200' }, gameEnvironment(d, ten)),
    ).toBe(200)
    // Umbenennen: Ziel und Formel ändern sich mit, „Verwendung“ sieht das Schreiben
    expect(valueUsage(d, 'honorar').some((u) => u.access === 'write')).toBe(true)
    d = h.execute(d, updateVariable(d, honorar.id, { name: 'gage' })!)
    d = h.execute(d, updateVariable(d, bonus.id, { name: 'extra' })!)
    const after = (d.nodes[0]!.props as unknown as CalcNodeProps).rows[0]!
    expect(after.target).toBe('gage')
    expect(after.formula).toBe('150.6 + extra')
  })

  it('Prüfen: Prozente ≠ 100 und unvollständige Rechnungen', () => {
    let d = emptyProjectData(createProject({ name: 'P' }))
    const page = createPage('Start')
    d = new CommandHistory<ProjectData>().execute(d, addPage(d, page))
    const r = createNode(d, 'random', 'Panne')
    r.props = { rows: [createRandomRow('70'), createRandomRow('20')] }
    const c = createNode(d, 'calc', 'Rechnen')
    d = { ...d, nodes: [r, c] }
    const kinds = checkFlow(d).map((i) => i.kind)
    expect(kinds).toContain('randomSum')
    expect(kinds).toContain('calcIncomplete')
    const ok = { ...r, props: { rows: [createRandomRow('70'), createRandomRow('30')] } }
    expect(checkFlow({ ...d, nodes: [ok] }).map((i) => i.kind)).not.toContain('randomSum')
  })

  it('„Erscheint mit … %“ an Elementen: gültig, umbenennbar, Migration 16 → 17', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'E' }))
    const p = createPage('P')
    d = h.execute(d, addPage(d, p))
    const v = createVariable('ruf', 'number', 0)
    d = h.execute(d, addVariable(d, v))
    const el = { ...createElement('image', ctx, { name: 'Selten' }), chance: '10 + ruf / 2' }
    d = h.execute(d, addElements(d, p.id, [el])!)
    expect(validatePage(d.pages[0]!)).toEqual([])
    d = h.execute(d, updateVariable(d, v.id, { name: 'ansehen' })!)
    expect(d.pages[0]!.elements[0]!.chance).toBe('10 + ansehen / 2')

    // Migration: alte Seite ohne `chance`, Zufalls-Medium ohne Gewichte
    const old = JSON.parse(JSON.stringify(createPage('Alt'))) as Record<string, unknown>
    const media = JSON.parse(
      JSON.stringify(createElement('randomMedia', ctx, { name: 'Z' })),
    ) as Record<string, unknown> & { props: Record<string, unknown> }
    media.props = { ...media.props, assetIds: ['ast_aaaaaaaaaaaa', 'ast_bbbbbbbbbbbb'] }
    delete media.props['weights']
    delete media['chance']
    delete media.props['noise']
    delete media.props['noiseInvert']
    old['elements'] = [media]
    old['formatVersion'] = 16
    const result = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    if (!result.ok) throw new Error('Migration fehlgeschlagen')
    const migrated = result.data
    expect(validatePage(migrated)).toEqual([])
    const m = (
      migrated as unknown as { elements: { chance: string; props: { weights: string[] } }[] }
    ).elements[0]!
    expect(m.chance).toBe('')
    expect(m.props.weights).toEqual(['', ''])
    // Seitenformat 18: Bildrauschen kommt leer dazu
    expect((m.props as unknown as { noise: string }).noise).toBe('')
    // Seitenformat 19: Umkehren aus
    expect((m.props as unknown as { noiseInvert: boolean }).noiseInvert).toBe(false)
  })

  it('Bildrauschen: Formel wird beim Umbenennen mitgeändert', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'R' }))
    const p = createPage('S')
    d = h.execute(d, addPage(d, p))
    const v = createVariable('iso', 'number', 0)
    d = h.execute(d, addVariable(d, v))
    const el = createElement('image', ctx, { name: 'Foto' })
    el.props = { ...el.props, noise: 'iso / 64' }
    d = h.execute(d, addElements(d, p.id, [el])!)
    d = h.execute(d, updateVariable(d, v.id, { name: 'empfindlichkeit' })!)
    expect((d.pages[0]!.elements[0]!.props as { noise: string }).noise).toBe('empfindlichkeit / 64')
  })

  it('Effekte umkehren: Rauschen 100 = sauber, leer bleibt ohne Effekt', () => {
    expect(effectValue(30, 'noise', false)).toBe(30)
    expect(effectValue(30, 'noise', true)).toBe(70)
    expect(effectValue(100, 'noise', true)).toBe(0)
    expect(effectValue(undefined, 'noise', true)).toBe(0)
    expect(effectValue(undefined, 'quality', true)).toBe(100)
    expect(effectValue(20, 'quality', true)).toBe(80)
    expect(effectValue(150, 'shake', true)).toBe(0)
  })
})
