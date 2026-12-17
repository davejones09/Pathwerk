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

describe('Standard-Eckrundung für Medien (Davids Wunsch)', () => {
  it('neue Projekte: 25 px; alte Projekte bekommen beim Öffnen 25 px', async () => {
    const { createProject, validateProject } = await import('./project')
    const { migrateFile, PROJECT_MIGRATIONS } = await import('./migrations')
    const { FORMAT_VERSIONS } = await import('./format')
    const p = createProject({ name: 'R' })
    expect(p.mediaRadius).toBe(25)
    const { mediaRadius: _x, ...old } = { ...p, formatVersion: 4 }
    void _x
    const r = migrateFile(old, PROJECT_MIGRATIONS, FORMAT_VERSIONS.project)
    expect(r.ok && r.data['mediaRadius']).toBe(25)
    expect(r.ok && validateProject(r.data)).toEqual([])
  })

  it('Standard-Eckrundung gilt für alle Elemente mit Ecken, außer Arten mit Stil', async () => {
    const { withMediaRadius } = await import('./project-commands')
    const project = { mediaRadius: 12 }
    expect(
      withMediaRadius({ type: 'image', props: { borderRadius: 0 } }, project).props.borderRadius,
    ).toBe(12)
    expect(
      withMediaRadius({ type: 'randomMedia', props: { borderRadius: 0 } }, project).props
        .borderRadius,
    ).toBe(12)
    expect(
      withMediaRadius({ type: 'button', props: { borderRadius: 18 } }, project).props.borderRadius,
    ).toBe(18)
    expect(
      withMediaRadius({ type: 'bar', props: { borderRadius: 4 } }, project).props.borderRadius,
    ).toBe(12)
    expect(
      withMediaRadius({ type: 'dialogBox', props: { borderRadius: 4 } }, project).props
        .borderRadius,
    ).toBe(12)
    expect(withMediaRadius({ type: 'repeater', props: {} }, project).props).toEqual({})
  })
})
