import { describe, expect, it } from 'vitest'
import './index'
import { CommandHistory } from './commands'
import {
  createTextLink,
  parseTextLinks,
  stripTextLinks,
  type PageElement,
  type TextProps,
} from './elements'
import { checkFlow, followButton, pageButtons, setButtonTarget, startGame } from './flow'
import { FORMAT_VERSIONS } from './format'
import { PAGE_MIGRATIONS, migrateFile } from './migrations'
import { addElements, addPage } from './page-commands'
import { createElement, createPage, validatePage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, updateVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Text-Buttons', () => {
  it('Text zerlegen und Markierung entfernen', () => {
    expect(parseTextLinks('Geh ins [[Studio|l1]] oder [[nach Hause|l2]].')).toEqual([
      { kind: 'text', text: 'Geh ins ' },
      { kind: 'link', label: 'Studio', id: 'l1' },
      { kind: 'text', text: ' oder ' },
      { kind: 'link', label: 'nach Hause', id: 'l2' },
      { kind: 'text', text: '.' },
    ])
    expect(stripTextLinks('Geh ins [[Studio|l1]].')).toBe('Geh ins Studio.')
  })

  it('verhalten sich wie Buttons: Ablauf, Ziel setzen, Spiel, Prüfen, Umbenennen', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'T' }))
    const start = createPage('Start')
    const studio = createPage('Studio')
    d = h.execute(d, addPage(d, start))
    d = h.execute(d, addPage(d, studio))
    const geld = createVariable('geld', 'number', 10)
    d = h.execute(d, addVariable(d, geld))
    const link = {
      ...createTextLink(),
      actions: [{ type: 'change' as const, formula: 'geld += 5' }],
    }
    const text = createElement('text', ctx, { name: 'Erzähler' })
    text.props = {
      ...text.props,
      text: { de: `Geh ins [[Studio|${link.id}]].` },
      links: [link],
    } as unknown as Record<string, unknown>
    d = h.execute(d, addElements(d, start.id, [text])!)
    expect(validatePage(d.pages[0]!)).toEqual([])

    const buttons = pageButtons(d.pages[0]!)
    expect(buttons).toHaveLength(1)
    expect(buttons[0]!.id).toBe(`${text.id}~${link.id}`)
    expect(buttons[0]!.name).toBe('Erzähler › Studio')
    // Ohne Ziel, aber mit Aktion: keine Warnung „ohne Ziel“, Studio unerreichbar
    expect(checkFlow(d).map((i) => i.kind)).toEqual(['unreachablePage'])

    d = h.execute(d, setButtonTarget(d, start.id, buttons[0]!.id, studio.id)!)
    const stored = (d.pages[0]!.elements[0]!.props as unknown as TextProps).links[0]!
    expect(stored.target).toEqual({ kind: 'page', pageId: studio.id })
    expect(checkFlow(d)).toEqual([])

    let s = startGame(d)
    s = followButton(d, s, pageButtons(d.pages[0]!)[0] as unknown as PageElement)
    expect(s.pageId).toBe(studio.id)
    expect(s.values[geld.id]).toBe(15)

    d = h.execute(d, updateVariable(d, geld.id, { name: 'konto' })!)
    const renamed = (d.pages[0]!.elements[0]!.props as unknown as TextProps).links[0]!
    expect(renamed.actions[0]).toMatchObject({ formula: 'konto += 5' })
  })

  it('alte Seiten bekommen leere Text-Buttons', () => {
    const old = JSON.parse(JSON.stringify(createPage('Alt'))) as Record<string, unknown>
    const el = JSON.parse(JSON.stringify(createElement('text', ctx, { name: 'T' }))) as {
      props: Record<string, unknown>
    }
    delete el.props['links']
    old['elements'] = [el]
    old['formatVersion'] = 21
    const r = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    if (!r.ok) throw new Error('Migration fehlgeschlagen')
    expect(validatePage(r.data)).toEqual([])
  })
})
