import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { evaluateValue } from './formula'
import {
  addObject,
  addObjectType,
  createField,
  createGameObject,
  createObjectType,
  objectKeyProblem,
  removeObjectType,
  stateKey,
  suggestKey,
  updateObject,
  updateObjectType,
  validateGameObject,
  validateObjectType,
} from './objects'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import {
  addVariable,
  applyAction,
  CONTEXT_KEY,
  createVariable,
  gameEnvironment,
  knownNames,
  listProjectFormulas,
} from './variables'
import { addRule, createRule } from './rules'
import { addElements, addPage } from './page-commands'
import { createElement, createPage } from './pages'
import { addNode, createNode, setNodeOutput, updateNode } from './nodes'
import { followButton, setButtonTarget, startGame } from './flow'
import type { PageElement } from './elements'

function shop() {
  const h = new CommandHistory<ProjectData>()
  let d = emptyProjectData(createProject({ name: 'Objekte' }))
  const run = (c: Parameters<typeof h.execute>[1] | null) => (d = h.execute(d, c!))
  run(addVariable(d, createVariable('geld', 'number', 1000)))
  const kamera = createObjectType('Kamera', '📷')
  const preis = { ...createField('preis'), initial: 100 }
  const besitzt = { ...createField('besitzt', 'bool'), mode: 'state' as const }
  kamera.fields = [preis, besitzt]
  run(addObjectType(d, kamera))
  const profi = createGameObject(kamera, 'profikamera', 'Profi-Kamera', 'de')
  profi.values = { [preis.id]: 900 }
  profi.description = { de: 'Für Profis', en: 'For pros' }
  run(addObject(d, profi))
  const einsteiger = createGameObject(kamera, 'einsteiger', 'Einsteiger', 'de')
  run(addObject(d, einsteiger))
  return {
    h,
    get d() {
      return d
    },
    set d(v) {
      d = v
    },
    kamera,
    preis,
    besitzt,
    profi,
    einsteiger,
  }
}

