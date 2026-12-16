import { describe, expect, it } from 'vitest'
import {
  addCalendarEvent,
  createCalendarEvent,
  defaultCalendarSettings,
  updateCalendarSettings,
} from './calendar'
import { addElements, addPage, updateElements } from './page-commands'
import { createElement, createPage } from './pages'
import { addNode, createNode, updateNode } from './nodes'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import { addRule, createRule } from './rules'
import { checkProjectFormulas, isPageLocation, usageCounts, valueUsage } from './usage'
import { addVariable, createVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function project() {
  let d = emptyProjectData(createProject({ name: 'Übersicht' }))
  const page = createPage('Shop')
  d = addPage(d, page).apply(d)
  for (const v of [createVariable('geld'), createVariable('ruf')]) d = addVariable(d, v).apply(d)
  const buy = createElement('button', ctx, { name: 'Kaufen' })
  const label = createElement('text', ctx, { name: 'Konto' })
  d = addElements(d, page.id, [buy, label])!.apply(d)
  d = updateElements(d, page.id, [
    {
      id: buy.id,
      change: {
        props: { enabledIf: 'geld >= 100', actions: [{ type: 'change', formula: 'geld -= 100' }] },
      },
    },
    { id: label.id, change: { props: { text: { de: 'Konto: {geld} € · {gled}' } } } },
  ])!.apply(d)
  const node = createNode(d, 'condition', 'Berühmt?')
  d = addNode(d, node, { x: 0, y: 0 }).apply(d)
  d = updateNode(d, node.id, { props: { condition: 'ruf > 50 und' } })!.apply(d)
  d = addRule(d, {
    ...createRule('Miete'),
    trigger: { kind: 'valueChange', name: 'tag' },
    actions: [{ type: 'change', formula: 'geld -= 300' }],
  }).apply(d)
  d = updateCalendarSettings(d, { ...defaultCalendarSettings(), enabled: true })!.apply(d)
  d = addCalendarEvent(d, {
    ...createCalendarEvent('Lohn'),
    actions: [{ type: 'change', formula: 'geld += ruf' }],
  }).apply(d)
  return { d, page, buy, label, node }
}

describe('Übersicht & Prüfung', () => {
  it('findet, wo geld gelesen und geändert wird – auf Seiten, in Regeln und Ereignissen', () => {
    const { d, buy, label } = project()
    const uses = valueUsage(d, 'Geld')
    const writes = uses.filter((u) => u.access === 'write')
    const reads = uses.filter((u) => u.access === 'read')
    expect(writes).toHaveLength(3) // Button-Aktion, Regel, Ereignis
    expect(
      reads
        .map((u) => (isPageLocation(u.location) ? u.location.elementId : u.location.kind))
        .sort(),
    ).toEqual([buy.id, label.id].sort())
    expect(writes.some((u) => !isPageLocation(u.location) && u.location.kind === 'rule')).toBe(true)
    const counts = usageCounts(d)
    expect(counts.get('geld')).toEqual({ reads: 2, writes: 3 })
    expect(counts.get('ruf')).toEqual({ reads: 1, writes: 0 }) // Ereignis (die kaputte Bedingung im Kasten zählt nicht)
    expect(counts.get('tag')).toEqual({ reads: 1, writes: 0 }) // Auslöser der Regel
  })

  it('Prüfen findet Tippfehler und kaputte Formeln mit Erklärung', () => {
    const { d, node, label } = project()
    const issues = checkProjectFormulas(d, 'de')
    expect(issues).toHaveLength(2)
    const typo = issues.find((i) => isPageLocation(i.location) && i.location.elementId === label.id)
    expect(typo?.message).toContain('Meintest du „geld“?')
    expect(issues.some((i) => !isPageLocation(i.location) && i.location.id === node.id)).toBe(true)
  })
})
