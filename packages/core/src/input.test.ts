import { describe, expect, it } from 'vitest'
import './index'
import { CommandHistory } from './commands'
import { setValueByName, startGame } from './flow'
import { addElements, addPage } from './page-commands'
import { createElement, createPage, validatePage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, updateVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Eingabefeld', () => {
  it('ist gültig, schreibt Text und Zahlen, Ziel wird beim Umbenennen mitgeändert', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'E' }))
    const p = createPage('Start')
    d = h.execute(d, addPage(d, p))
    const name = createVariable('studio', 'text', '')
    const alter = { ...createVariable('alter', 'number', 18), min: 18, max: 99 }
    d = h.execute(d, addVariable(d, name))
    d = h.execute(d, addVariable(d, alter))
    const input = createElement('input', ctx, { name: 'Name' })
    input.props = { ...input.props, target: 'studio' }
    d = h.execute(d, addElements(d, p.id, [input])!)
    expect(validatePage(d.pages[0]!)).toEqual([])
    expect(input.props['borderRadius']).toBe(25)

    let s = startGame(d)
    s = setValueByName(d, s, 'studio', 'Lichtblick')
    expect(s.values[name.id]).toBe('Lichtblick')
    // Zahl-Variable: getippter Text wird Zahl, Min/Max gelten
    s = setValueByName(d, s, 'alter', '120')
    expect(s.values[alter.id]).toBe(99)

    d = h.execute(d, updateVariable(d, name.id, { name: 'studioname' })!)
    expect(d.pages[0]!.elements[0]!.props['target']).toBe('studioname')
  })
})
