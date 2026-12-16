import { describe, expect, it } from 'vitest'
import { CommandHistory, type Command } from './commands'
import { createElement, createPage } from './pages'
import { addElements, addPage, updateElements } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import type { Id } from './ids'
import {
  addStyleFromElement,
  createStyleFile,
  defaultStyleFor,
  removeStyle,
  resetElementsToStyle,
  setElementsStyle,
  styleUsageCount,
  updateStyleFromElement,
  validateStyleFile,
  withDefaultStyle,
} from './styles'
import { addTemplate, createTemplate, setPageTemplate } from './templates'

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
  const run = (make: (d: ProjectData) => Command<ProjectData> | null) => {
    const cmd = make(history.state)
    if (!cmd) throw new Error('kein Befehl')
    history.execute(cmd)
  }
  const page = createPage('A')
  run((d) => addPage(d, page))
  const a = withDefaultStyle(history.state, createElement('button', ctx, { name: 'A' }))
  const b = withDefaultStyle(history.state, createElement('button', ctx, { name: 'B' }))
  run((d) => addElements(d, page.id, [a, b]))
  const el = (id: string) => history.state.pages[0]!.elements.find((e) => e.id === id)!
  return { history, run, page, a, b, el }
}

describe('Button- und Text-Stile', () => {
  it('frische stile.json hat je einen Standard-Stil und ist gültig', () => {
    const file = createStyleFile()
    expect(file.styles.map((s) => s.elementType)).toEqual(['button', 'text'])
    expect(validateStyleFile(file)).toEqual([])
  })

  it('neue Elemente bekommen den Standard-Stil', () => {
    const { history, a } = setup()
    expect(a.props['styleId']).toBe(defaultStyleFor(history.state, 'button')!.id)
    expect(styleUsageCount(history.state, a.props['styleId'] as never)).toBe(2)
  })

  it('direkte Änderung wird gemerkt und bleibt beim Ändern des Stils erhalten', () => {
    const { run, page, a, b, el } = setup()
    run((d) => updateElements(d, page.id, [{ id: a.id, change: { props: { fontSize: 80 } } }]))
    expect(el(a.id).props['styleOverrides']).toEqual(['fontSize'])
    // B bekommt eine neue Rundung und überträgt sie in den Stil
    run((d) =>
      updateElements(d, page.id, [
        { id: b.id, change: { props: { borderRadius: 2, fontSize: 30 } } },
      ]),
    )
    run((d) => updateStyleFromElement(d, page.id, b.id))
    expect(el(b.id).props['styleOverrides']).toEqual([])
    expect(el(a.id).props['borderRadius']).toBe(2)
    expect(el(a.id).props['fontSize']).toBe(80)
    run((d) => resetElementsToStyle(d, page.id, [a.id]))
    expect(el(a.id).props['fontSize']).toBe(30)
    expect(el(a.id).props['styleOverrides']).toEqual([])
  })

  it('neuer Stil aus einem Element, Stil wechseln und löschen (Aussehen bleibt)', () => {
    const { history, run, page, a, b, el } = setup()
    run((d) => updateElements(d, page.id, [{ id: a.id, change: { props: { bold: false } } }]))
    let styleId = '' as Id
    run((d) => {
      const r = addStyleFromElement(d, page.id, a.id, 'Leise')!
      styleId = r.style.id
      return r.command
    })
    expect(el(a.id).props['styleId']).toBe(styleId)
    run((d) => setElementsStyle(d, page.id, [b.id], styleId))
    expect(el(b.id).props['bold']).toBe(false)
    run((d) => removeStyle(d, styleId))
    expect(el(b.id).props['styleId']).toBeNull()
    expect(el(b.id).props['bold']).toBe(false)
    history.undo()
    expect(el(b.id).props['styleId']).toBe(styleId)
  })

  it('Stil-Änderungen erreichen auch Vorlagen und ihre Kopien', () => {
    const { history, run, page, a } = setup()
    const tpl = createTemplate('V')
    run((d) => addTemplate(d, tpl))
    const t = withDefaultStyle(history.state, createElement('button', ctx, { name: 'Menü' }))
    run((d) => addElements(d, tpl.id, [t]))
    const other = createPage('B')
    run((d) => addPage(d, other))
    run((d) => setPageTemplate(d, other.id, tpl.id))
    run((d) => updateElements(d, page.id, [{ id: a.id, change: { props: { shadow: false } } }]))
    run((d) => updateStyleFromElement(d, page.id, a.id))
    expect(history.state.templates[0]!.elements[0]!.props['shadow']).toBe(false)
    const copy = history.state.pages[1]!.elements[0]!
    expect(copy.props['shadow']).toBe(false)
    expect(copy.fromTemplate!.detached).toBe(false)
  })
})
