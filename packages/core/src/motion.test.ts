import { describe, expect, it } from 'vitest'
import { createElement, createPage, validatePage } from './pages'
import { createProject, validateProject } from './project'
import { isAnimation, transitionFor } from './motion'
import { migrateFile, PAGE_MIGRATIONS, PROJECT_MIGRATIONS } from './migrations'
import { FORMAT_VERSIONS } from './format'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Animationen & Übergänge (Etappe 5e)', () => {
  it('Standardwerte und Übergang je Button', () => {
    const project = createProject({ name: 'A' })
    expect(validateProject(project)).toEqual([])
    expect(transitionFor('default', project)).toEqual(project.transition)
    expect(transitionFor('slideLeft', project)).toEqual({ kind: 'slideLeft', duration: 350 })
    expect(isAnimation(createElement('text', ctx, { name: 'T' }).animation)).toBe(true)
    expect(isAnimation({ kind: 'zoom', delay: -1, duration: 100 })).toBe(false)
  })

  it('Migrationen: Projekt 3 → 4 (ohne Übergang), Seite 11 → 12', () => {
    const p = JSON.parse(JSON.stringify(createProject({ name: 'Alt' }))) as Record<string, unknown>
    delete p['transition']
    const pr = migrateFile({ ...p, formatVersion: 3 }, PROJECT_MIGRATIONS, FORMAT_VERSIONS.project)
    expect(pr.ok && pr.data['transition']).toEqual({ kind: 'none', duration: 350 })
    expect(pr.ok && validateProject(pr.data)).toEqual([])
    const b = JSON.parse(JSON.stringify(createElement('button', ctx, { name: 'B' }))) as Record<
      string,
      unknown
    > & { props: Record<string, unknown> }
    delete b['animation']
    delete b.props['transition']
    const pg = migrateFile(
      { ...createPage('Alt'), elements: [b], formatVersion: 11 },
      PAGE_MIGRATIONS,
      FORMAT_VERSIONS.page,
    )
    expect(pg.ok && validatePage(pg.data)).toEqual([])
  })
})