describe('Personen, Orte & Objekte', () => {
  it('Formeln kennen kamera.feld, Name und Info – Startwert, wenn kein Wert gesetzt ist', () => {
    const s = shop()
    expect(validateObjectType(s.kamera)).toEqual([])
    expect(validateGameObject(s.profi)).toEqual([])
    const env = gameEnvironment(s.d, {})
    expect(evaluateValue('profikamera.preis', env)).toBe(900)
    expect(evaluateValue('einsteiger.preis', env)).toBe(100)
    expect(evaluateValue('profikamera.name', env)).toBe('Profi-Kamera')
    expect(evaluateValue('profikamera.info', env)).toBe('Für Profis')
    expect(evaluateValue('profikamera.besitzt', env)).toBe(false)
    expect(knownNames(s.d)).toContain('profikamera.preis')
  })

  it('„Gilt für“: kurze Namen innerhalb des aktuellen Objekts, Kaufen ändert nur dieses Objekt', () => {
    const s = shop()
    let values: Record<string, unknown> = { [CONTEXT_KEY]: s.profi.id }
    expect(evaluateValue('geld >= preis', gameEnvironment(s.d, values as never))).toBe(true)
    values = applyAction(s.d, values as never, 'geld -= preis')
    values = applyAction(s.d, values as never, 'besitzt = wahr')
    const env = gameEnvironment(s.d, values as never)
    expect(env.get('geld')).toBe(100)
    expect(env.get('profikamera.besitzt')).toBe(true)
    expect(env.get('einsteiger.besitzt')).toBe(false)
    expect(values[stateKey(s.profi.id, s.besitzt.id)]).toBe(true)
    // Ausdrücklich ein anderes Objekt
    expect(gameEnvironment(s.d, values as never, s.einsteiger.id).get('preis')).toBe(100)
    // Feste Felder bleiben fest
    const after = applyAction(s.d, values as never, 'profikamera.preis = 1')
    expect(gameEnvironment(s.d, after).get('profikamera.preis')).toBe(900)
  })

  it('Umbenennen von Kurzname und Feld schreibt alle Formeln um – Rückgängig exakt', () => {
    const s = shop()
    s.d = s.h.execute(
      s.d,
      addRule(s.d, {
        ...createRule('Test'),
        condition: 'profikamera.preis > 0 und preis > 0',
        actions: [{ type: 'change', formula: 'geld -= profikamera.preis' }],
      }),
    )
    const before = s.d
    s.d = s.h.execute(s.d, updateObject(s.d, s.profi.id, { key: 'pro' })!)
    s.d = s.h.execute(
      s.d,
      updateObjectType(s.d, s.kamera.id, {
        fields: s.kamera.fields.map((f) => (f.id === s.preis.id ? { ...f, name: 'kosten' } : f)),
      })!,
    )
    const formulas = listProjectFormulas(s.d).map((f) => f.src)
    expect(formulas).toContain('pro.kosten > 0 und kosten > 0')
    expect(formulas).toContain('geld -= pro.kosten')
    s.d = s.h.undo(s.d)
    s.d = s.h.undo(s.d)
    expect(s.d.rules).toEqual(before.rules)
    expect(s.d.objects).toEqual(before.objects)
  })

  it('Kurznamen prüfen, Vorschlag aus dem Namen, Art nur leer löschbar', () => {
    const s = shop()
    expect(objectKeyProblem(s.d, 'geld')).toBe('taken')
    expect(objectKeyProblem(s.d, 'profikamera')).toBe('taken')
    expect(objectKeyProblem(s.d, 'profikamera', s.profi.id)).toBeNull()
    expect(objectKeyProblem(s.d, 'a.b')).toBe('invalid')
    expect(suggestKey('Profi-Kamera Ü', () => false)).toBe('profikameraue')
    expect(suggestKey('Anna', (k) => k === 'anna')).toBe('anna2')
    expect(removeObjectType(s.d, s.kamera.id)).toBeNull()
  })

  it('„Gilt für“ am Button → aktuelles Objekt; ein Kasten rechnet mit geld -= preis', () => {
    const s = shop()
    const ctx = { language: 'de' as const, orientation: 'landscape' as const }
    let d = s.d
    const run = (c: { apply: (x: ProjectData) => ProjectData } | null) => (d = c!.apply(d))
    const laden = createPage('Laden')
    run(addPage(d, laden))
    const buyPro = { ...createElement('button', ctx, { name: 'Profi' }), context: s.profi.id }
    const buyEin = {
      ...createElement('button', ctx, { name: 'Einsteiger' }),
      context: s.einsteiger.id,
    }
    buyPro.props = { ...buyPro.props, enabledIf: 'geld >= preis und nicht besitzt' }
    buyEin.props = { ...buyEin.props, enabledIf: 'geld >= preis und nicht besitzt' }
    run(addElements(d, laden.id, [buyPro, buyEin]))
    const kauf = createNode(d, 'actions', 'Kaufen')
    run(addNode(d, kauf, { x: 0, y: 0 }))
    run(
      updateNode(d, kauf.id, {
        props: {
          entries: [
            {
              id: 'out',
              name: '',
              context: null,
              actions: [
                { type: 'change', formula: 'geld -= preis' },
                { type: 'change', formula: 'besitzt = wahr' },
              ],
            },
          ],
        },
      }),
    )
    run(setNodeOutput(d, kauf.id, 'out', { kind: 'page', pageId: laden.id }))
    for (const b of [buyPro, buyEin]) run(setButtonTarget(d, laden.id, b.id, kauf.id))
    const lang = { language: 'de' as const, fallbackLanguage: 'de' as const }
    const geld = d.variables.variables[0]!.id
    const btn = (id: string) => d.pages[0]!.elements.find((e) => e.id === id) as PageElement
    let g = startGame(d, undefined, lang)
    g = followButton(d, g, btn(buyPro.id), lang)
    expect(g.values[geld]).toBe(100)
    g = followButton(d, g, btn(buyEin.id), lang)
    expect(g.values[geld]).toBe(0)
    // Beide gekauft → zweiter Klick auf Profi ist gesperrt (besitzt = wahr), Geld bleibt
    g = followButton(d, g, btn(buyPro.id), lang)
    expect(g.values[geld]).toBe(0)
    const env = gameEnvironment(d, g.values)
    expect([env.get('profikamera.besitzt'), env.get('einsteiger.besitzt')]).toEqual([true, true])

    // Kasten mit festem „Gilt für“ ändert nur kurz das aktuelle Objekt
    run(updateNode(d, kauf.id, { context: s.einsteiger.id }))
    g = startGame(d, undefined, lang)
    g = followButton(d, g, btn(buyPro.id), lang)
    expect(g.values[geld]).toBe(900) // 1000 - Einsteiger-Preis 100
    expect(g.values[CONTEXT_KEY]).toBe(s.profi.id)
  })
})

