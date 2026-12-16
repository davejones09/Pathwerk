import { describe, expect, it } from 'vitest'
import { defaultCalendarSettings, updateCalendarSettings } from './calendar'
import { CommandHistory } from './commands'
import type { PageElement } from './elements'
import { FORMAT_VERSIONS } from './format'
import { checkFlow, enterTarget, followButton, setButtonTarget, startGame } from './flow'
import { PAGE_MIGRATIONS, migrateFile } from './migrations'
import {
  addNode,
  createNode,
  nodeOutputs,
  removeNodes,
  setNodeOutput,
  updateNode,
  validateNode,
  type LogicNode,
} from './nodes'
import { addElements, addPage } from './page-commands'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, updateVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

/** Shop: Button „Kaufen“ → Bedingung „geld >= 100“ → Ja: Werte ändern → Studio · Nein: Pleite */
function shop() {
  const h = new CommandHistory<ProjectData>()
  let d = emptyProjectData(createProject({ name: 'Shop' }))
  const run = (c: ReturnType<typeof addNode> | null) => (d = h.execute(d, c!))
  const shopPage = createPage('Shop')
  const studio = createPage('Studio')
  const broke = createPage('Pleite')
  for (const p of [shopPage, studio, broke]) run(addPage(d, p))
  const geld = createVariable('geld', 'number', 150)
  run(addVariable(d, geld))
  const buy = createElement('button', ctx, { name: 'Kaufen' })
  run(addElements(d, shopPage.id, [buy]))
  const cond = createNode(d, 'condition', 'Genug Geld?')
  run(addNode(d, cond, { x: 0, y: 0 }))
  run(updateNode(d, cond.id, { props: { condition: 'geld >= 100' } }))
  const pay = createNode(d, 'actions', 'Bezahlen')
  run(addNode(d, pay, { x: 100, y: 0 }))
  run(
    updateNode(d, pay.id, {
      props: {
        entries: [{ id: 'out', name: '', actions: [{ type: 'change', formula: 'geld -= 100' }] }],
      },
    }),
  )
  run(setButtonTarget(d, shopPage.id, buy.id, cond.id))
  run(setNodeOutput(d, cond.id, 'yes', { kind: 'node', nodeId: pay.id }))
  run(setNodeOutput(d, cond.id, 'no', { kind: 'page', pageId: broke.id }))
  run(setNodeOutput(d, pay.id, 'out', { kind: 'page', pageId: studio.id }))
  const button = () => d.pages[0]!.elements.find((e) => e.id === buy.id) as PageElement
  return {
    h,
    get d() {
      return d
    },
    set d(v) {
      d = v
    },
    shopPage,
    studio,
    broke,
    geld,
    cond,
    pay,
    buy,
    button,
  }
}

