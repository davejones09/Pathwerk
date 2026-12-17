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

describe('Erscheinen per Klick', () => {
  it('nächster Klick-Schritt und Migration 20 → 21', async () => {
    const { nextClickStep, clickStep, defaultAnimation } = await import('./motion')
    const a = (trigger: 'enter' | 'click', step: number) => ({
      ...defaultAnimation(),
      trigger,
      step,
    })
    const list = [a('enter', 1), a('click', 3), a('click', 1), a('click', 3), undefined]
    expect(nextClickStep(list, 0)).toBe(1)
    expect(nextClickStep(list, 1)).toBe(3)
    expect(nextClickStep(list, 3)).toBeNull()
    expect(clickStep(a('enter', 5))).toBeNull()
    expect(isAnimation(a('click', 0))).toBe(false)

    const old = JSON.parse(JSON.stringify(createPage('Alt'))) as Record<string, unknown>
    const el = JSON.parse(
      JSON.stringify(
        createElement('text', { language: 'de', orientation: 'landscape' }, { name: 'T' }),
      ),
    ) as Record<string, unknown>
    el['animation'] = { kind: 'fade', delay: 0, duration: 500 }
    old['elements'] = [el]
    old['formatVersion'] = 20
    const r = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    if (!r.ok) throw new Error('Migration fehlgeschlagen')
    expect(validatePage(r.data)).toEqual([])
    const m = (
      r.data as unknown as { elements: { animation: { trigger: string; kind: string } }[] }
    ).elements[0]!
    expect(m.animation).toMatchObject({ kind: 'fade', trigger: 'enter', step: 1 })
  })
})
