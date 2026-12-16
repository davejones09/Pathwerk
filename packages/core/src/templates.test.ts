import { describe, expect, it } from 'vitest'
import { CommandHistory, type Command } from './commands'
import { createElement, createPage, validatePage } from './pages'
import { addElements, addPage, deleteElements, updateElements, updatePage } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { migrateFile, PAGE_MIGRATIONS } from './migrations'
import { FORMAT_VERSIONS } from './format'
import {
  addTemplate,
  createTemplate,
  removeTemplate,
  resetBackgroundToTemplate,
  resetToTemplate,
  setPageTemplate,
  updateTemplate,
  validateTemplate,
  migrateTemplate,
} from './templates'

/** Kleiner Helfer: Verlauf, der seinen Zustand selbst mitführt */
function makeHistory(start: ProjectData) {
  const h = new CommandHistory<ProjectData>()
  const box = {
    state: start,
    execute: (cmd: Command<ProjectData>) => void (box.state = h.execute(box.state, cmd)),
    undo: () => void (box.state = h.undo(box.state)),
  }
  return box
}

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function setup() {
  const history = makeHistory(emptyProjectData(createProject({ name: 'X' })))
  const run = (make: (d: ProjectData) => ReturnType<typeof addPage> | null) => {
    const cmd = make(history.state)
    if (!cmd) throw new Error('kein Befehl')
    history.execute(cmd)
  }
  const template = createTemplate('Spiel')
  run((d) => addTemplate(d, template))
  const bar = createElement('text', ctx, { name: 'Statusleiste' })
  const menu = createElement('button', ctx, { name: 'Menü' })
  run((d) => addElements(d, template.id, [bar, menu]))
  const page = createPage('Studio')
  run((d) => addPage(d, page))
  run((d) => setPageTemplate(d, page.id, template.id))
  const pageOf = () => history.state.pages.find((p) => p.id === page.id)!
  const copyOf = (sourceId: string) =>
    pageOf().elements.find((e) => e.fromTemplate?.id === sourceId)!
  return { history, run, template, bar, menu, page, pageOf, copyOf }
}

