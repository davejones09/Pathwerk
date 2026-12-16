import { describe, expect, it } from 'vitest'
import { defaultCalendarSettings, updateCalendarSettings } from './calendar'
import { CommandHistory } from './commands'
import type { PageElement } from './elements'
import { checkFlow, followButton, startGame, type GameState } from './flow'
import { addElements, addPage, updateElements } from './page-commands'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import {
  addRule,
  createRule,
  moveRule,
  removeRule,
  updateRule,
  validateRule,
  type Rule,
} from './rules'
import { addVariable, createVariable, updateVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function game() {
  let d = emptyProjectData(createProject({ name: 'Regeln' }))
  const studio = createPage('Studio')
  const broke = createPage('Pleite')
  for (const p of [studio, broke]) d = addPage(d, p).apply(d)
  const geld = createVariable('geld', 'number', 1000)
  const zaehler = createVariable('zaehler', 'number', 0)
  for (const v of [geld, zaehler]) d = addVariable(d, v).apply(d)
  d = updateCalendarSettings(d, {
    ...defaultCalendarSettings(),
    enabled: true,
    unit: 'days',
    startDate: { year: 2026, month: 12, day: 14 },
  })!.apply(d)
  const sleep = createElement('button', ctx, { name: 'Schlafen' })
  const spend = createElement('button', ctx, { name: 'Ausgeben' })
  d = addElements(d, studio.id, [sleep, spend])!.apply(d)
  d = updateElements(d, studio.id, [
    {
      id: sleep.id,
      change: {
        props: { actions: [{ type: 'time', mode: 'nextDay', amount: 1, unit: 'days', target: 0 }] },
      },
    },
    { id: spend.id, change: { props: { actions: [{ type: 'change', formula: 'geld -= 2000' }] } } },
  ])!.apply(d)
  const button = (id: string) => d.pages[0]!.elements.find((e) => e.id === id) as PageElement
  const rule = (change: Partial<Rule>): Rule => ({ ...createRule('Regel'), ...change })
  const add = (r: Rule) => (d = addRule(d, r).apply(d))
  return {
    get d() {
      return d
    },
    set d(v: ProjectData) {
      d = v
    },
    studio,
    broke,
    geld,
    zaehler,
    sleep: () => button(sleep.id),
    spend: () => button(spend.id),
    rule,
    add,
  }
}

const value = (s: GameState, id: string) => s.values[id]

describe('Globale Regeln', () => {
  it('„Miete alle 7 Tage“: Wert ändert sich + Bedingung', () => {
    const g = game()
    g.add(
      g.rule({
        name: 'Miete',
        trigger: { kind: 'valueChange', name: 'tag' },
        condition: 'tag % 7 = 0',
        actions: [
          { type: 'change', formula: 'geld -= 300' },
          { type: 'message', text: { de: 'Miete bezahlt, noch {geld} €' } },
        ],
      }),
    )
    let s = startGame(g.d)
    for (let i = 0; i < 5; i++) s = followButton(g.d, s, g.sleep())
    expect(value(s, g.geld.id)).toBe(1000) // Tag 6 → noch nicht
    s = followButton(g.d, s, g.sleep())
    expect(value(s, g.geld.id)).toBe(700)
    expect(s.messages).toEqual(['Miete bezahlt, noch 700 €'])
  })

  it('Spielstart und „nur einmal“ beim Betreten einer Seite', () => {
    const g = game()
    g.add(
      g.rule({
        trigger: { kind: 'start' },
        actions: [{ type: 'change', formula: 'geld = 50' }],
      }),
    )
    g.add(
      g.rule({
        trigger: { kind: 'enterPage', pageId: g.studio.id },
        once: true,
        actions: [{ type: 'message', text: { de: 'Willkommen im Studio!' } }],
      }),
    )
    const s = startGame(g.d)
    expect(value(s, g.geld.id)).toBe(50)
    expect(s.messages).toEqual(['Willkommen im Studio!'])
    expect(s.firedRules).toHaveLength(1)
  })

  it('Regel springt auf eine Seite (Pleite) – der Button-Ziel zählt dann nicht mehr', () => {
    const g = game()
    g.add(
      g.rule({
        trigger: { kind: 'valueChange', name: 'geld' },
        condition: 'geld < 0',
        goto: g.broke.id,
      }),
    )
    const s = followButton(g.d, startGame(g.d), g.spend())
    expect(s.pageId).toBe(g.broke.id)
    expect(s.history).toEqual([g.studio.id])
    // Pleite ist über die Regel erreichbar
    expect(checkFlow(g.d).some((i) => i.kind === 'unreachablePage')).toBe(false)
  })

  it('Ketten von Regeln – und Schutz vor Endlos-Schleifen', () => {
    const g = game()
    g.add(
      g.rule({
        trigger: { kind: 'valueChange', name: 'geld' },
        actions: [{ type: 'change', formula: 'zaehler += 1' }],
      }),
    )
    // reagiert auf sich selbst – würde ohne Schutz ewig laufen
    g.add(
      g.rule({
        trigger: { kind: 'valueChange', name: 'zaehler' },
        actions: [{ type: 'change', formula: 'zaehler += 1' }],
      }),
    )
    const s = followButton(g.d, startGame(g.d), g.spend())
    const n = value(s, g.zaehler.id) as number
    expect(n).toBeGreaterThan(1)
    expect(n).toBeLessThan(10)
  })

  it('Umbenennen einer Variable ändert Auslöser, Bedingung und Aktionen', () => {
    const g = game()
    const r = g.rule({
      trigger: { kind: 'valueChange', name: 'geld' },
      condition: 'geld < 0',
      actions: [{ type: 'change', formula: 'geld = 0' }],
    })
    g.add(r)
    g.d = updateVariable(g.d, g.geld.id, { name: 'konto' })!.apply(g.d)
    expect(g.d.rules[0]).toMatchObject({
      trigger: { name: 'konto' },
      condition: 'konto < 0',
      actions: [{ formula: 'konto = 0' }],
    })
  })

  it('Befehle mit Rückgängig, Prüfung der Datei', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'X' }))
    const a = createRule('A')
    const b = createRule('B')
    d = h.execute(d, addRule(d, a))
    d = h.execute(d, addRule(d, b))
    d = h.execute(d, moveRule(d, b.id, -1)!)
    expect(d.rules.map((r) => r.name)).toEqual(['B', 'A'])
    d = h.execute(d, updateRule(d, a.id, { once: true, enabled: false })!)
    d = h.execute(d, removeRule(d, b.id)!)
    expect(d.rules).toHaveLength(1)
    d = h.undo(h.undo(d))
    expect(d.rules.map((r) => r.name)).toEqual(['B', 'A'])
    expect(d.rules.every((r) => validateRule(r).length === 0)).toBe(true)
    expect(validateRule({ ...a, trigger: { kind: 'gibtsnicht' } })).toContain('trigger')
  })
})