describe('Bilder aus Objekten', () => {
  it('Hauptbild oder Ordner nach Namen', async () => {
    const { objectImages, createImageFolder, createGameObject, createObjectType } =
      await import('./objects')
    const type = createObjectType('Ort')
    const o = createGameObject(type, 'park', 'Park', 'de')
    o.image = 'ast_aaaaaaaaaaaa' as never
    o.folders = [{ ...createImageFolder('Shooting'), assetIds: ['ast_bbbbbbbbbbbb' as never] }]
    const data = { objects: [o] }
    expect(objectImages(data, o.id, null)).toEqual(['ast_aaaaaaaaaaaa'])
    expect(objectImages(data, o.id, 'shooting')).toEqual(['ast_bbbbbbbbbbbb'])
    expect(objectImages(data, o.id, 'Studio')).toEqual([])
    expect(objectImages(data, null, null)).toEqual([])
  })
})

describe('Wiederholer', () => {
  it('kopiert die Zelle je Objekt, filtert, sortiert, verschiebt in Spalten', async () => {
    const { expandRepeaters, repeaterItems } = await import('./repeater')
    const s = shop()
    const ctx = { language: 'de' as const, orientation: 'landscape' as const }
    const box = createElement('repeater', ctx, { name: 'Liste', size: { width: 400, height: 200 } })
    box.frame = { ...box.frame, x: 100, y: 100 }
    box.props = { ...box.props, typeId: s.kamera.id, columns: 2, gapX: 20, gapY: 10 }
    const label = createElement('text', ctx, { name: 'Name', size: { width: 100, height: 40 } })
    label.frame = { ...label.frame, x: 150, y: 150 }
    const outside = createElement('text', ctx, { name: 'Titel', size: { width: 100, height: 40 } })
    outside.frame = { ...outside.frame, x: 1500, y: 900 }
    const page = { elements: [box, label, outside] }
    const r = expandRepeaters(s.d, {}, page)
    expect(r.map((x) => x.element.name)).toEqual(['Name', 'Name', 'Titel'])
    expect(r[0]!.element.context).toBe(s.profi.id)
    expect(r[1]!.element.context).toBe(s.einsteiger.id)
    expect([r[1]!.element.frame.x, r[1]!.element.frame.y]).toEqual([150 + 420, 150])
    // Sortiert nach Preis, nur bezahlbare / noch nicht gekaufte
    const props = { ...(box.props as never as import('./repeater').RepeaterProps) }
    expect(repeaterItems(s.d, {}, { ...props, sortBy: 'preis' }).map((o) => o.key)).toEqual([
      'einsteiger',
      'profikamera',
    ])
    expect(repeaterItems(s.d, {}, { ...props, filter: 'preis < 500' }).map((o) => o.key)).toEqual([
      'einsteiger',
    ])
    const owned = { [stateKey(s.profi.id, s.besitzt.id)]: true }
    expect(
      repeaterItems(s.d, owned, { ...props, filter: 'nicht besitzt' }).map((o) => o.key),
    ).toEqual(['einsteiger'])
  })

  it('wiederholt nur, was über dem Rahmen liegt – Vorlagen-Elemente nie', async () => {
    const { expandRepeaters, repeaterInsertIndex } = await import('./repeater')
    const s = shop()
    const ctx = { language: 'de' as const, orientation: 'landscape' as const }
    const box = createElement('repeater', ctx, { name: 'Liste', size: { width: 400, height: 200 } })
    box.frame = { ...box.frame, x: 100, y: 100 }
    box.props = { ...box.props, typeId: s.kamera.id }
    const at = (name: string) => {
      const el = createElement('text', ctx, { name, size: { width: 100, height: 40 } })
      el.frame = { ...el.frame, x: 150, y: 150 }
      return el
    }
    const below = at('Hintergrund-Text')
    const konto = { ...at('Konto'), fromTemplate: { id: 'x' as never, detached: false } }
    const kontoEdited = { ...at('Konto2'), fromTemplate: { id: 'y' as never, detached: true } }
    const name = at('Name')
    const page = { elements: [konto, below, box, kontoEdited, name] }
    const names = expandRepeaters(s.d, {}, page).map((x) => x.element.name)
    expect(names).toEqual(['Konto', 'Hintergrund-Text', 'Konto2', 'Konto2', 'Name', 'Name'])
    // neuer Wiederholer: über die Vorlagen-Elemente, unter alles andere
    expect(repeaterInsertIndex({ elements: [konto, below, name] })).toBe(1)
    expect(repeaterInsertIndex({ elements: [below, name] })).toBe(0)
  })
})