describe('Logik-Knoten', () => {
  it('Bedingung und Werte ändern: Kaufen klappt einmal, danach Pleite', () => {
    const s = shop()
    let g = startGame(s.d)
    g = followButton(s.d, g, s.button())
    expect(g.pageId).toBe(s.studio.id)
    expect(g.values[s.geld.id]).toBe(50)
    g = { ...g, pageId: s.shopPage.id }
    g = followButton(s.d, g, s.button())
    expect(g.pageId).toBe(s.broke.id)
    expect(g.values[s.geld.id]).toBe(50)
    expect(s.d.nodes.every((n) => validateNode(n).length === 0)).toBe(true)
  })

  it('Zurück-Knoten führt zur vorherigen Seite', () => {
    const s = shop()
    const back = createNode(s.d, 'back', 'Zurück')
    s.d = addNode(s.d, back, { x: 0, y: 0 }).apply(s.d)
    s.d = setNodeOutput(s.d, s.pay.id, 'out', { kind: 'node', nodeId: back.id })!.apply(s.d)
    let g = startGame(s.d)
    g = { ...g, pageId: s.studio.id }
    g = enterTarget(s.d, g, { kind: 'page', pageId: s.shopPage.id })
    g = followButton(s.d, g, s.button())
    expect(g.pageId).toBe(s.studio.id) // vom Shop zurück ins Studio
    expect(g.values[s.geld.id]).toBe(50)
  })

  it('Springer: mehrere Absprünge landen am selben Landepunkt', () => {
    const s = shop()
    const landing = createNode(s.d, 'landing', 'Feierabend')
    const jumpA = createNode(s.d, 'jump', 'Feierabend')
    const jumpB = createNode(s.d, 'jump', 'Feierabend')
    for (const n of [landing, jumpA, jumpB]) s.d = addNode(s.d, n, { x: 0, y: 0 }).apply(s.d)
    for (const j of [jumpA, jumpB])
      s.d = updateNode(s.d, j.id, { props: { landingId: landing.id } })!.apply(s.d)
    s.d = setNodeOutput(s.d, landing.id, 'out', { kind: 'page', pageId: s.broke.id })!.apply(s.d)
    s.d = setNodeOutput(s.d, s.pay.id, 'out', { kind: 'node', nodeId: jumpA.id })!.apply(s.d)
    const g = followButton(s.d, startGame(s.d), s.button())
    expect(g.pageId).toBe(s.broke.id)
    // „Pleite“ ist über den Landepunkt erreichbar; nur das Studio hängt nicht mehr dran
    expect(checkFlow(s.d).filter((i) => i.kind === 'unreachablePage')).toEqual([
      { kind: 'unreachablePage', pageId: s.studio.id },
    ])
  })

  it('Nach Zeit verzweigen (Wochentag und Tageszeit)', () => {
    let d = emptyProjectData(createProject({ name: 'Zeit' }))
    const pages = ['Start', 'Montag', 'Sonst', 'Morgen', 'Abend'].map((n) => createPage(n))
    for (const p of pages) d = addPage(d, p).apply(d)
    d = updateCalendarSettings(d, {
      ...defaultCalendarSettings(),
      enabled: true,
      unit: 'dayparts',
      startDate: { year: 2026, month: 12, day: 14 }, // Montag
    })!.apply(d)
    const byDay = createNode(d, 'timeBranch', 'Wochentag')
    d = addNode(d, byDay, { x: 0, y: 0 }).apply(d)
    d = updateNode(d, byDay.id, { props: { by: 'weekday' } })!.apply(d)
    d = setNodeOutput(d, byDay.id, 'w0', { kind: 'page', pageId: pages[1]!.id })!.apply(d)
    for (let w = 1; w < 7; w++)
      d = setNodeOutput(d, byDay.id, `w${w}`, { kind: 'page', pageId: pages[2]!.id })!.apply(d)
    let g = startGame(d)
    expect(enterTarget(d, g, { kind: 'node', nodeId: byDay.id }).pageId).toBe(pages[1]!.id)
    g = { ...g, values: { ...g.values, $day: 1 } }
    expect(enterTarget(d, g, { kind: 'node', nodeId: byDay.id }).pageId).toBe(pages[2]!.id)

    const byPart = createNode(d, 'timeBranch', 'Tageszeit')
    expect(byPart.props['by']).toBe('daypart') // Vorschlag passt zur Zeiteinheit
    d = addNode(d, byPart, { x: 0, y: 0 }).apply(d)
    d = setNodeOutput(d, byPart.id, 'p0', { kind: 'page', pageId: pages[3]!.id })!.apply(d)
    d = setNodeOutput(d, byPart.id, 'p2', { kind: 'page', pageId: pages[4]!.id })!.apply(d)
    g = { ...g, values: { ...g.values, $slot: 2 } }
    expect(enterTarget(d, g, { kind: 'node', nodeId: byPart.id }).pageId).toBe(pages[4]!.id)
    // Zeit vorspulen → nächste Tageszeit, dann verzweigen
    const tick = createNode(d, 'time', 'Weiter')
    d = addNode(d, tick, { x: 0, y: 0 }).apply(d)
    d = updateNode(d, tick.id, {
      props: { action: { type: 'time', mode: 'advance', amount: 2, unit: 'parts', target: 0 } },
    })!.apply(d)
    d = setNodeOutput(d, tick.id, 'out', { kind: 'node', nodeId: byPart.id })!.apply(d)
    g = startGame(d) // Morgen
    expect(enterTarget(d, g, { kind: 'node', nodeId: tick.id }).pageId).toBe(pages[4]!.id)
  })

  it('Löschen räumt Verweise auf, Rückgängig stellt alles wieder her', () => {
    const s = shop()
    const before = s.d
    s.d = s.h.execute(s.d, removeNodes(s.d, [s.cond.id])!)
    expect(s.d.nodes.map((n) => n.id)).toEqual([s.pay.id])
    expect((s.button().props as { target: unknown }).target).toBeNull()
    expect(s.d.flow.positions[s.cond.id]).toBeUndefined()
    s.d = s.h.undo(s.d)
    expect(s.d).toEqual(before)
  })

  it('Prüfen findet offene Ausgänge und Absprünge ohne Landepunkt', () => {
    const s = shop()
    const jump = createNode(s.d, 'jump', 'Nirgendwo')
    s.d = addNode(s.d, jump, { x: 0, y: 0 }).apply(s.d)
    s.d = setNodeOutput(s.d, s.cond.id, 'no', null)!.apply(s.d)
    const kinds = checkFlow(s.d).map((i) => i.kind)
    expect(kinds).toContain('nodeOutputOpen')
    expect(kinds).toContain('jumpWithoutLanding')
    expect(kinds).toContain('unreachablePage') // „Pleite“ hängt nicht mehr dran
  })

  it('Umbenennen einer Variable ändert Formeln in Knoten', () => {
    const s = shop()
    s.d = updateVariable(s.d, s.geld.id, { name: 'konto' })!.apply(s.d)
    const cond = s.d.nodes.find((n) => n.id === s.cond.id) as LogicNode
    const pay = s.d.nodes.find((n) => n.id === s.pay.id) as LogicNode
    expect(cond.props['condition']).toBe('konto >= 100')
    expect(
      (pay.props['entries'] as { actions: { formula: string }[] }[])[0]!.actions[0]!.formula,
    ).toBe('konto -= 100')
  })

  it('Endlos-Kreise ohne Seite bleiben nicht hängen', () => {
    const s = shop()
    s.d = setNodeOutput(s.d, s.pay.id, 'out', { kind: 'node', nodeId: s.cond.id })!.apply(s.d)
    s.d = setNodeOutput(s.d, s.cond.id, 'no', { kind: 'node', nodeId: s.cond.id })!.apply(s.d)
    const g = followButton(s.d, startGame(s.d), s.button())
    expect(g.pageId).toBe(s.shopPage.id) // bleibt einfach stehen
  })

  it('Seitenformat 6 → 7: Bilder und Videos behalten ihr Seitenverhältnis', () => {
    const img = createElement('image', ctx, { name: 'Foto' })
    const oldProps = { ...(img.props as Record<string, unknown>) }
    delete oldProps['lockRatio']
    const old = { ...createPage('Alt'), formatVersion: 6, elements: [{ ...img, props: oldProps }] }
    const r = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(
      r.ok && (r.data['elements'] as { props: { lockRatio: boolean } }[])[0]!.props.lockRatio,
    ).toBe(true)
  })

  it('Seitenformat 5 → 6', () => {
    const page = { ...createPage('Alt'), formatVersion: 5 }
    const r = migrateFile(page, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(r.ok && r.data['formatVersion']).toBe(FORMAT_VERSIONS.page)
  })
})

describe('Fälle-Kasten (Etappe 5a)', () => {
  function cameraShop() {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'Fälle' }))
    const run = (c: ReturnType<typeof addNode> | null) => (d = h.execute(d, c!))
    const studio = createPage('Studio')
    const shooting = createPage('Shooting')
    const nothing = createPage('Keine Kamera')
    for (const p of [studio, shooting, nothing]) run(addPage(d, p))
    const geld = createVariable('geld', 'number', 0)
    const dslr = createVariable('dslr', 'bool', false)
    const analog = createVariable('analog', 'bool', false)
    for (const v of [geld, dslr, analog]) run(addVariable(d, v))
    const btn = createElement('button', ctx, { name: 'Shooting' })
    run(addElements(d, studio.id, [btn]))
    const cases = createNode(d, 'cases', 'Honorar')
    run(addNode(d, cases, { x: 0, y: 0 }))
    const [a, b] = (cases.props as { cases: { id: string }[] }).cases
    run(
      updateNode(d, cases.id, {
        props: {
          cases: [
            {
              id: a!.id,
              name: 'DSLR',
              condition: 'dslr',
              actions: [{ type: 'change', formula: 'geld += 60' }],
            },
            {
              id: b!.id,
              name: '',
              condition: 'analog',
              actions: [{ type: 'change', formula: 'geld += 20' }],
            },
          ],
        },
      }),
    )
    run(setButtonTarget(d, studio.id, btn.id, cases.id))
    run(setNodeOutput(d, cases.id, a!.id, { kind: 'page', pageId: shooting.id }))
    run(setNodeOutput(d, cases.id, b!.id, { kind: 'page', pageId: shooting.id }))
    run(setNodeOutput(d, cases.id, 'else', { kind: 'page', pageId: nothing.id }))
    const button = () => d.pages[0]!.elements.find((e) => e.id === btn.id) as PageElement
    return {
      get d() {
        return d
      },
      studio,
      shooting,
      nothing,
      geld,
      dslr,
      analog,
      cases,
      a: a!,
      b: b!,
      button,
    }
  }

  it('erste passende Zeile gewinnt, sonst „Sonst“', () => {
    const s = cameraShop()
    let g = followButton(s.d, startGame(s.d), s.button())
    expect(g.pageId).toBe(s.nothing.id)
    g = {
      ...startGame(s.d),
      values: { ...startGame(s.d).values, [s.analog.id]: true, [s.dslr.id]: true },
    }
    g = followButton(s.d, g, s.button())
    expect(g.pageId).toBe(s.shooting.id)
    expect(g.values[s.geld.id]).toBe(60)
    g = { ...startGame(s.d), values: { ...startGame(s.d).values, [s.analog.id]: true } }
    g = followButton(s.d, g, s.button())
    expect(g.values[s.geld.id]).toBe(20)
    expect(validateNode(s.d.nodes[0])).toEqual([])
  })

  it('Ausgänge zeigen Name oder Bedingung, Prüfen ist sauber, Umbenennen ändert Formeln', () => {
    const s = cameraShop()
    const node = s.d.nodes[0]!
    const outs = nodeOutputs(node, s.d).map((o) => o.text ?? o.labelKey)
    expect(outs).toEqual(['DSLR', 'analog', 'nodes.otherwise'])
    expect(checkFlow(s.d).filter((i) => i.kind === 'nodeOutputOpen')).toEqual([])
    const renamed = new CommandHistory<ProjectData>().execute(
      s.d,
      updateVariable(s.d, s.dslr.id, { name: 'spiegelreflex' })!,
    )
    const props = renamed.nodes[0]!.props as { cases: { condition: string }[] }
    expect(props.cases[0]!.condition).toBe('spiegelreflex')
  })
})
