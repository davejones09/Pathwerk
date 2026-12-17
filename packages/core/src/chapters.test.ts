import { describe, expect, it } from 'vitest'
import './index'
import {
  addFlowFrame,
  addFlowTab,
  assignToTab,
  checkChapters,
  createFlowFrame,
  createFlowTab,
  crossTarget,
  removeFlowTab,
  renameFlowTab,
  setChapterJump,
  setCrossChapter,
  tabOfItem,
  updateFlowFrame,
} from './chapters'
import { CommandHistory } from './commands'
import type { PageElement } from './elements'
import { createFlowLayout, setButtonTarget, validateFlowLayout } from './flow'
import { FORMAT_VERSIONS } from './format'
import { FLOW_MIGRATIONS, migrateFile } from './migrations'
import { addLandingFor, addNode, createNode } from './nodes'
import { addElements, addPage } from './page-commands'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Kapitel als Tabs im Ablauf', () => {
  it('Tabs anlegen, umbenennen, Inhalte zuordnen, löschen (Inhalt wandert ins erste)', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'K' }))
    const p1 = createPage('Intro')
    const p2 = createPage('Shooting')
    d = h.execute(d, addPage(d, p1))
    d = h.execute(d, addPage(d, p2))
    const tab = createFlowTab('Shootings')
    d = h.execute(d, addFlowTab(d, tab))
    d = h.execute(d, renameFlowTab(d, tab.id, 'Kapitel 2')!)
    expect(d.flow.tabs.map((t) => t.name)).toEqual(['Kapitel 1', 'Kapitel 2'])
    expect(tabOfItem(d.flow, p2.id)).toBe('tab_1')
    d = h.execute(d, assignToTab(d, [p2.id], tab.id)!)
    expect(tabOfItem(d.flow, p2.id)).toBe(tab.id)
    expect(validateFlowLayout(d.flow)).toEqual([])
    d = h.execute(d, removeFlowTab(d, tab.id)!)
    expect(tabOfItem(d.flow, p2.id)).toBe('tab_1')
    expect(removeFlowTab(d, 'tab_1')).toBeNull() // das letzte bleibt
    d = h.undo(d)!
    expect(tabOfItem(d.flow, p2.id)).toBe(tab.id)
  })

  it('Prüfen warnt bei Sprüngen zwischen Kapiteln ohne Haken', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'K' }))
    const p1 = createPage('Studio')
    const p2 = createPage('Kapitel-2-Start')
    d = h.execute(d, addPage(d, p1))
    d = h.execute(d, addPage(d, p2))
    const btn = createElement('button', ctx, { name: 'Weiter' }) as PageElement
    d = h.execute(d, addElements(d, p1.id, [btn])!)
    d = h.execute(d, setButtonTarget(d, p1.id, btn.id, p2.id)!)
    const tab = createFlowTab('Kapitel 2')
    d = h.execute(d, addFlowTab(d, tab))
    expect(checkChapters(d)).toEqual([])
    d = h.execute(d, assignToTab(d, [p2.id], tab.id)!)
    expect(checkChapters(d).map((i) => i.kind)).toEqual(['chapterButton'])
    expect(crossTarget(d, p1.id, p2.id)).toEqual({ tabId: tab.id, tab: 'Kapitel 2' })
    d = h.execute(d, setCrossChapter(d, p2.id, true)!)
    expect(checkChapters(d)).toEqual([])

    // Absprung → Landepunkt in anderem Kapitel braucht beide Haken
    const jump = createNode(d, 'jump', 'Ab ins Kapitel 2')
    d = h.execute(d, addNode(d, jump, { x: 0, y: 0 }))
    d = h.execute(d, addLandingFor(d, jump.id, 'Kapitel 2 Anfang', { x: 0, y: 300 })!)
    const landing = d.nodes.find((n) => n.type === 'landing')!
    d = h.execute(d, assignToTab(d, [landing.id], tab.id)!)
    expect(checkChapters(d).map((i) => i.kind)).toEqual(['chapterNode'])
    d = h.execute(d, setCrossChapter(d, landing.id, true)!)
    expect(checkChapters(d).map((i) => i.kind)).toEqual(['chapterNode'])
    d = h.execute(d, setChapterJump(d, jump.id, true)!)
    expect(checkChapters(d)).toEqual([])
  })

  it('Rahmen anlegen und ändern; alte ablauf.json wird ergänzt', () => {
    let d = emptyProjectData(createProject({ name: 'K' }))
    const frame = createFlowFrame('tab_1', 10, 20)
    d = addFlowFrame(d, frame).apply(d)
    d = updateFlowFrame(d, frame.id, { title: 'Stadt', width: 50 })!.apply(d)
    expect(d.flow.frames[0]).toMatchObject({ title: 'Stadt', width: 120 })

    const old: Record<string, unknown> = { ...createFlowLayout(), formatVersion: 1 }
    for (const k of ['tabs', 'tabOf', 'frames', 'crossChapter', 'chapterJumps']) delete old[k]
    const r = migrateFile(old, FLOW_MIGRATIONS, FORMAT_VERSIONS.flow)
    if (!r.ok) throw new Error('Migration fehlgeschlagen')
    expect(validateFlowLayout(r.data)).toEqual([])
  })
})