describe('Prüfen: Objekte', () => {
  it('meldet gelöschtes „Gilt für“, Wiederholer ohne Art oder Inhalt, fehlende Bilder', async () => {
    const { checkObjects } = await import('./object-check')
    const s = shop()
    const ctx = { language: 'de' as const, orientation: 'landscape' as const }
    const page = createPage('P')
    const box = createElement('repeater', ctx, { name: 'Liste' })
    const text = {
      ...createElement('text', ctx, { name: 'T' }),
      context: 'obj_zzzzzzzzzzzz' as never,
    }
    text.frame = { ...text.frame, x: 1500, y: 900, width: 100, height: 40 }
    page.elements = [box, text]
    const objects = s.d.objects.map((o, i) =>
      i === 0 ? { ...o, image: 'ast_gonegonegone' as never } : o,
    )
    const kinds = checkObjects({ ...s.d, pages: [page], objects }).map((i) => i.kind)
    expect(kinds).toEqual(['repeaterNoType', 'repeaterEmpty', 'contextMissing', 'imageMissing'])
    expect(checkObjects(s.d)).toEqual([])
  })
})

describe('Prüfen: Etappe 6', () => {
  it('meldet gelöschte Figuren, Erfolge, Objekte und leere Anzeigen', async () => {
    await import('./index')
    const { checkObjects } = await import('./object-check')
    const s = shop()
    const ctx = { language: 'de' as const, orientation: 'landscape' as const }
    const page = createPage('P')
    const el = (type: string, props: Record<string, unknown>) => {
      const e = createElement(type, ctx, { name: type })
      return { ...e, props: { ...e.props, ...props } }
    }
    page.elements = [
      el('dialogBox', { characterId: 'chr_weg' }),
      el('chart', { source: 'objects', typeId: null }),
      el('chart', { source: 'history', history: '' }),
      el('levelImage', {}),
      el('bar', { value: '' }),
      el('button', {
        actions: [
          { type: 'inventory', objectId: 'obj_weg', mode: 'add', amount: '' },
          { type: 'achievement', achievementId: null },
        ],
      }),
    ]
    const kinds = checkObjects({ ...s.d, pages: [page] }).map((i) => i.kind)
    expect(kinds).toEqual([
      'characterMissing',
      'chartNoType',
      'chartNoHistory',
      'levelImageEmpty',
      'barNoValue',
      'inventoryObjectMissing',
      'achievementMissing',
    ])
  })
})
