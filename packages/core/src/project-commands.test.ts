import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { createProject, type Project } from './project'
import { renameProject, setLanguages, setMainLanguage, setOrientation } from './project-commands'

describe('Projekt-Befehle', () => {
  const start = createProject({ name: 'Spiel' })

  it('benennen um und machen es rückgängig', () => {
    const h = new CommandHistory<Project>()
    let p = h.execute(start, renameProject(start, '  Auslöser '))
    expect(p.name).toBe('Auslöser')
    p = h.undo(p)
    expect(p.name).toBe('Spiel')
  })

  it('wechseln das Format', () => {
    const cmd = setOrientation(start, 'portrait')
    expect(cmd.apply(start).orientation).toBe('portrait')
    expect(cmd.revert(cmd.apply(start)).orientation).toBe('landscape')
  })

  it('behalten die Hauptsprache in der Sprachliste', () => {
    expect(setLanguages(start, ['es']).apply(start).languages).toEqual(['de', 'es'])
  })

  it('wechseln die Hauptsprache samt Sprachliste – und zurück', () => {
    const cmd = setMainLanguage(start, 'en')
    const after = cmd.apply(start)
    expect(after.mainLanguage).toBe('en')
    expect(after.languages).toEqual(['de', 'en'])
    expect(cmd.revert(after)).toEqual(start)
  })
})
