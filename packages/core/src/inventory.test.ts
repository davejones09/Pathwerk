import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { runActions } from './actions'
import { createElement, createPage } from './pages'
import { addElements, addPage } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import {
  addObject,
  addObjectType,
  createGameObject,
  createObjectType,
  inventoryCount,
} from './objects'
import { applyAction, CONTEXT_KEY, gameEnvironment, initialValues } from './variables'
import { evaluateCondition, evaluateValue } from './formula'
import { expandRepeaters, repeaterItems } from './repeater'
import { setRandomSource } from './random'
import './inventory'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function setup() {
  const h = new CommandHistory<ProjectData>()
  let d = emptyProjectData(createProject({ name: 'Inventar' }))
  const run = (c: Parameters<typeof h.execute>[1] | null) => (d = h.execute(d, c!))
  const zubehoer = createObjectType('Zubehör')
  run(addObjectType(d, zubehoer))
  const akku = createGameObject(zubehoer, 'akku', 'Akku', 'de')
  const objektiv = createGameObject(zubehoer, 'objektiv', 'Objektiv', 'de')
  run(addObject(d, akku))
  run(addObject(d, objektiv))
  return {
    run,
    akku,
    objektiv,
    zubehoer,
    get d() {
      return d
    },
  }
}

const rt = (data: ProjectData, values: Record<string, unknown>) => ({
  data,
  values: values as never,
  messages: [],
  language: 'de' as const,
  fallbackLanguage: 'de' as const,
})

describe('Inventar (Etappe 6c)', () => {
  it('Formeln: akku.anzahl lesen und ändern, nie unter 0, im Objekt kurz anzahl', () => {
    const s = setup()
    let v = initialValues(s.d.variables.variables)
    expect(evaluateValue('akku.anzahl', gameEnvironment(s.d, v))).toBe(0)
    v = applyAction(s.d, v, 'akku.anzahl += 2')
    expect(inventoryCount(v, s.akku.id)).toBe(2)
    expect(evaluateCondition('akku.anzahl >= 2', gameEnvironment(s.d, v))).toBe(true)
    v = applyAction(s.d, v, 'akku.anzahl -= 5')
    expect(inventoryCount(v, s.akku.id)).toBe(0)
    // Im Objekt („Gilt für“): kurz `anzahl`
    v = applyAction(s.d, { ...v, [CONTEXT_KEY]: s.objektiv.id }, 'anzahl += 1')
    expect(inventoryCount(v, s.objektiv.id)).toBe(1)
    expect(evaluateValue('anzahl', gameEnvironment(s.d, v))).toBe(1)
  })

  it('Aktion „Inventar“: hinzufügen, wegnehmen, festlegen, aktuelles Objekt, Formel als Menge', () => {
    const s = setup()
    const base = initialValues(s.d.variables.variables)
    let r = runActions(
      [
        { type: 'inventory', objectId: s.akku.id, mode: 'add', amount: '' },
        { type: 'inventory', objectId: s.akku.id, mode: 'add', amount: '3' },
        { type: 'inventory', objectId: s.akku.id, mode: 'remove', amount: '1' },
      ],
      rt(s.d, base),
    )
    expect(inventoryCount(r.values, s.akku.id)).toBe(3)
    r = runActions(
      [{ type: 'inventory', objectId: null, mode: 'set', amount: '7' }],
      rt(s.d, { ...r.values, [CONTEXT_KEY]: s.objektiv.id }),
    )
    expect(inventoryCount(r.values, s.objektiv.id)).toBe(7)
    setRandomSource(() => 0.99)
    r = runActions(
      [{ type: 'inventory', objectId: s.akku.id, mode: 'add', amount: 'zufall(1, 3)' }],
      rt(s.d, r.values),
    )
    setRandomSource()
    expect(inventoryCount(r.values, s.akku.id)).toBe(6)
  })

  it('Wiederholer zeigt nur, was im Inventar ist', () => {
    const s = setup()
    const page = createPage('Tasche')
    s.run(addPage(s.d, page))
    const box = createElement('repeater', ctx, { name: 'Liste' })
    box.props = { ...box.props, typeId: s.zubehoer.id, filter: 'anzahl > 0' }
    const label = createElement('text', ctx, { name: 'Zeile', size: { width: 100, height: 40 } })
    label.frame = { ...label.frame, x: box.frame.x + 10, y: box.frame.y + 10 }
    s.run(addElements(s.d, page.id, [box, label]))
    let v = initialValues(s.d.variables.variables)
    expect(repeaterItems(s.d, v, box.props as never)).toHaveLength(0)
    v = applyAction(s.d, v, 'objektiv.anzahl = 1')
    expect(repeaterItems(s.d, v, box.props as never).map((o) => o.key)).toEqual(['objektiv'])
    expect(expandRepeaters(s.d, v, s.d.pages[0]!).map((x) => x.element.name)).toEqual(['Zeile'])
  })
})
