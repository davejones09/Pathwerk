import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import type { PageElement } from './elements'
import { FORMAT_VERSIONS } from './format'
import { checkFlow, followButton, setButtonTarget, startGame } from './flow'
import { NODE_MIGRATIONS, migrateFile } from './migrations'
import {
  addNode,
  createNode,
  nodeInputs,
  nodeOutputs,
  removeActionsEntry,
  setNodeOutput,
  targetFromId,
  targetKey,
  updateNode,
  validateNode,
} from './nodes'
import type { Id } from './ids'
import { addElements, addPage } from './page-commands'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }
const lang = { language: 'de' as const, fallbackLanguage: 'de' as const }

describe('„Werte ändern“ mit mehreren Einträgen', () => {
  function camShop() {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'Laden' }))
    const run = (c: ReturnType<typeof addNode> | null) => (d = h.execute(d, c!))
    const shop = createPage('Shop')
    run(addPage(d, shop))
    run(addVariable(d, createVariable('geld', 'number', 1000)))
    run(addVariable(d, createVariable('kamera', 'number', 0)))
    const a = createElement('button', ctx, { name: 'Einsteiger' })
    const b = createElement('button', ctx, { name: 'Profi' })
    run(addElements(d, shop.id, [a, b]))
    const buy = createNode(d, 'actions', 'Kamera kaufen')
    run(addNode(d, buy, { x: 0, y: 0 }))
    run(
      updateNode(d, buy.id, {
        props: {
          entries: [
            {
              id: 'out',
              name: 'Einsteiger',
              actions: [
                { type: 'change', formula: 'geld -= 250' },
                { type: 'change', formula: 'kamera = 1' },
              ],
            },
            {
              id: 'e2',
              name: 'Profi',
              actions: [
                { type: 'change', formula: 'geld -= 900' },
                { type: 'change', formula: 'kamera = 2' },
              ],
            },
          ],
        },
      }),
    )
    run(setButtonTarget(d, shop.id, a.id, `${buy.id}#out` as Id))
    run(setButtonTarget(d, shop.id, b.id, `${buy.id}#e2` as Id))
    run(setNodeOutput(d, buy.id, 'out', { kind: 'page', pageId: shop.id }))
    run(setNodeOutput(d, buy.id, 'e2', { kind: 'page', pageId: shop.id }))
    const btn = (id: Id) => d.pages[0]!.elements.find((e) => e.id === id) as PageElement
    return {
      h,
      get d() {
        return d
      },
      set d(v) {
        d = v
      },
      buy,
      a,
      b,
      btn,
    }
  }

  it('jeder Eintrag hat eigenen Ein- und Ausgang; Buttons laufen über ihren Eintrag', () => {
    const s = camShop()
    const node = s.d.nodes[0]!
    expect(nodeInputs(node).map((i) => i.text)).toEqual(['Einsteiger', 'Profi'])
    expect(nodeOutputs(node, s.d).map((o) => o.id)).toEqual(['out', 'e2'])
    expect(validateNode(node)).toEqual([])
    const geld = s.d.variables.variables[0]!.id
    const kamera = s.d.variables.variables[1]!.id
    let g = startGame(s.d, undefined, lang)
    g = followButton(s.d, g, s.btn(s.b.id), lang)
    expect([g.values[geld], g.values[kamera]]).toEqual([100, 2])
    g = startGame(s.d, undefined, lang)
    g = followButton(s.d, g, s.btn(s.a.id), lang)
    expect([g.values[geld], g.values[kamera]]).toEqual([750, 1])
    expect(checkFlow(s.d)).toEqual([])
  })

  it('Ziel-Schlüssel „Kasten#Eintrag“ hin und zurück', () => {
    const t = targetFromId('nod_abcdefghijkl#e2')
    expect(t).toEqual({ kind: 'node', nodeId: 'nod_abcdefghijkl', input: 'e2' })
    expect(targetKey(t)).toBe('nod_abcdefghijkl#e2')
  })

  it('Eintrag löschen räumt Verweise auf, Rückgängig stellt alles wieder her', () => {
    const s = camShop()
    const before = s.d
    s.d = s.h.execute(s.d, removeActionsEntry(s.d, s.buy.id, 'e2')!)
    expect((s.d.nodes[0]!.props['entries'] as unknown[]).length).toBe(1)
    expect(s.d.nodes[0]!.next['e2']).toBeUndefined()
    expect((s.btn(s.b.id).props as { target: unknown }).target).toBeNull()
    expect((s.btn(s.a.id).props as { target: unknown }).target).not.toBeNull()
    s.d = s.h.undo(s.d)
    expect(s.d.pages).toEqual(before.pages)
    expect(s.d.nodes).toEqual(before.nodes)
  })

  it('Migration: alte Kästen werden zu einem Eintrag, Verbindung „Weiter“ bleibt', () => {
    const old = {
      formatVersion: 1,
      id: 'nod_abcdefghijkl',
      type: 'actions',
      name: 'Bezahlen',
      props: { actions: [{ type: 'change', formula: 'geld -= 1' }] },
      next: { out: { kind: 'page', pageId: 'pag_abcdefghijkl' } },
    }
    const r = migrateFile(old, NODE_MIGRATIONS, FORMAT_VERSIONS.node)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.data['props']).toEqual({
      entries: [
        { id: 'out', name: '', actions: [{ type: 'change', formula: 'geld -= 1' }], context: null },
      ],
    })
    expect(r.data['context']).toBeNull()
    expect(validateNode(r.data)).toEqual([])
    expect(nodeInputs(r.data as never)).toEqual([])
  })
})

describe('Prüfen: Zeit doppelt vorgespult (Davids Testspiel)', () => {
  it('Button mit „Zeit vorspulen“ → Kasten „Zeit vorspulen“ wird gemeldet', async () => {
    const { checkFlow: check, setButtonTarget: target } = await import('./flow')
    let d = emptyProjectData(createProject({ name: 'Zeit' }))
    const a = createPage('Altstadt')
    const b = createPage('Studio')
    d = addPage(d, a)!.apply(d)
    d = addPage(d, b)!.apply(d)
    const btn = createElement('button', ctx, { name: 'Studio' })
    btn.props = {
      ...btn.props,
      actions: [{ type: 'time', mode: 'advance', amount: 1, unit: 'parts', target: 0 }],
    }
    d = addElements(d, a.id, [btn])!.apply(d)
    const time = createNode(d, 'time', 'Zeit vorspulen')
    d = addNode(d, time, { x: 0, y: 0 })!.apply(d)
    d = setNodeOutput(d, time.id, 'out', { kind: 'page', pageId: b.id })!.apply(d)
    d = target(d, a.id, btn.id, time.id)!.apply(d)
    expect(check(d).map((i) => i.kind)).toContain('doubleTime')
    d = target(d, a.id, btn.id, b.id)!.apply(d)
    expect(check(d).map((i) => i.kind)).not.toContain('doubleTime')
  })
})
