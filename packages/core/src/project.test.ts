import { describe, expect, it } from 'vitest'
import { FORMAT_VERSION } from './format'
import { createProject, normalizeLanguages, validateProject } from './project'

describe('createProject', () => {
  it('legt ein gültiges Projekt an', () => {
    const p = createProject({ name: '  Auslöser  ' }, new Date('2026-12-15T10:00:00Z'))
    expect(p.name).toBe('Auslöser')
    expect(p.formatVersion).toBe(FORMAT_VERSION)
    expect(p.languages).toEqual(['de'])
    expect(p.orientation).toBe('landscape')
    expect(p.createdAt).toBe('2026-12-15T10:00:00.000Z')
    expect(validateProject(p)).toEqual([])
  })

  it('nimmt die Hauptsprache immer in die Sprachliste auf', () => {
    const p = createProject({ name: 'X', mainLanguage: 'en', languages: ['es'] })
    expect(p.languages).toEqual(['en', 'es'])
  })
})

describe('normalizeLanguages', () => {
  it('sortiert fest und entfernt Doppelte', () => {
    expect(normalizeLanguages(['es', 'de', 'es'], 'de')).toEqual(['de', 'es'])
  })
})

describe('validateProject', () => {
  it('findet Fehler', () => {
    const p = { ...createProject({ name: 'X' }), name: '', orientation: 'schräg' }
    expect(validateProject(p)).toEqual(['name', 'orientation'])
  })
  it('lehnt Nicht-Objekte ab', () => {
    expect(validateProject(null)).toEqual(['not-an-object'])
  })
  it('verlangt die Hauptsprache in der Sprachliste', () => {
    const p = { ...createProject({ name: 'X' }), languages: ['en'] }
    expect(validateProject(p)).toEqual(['languages'])
  })
})