describe('Layout-Vorlagen', () => {
  it('erste Vorlage wird Standard, Seite bekommt gesperrte Kopien und den Hintergrund', () => {
    const { history, template, pageOf, copyOf, bar } = setup()
    expect(history.state.templates[0]!.isDefault).toBe(true)
    const page = pageOf()
    expect(page.templateId).toBe(template.id)
    expect(page.backgroundLinked).toBe(true)
    expect(page.elements).toHaveLength(2)
    expect(copyOf(bar.id).locked).toBe(true)
    expect(copyOf(bar.id).id).not.toBe(bar.id)
    expect(validatePage(page)).toEqual([])
    expect(validateTemplate(history.state.templates[0])).toEqual([])
  })

  it('Änderungen an der Vorlage landen auf allen unveränderten Seiten – ein Rückgängig-Schritt', () => {
    const { history, run, template, bar, copyOf } = setup()
    run((d) => updateElements(d, template.id, [{ id: bar.id, change: { frame: { x: 10 } } }]))
    expect(copyOf(bar.id).frame.x).toBe(10)
    run((d) => updatePage(d, template.id, { background: { color: '#112233' } }))
    expect(history.state.pages[0]!.background.color).toBe('#112233')
    history.undo()
    history.undo()
    expect(copyOf(bar.id).frame.x).toBe(bar.frame.x)
    expect(history.state.pages[0]!.background.color).not.toBe('#112233')
  })

  it('auf der Seite geänderte Kopie folgt der Vorlage nicht mehr, bis man sie zurücksetzt', () => {
    const { run, template, bar, page, copyOf } = setup()
    const copy = copyOf(bar.id)
    // Entsperren allein trennt nicht
    run((d) => updateElements(d, page.id, [{ id: copy.id, change: { locked: false } }]))
    expect(copyOf(bar.id).fromTemplate!.detached).toBe(false)
    run((d) => updateElements(d, page.id, [{ id: copy.id, change: { frame: { y: 999 } } }]))
    expect(copyOf(bar.id).fromTemplate!.detached).toBe(true)
    run((d) => updateElements(d, template.id, [{ id: bar.id, change: { frame: { y: 5 } } }]))
    expect(copyOf(bar.id).frame.y).toBe(999)
    run((d) => resetToTemplate(d, page.id, [copy.id]))
    expect(copyOf(bar.id).frame.y).toBe(5)
    expect(copyOf(bar.id).fromTemplate!.detached).toBe(false)
    expect(copyOf(bar.id).locked).toBe(true)
  })

  it('Button-Ziele gehören der Seite und bleiben beim Abgleich erhalten', () => {
    const { run, template, menu, page, copyOf } = setup()
    const target = { kind: 'page', pageId: page.id }
    run((d) =>
      updateElements(d, page.id, [{ id: copyOf(menu.id).id, change: { props: { target } } }]),
    )
    expect(copyOf(menu.id).fromTemplate!.detached).toBe(false)
    run((d) =>
      updateElements(d, template.id, [{ id: menu.id, change: { props: { fontSize: 20 } } }]),
    )
    expect(copyOf(menu.id).props['target']).toEqual(target)
    expect(copyOf(menu.id).props['fontSize']).toBe(20)
    // In der Vorlage selbst gibt es kein Ziel
    expect(menu.props['target']).toBeNull()
  })

  it('neue Vorlagen-Elemente kommen hinzu, gelöschte verschwinden', () => {
    const { run, template, bar, pageOf, page } = setup()
    const own = createElement('text', ctx, { name: 'Eigener Text' })
    run((d) => addElements(d, page.id, [own]))
    const logo = createElement('image', ctx, { name: 'Logo' })
    run((d) => addElements(d, template.id, [logo]))
    const names = pageOf().elements.map((e) => e.name)
    expect(names).toEqual(['Statusleiste', 'Menü', 'Logo', 'Eigener Text'])
    run((d) => deleteElements(d, template.id, [bar.id]))
    expect(pageOf().elements.map((e) => e.name)).toEqual(['Menü', 'Logo', 'Eigener Text'])
  })

  it('eigener Hintergrund trennt, Zurücksetzen verbindet wieder', () => {
    const { history, run, template, page } = setup()
    run((d) => updatePage(d, page.id, { background: { color: '#ff0000' } }))
    expect(history.state.pages[0]!.backgroundLinked).toBe(false)
    run((d) => updatePage(d, template.id, { background: { color: '#00ff00' } }))
    expect(history.state.pages[0]!.background.color).toBe('#ff0000')
    run((d) => resetBackgroundToTemplate(d, page.id))
    expect(history.state.pages[0]!.background.color).toBe('#00ff00')
  })

  it('Vorlage entfernen oder löschen: unveränderte Kopien gehen, geänderte bleiben als normale Elemente', () => {
    const { history, run, template, bar, menu, page, copyOf, pageOf } = setup()
    run((d) =>
      updateElements(d, page.id, [{ id: copyOf(bar.id).id, change: { name: 'Meine Leiste' } }]),
    )
    run((d) => removeTemplate(d, template.id))
    expect(history.state.templates).toHaveLength(0)
    expect(pageOf().templateId).toBeNull()
    expect(pageOf().elements.map((e) => e.name)).toEqual(['Meine Leiste'])
    expect(pageOf().elements[0]!.fromTemplate).toBeNull()
    history.undo()
    expect(copyOf(menu.id)).toBeDefined()
    run((d) => setPageTemplate(d, page.id, null))
    expect(pageOf().elements.map((e) => e.name)).toEqual(['Meine Leiste'])
  })

  it('nur eine Standard-Vorlage', () => {
    const { history, run, template } = setup()
    const second = createTemplate('Menü')
    run((d) => addTemplate(d, second))
    expect(history.state.templates[1]!.isDefault).toBe(false)
    run((d) => updateTemplate(d, second.id, { isDefault: true }))
    expect(history.state.templates.find((t) => t.id === template.id)!.isDefault).toBe(false)
    expect(history.state.templates[1]!.isDefault).toBe(true)
  })

  it('alte Vorlagen (Etappe 4½) bekommen beim Öffnen die neuen Element-Felder', () => {
    const t = createTemplate('Alt')
    const button = JSON.parse(
      JSON.stringify(createElement('button', ctx, { name: 'B' })),
    ) as Record<string, unknown> & { props: Record<string, unknown> }
    delete button['animation']
    delete button.props['clickSound']
    delete button.props['transition']
    const old = JSON.parse(JSON.stringify({ ...t, elements: [button] })) as Record<string, unknown>
    delete old['music']
    const upgraded = migrateTemplate(old)
    expect(validateTemplate(upgraded)).toEqual([])
    expect(upgraded['formatVersion']).toBe(1)
  })

  it('Migration 7 → 8: keine Vorlage, keine Stile', () => {
    const old = {
      formatVersion: 7,
      id: 'pag_000000000000',
      name: 'A',
      folder: '',
      background: { color: '#000000', assetId: null, fit: 'cover' },
      height: null,
      alternateLayout: null,
      elements: [createElement('button', ctx, { name: 'B' })].map((el) => {
        const raw = JSON.parse(JSON.stringify(el)) as Record<string, unknown>
        delete raw['fromTemplate']
        const props = raw['props'] as Record<string, unknown>
        delete props['styleId']
        delete props['styleOverrides']
        return raw
      }),
    }
    const result = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(validatePage(result.data)).toEqual([])
    expect(result.data['templateId']).toBeNull()
  })
})

describe('Ausblenden', () => {
  it('Vorlagen-Kopie und Vorlagen-Element lassen sich aus- und wieder einblenden', () => {
    const { run, template, bar, copyOf, history } = setup()
    const id = copyOf(bar.id).id
    run((d) => updateElements(d, history.state.pages[0]!.id, [{ id, change: { hidden: true } }]))
    expect(copyOf(bar.id).hidden).toBe(true)
    run((d) => updateElements(d, history.state.pages[0]!.id, [{ id, change: { hidden: false } }]))
    expect(copyOf(bar.id).hidden).toBe(false)
    run((d) => updateElements(d, template.id, [{ id: bar.id, change: { hidden: true } }]))
    const tpl = () => history.state.templates[0]!.elements.find((e) => e.id === bar.id)!
    expect(tpl().hidden).toBe(true)
    expect(copyOf(bar.id).hidden).toBe(true)
    run((d) => updateElements(d, template.id, [{ id: bar.id, change: { hidden: false } }]))
    expect(tpl().hidden).toBe(false)
    expect(copyOf(bar.id).hidden).toBe(false)
  })
})
