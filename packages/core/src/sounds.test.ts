import { describe, expect, it } from 'vitest'
import { runActions } from './actions'
import { createElement, validatePage, createPage } from './pages'
import { createProject, validateProject } from './project'
import { emptyProjectData } from './project-defaults'
import { createId } from './ids'
import { clickSoundOf, queueSound, readSounds } from './sounds'
import { migrateFile, PAGE_MIGRATIONS, PROJECT_MIGRATIONS } from './migrations'
import { FORMAT_VERSIONS } from './format'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Sounds (Etappe 5c)', () => {
  it('Warteliste zählt hoch und behält nur die letzten', () => {
    const a = createId('asset')
    let v = {}
    for (let i = 0; i < 12; i++) v = queueSound(v, a, 'duck', 0.5)
    const list = readSounds(v)
    expect(list).toHaveLength(8)
    expect(list.at(-1)).toMatchObject({ n: 12, assetId: a, music: 'duck', volume: 0.5 })
  })

  it('Aktion „Sound“ legt den Sound in die Warteliste', () => {
    const a = createId('asset')
    const data = emptyProjectData(createProject({ name: 'S' }))
    const rt = runActions([{ type: 'sound', assetId: a, music: 'pause', volume: 80 }], {
      data,
      values: {},
      messages: [],
      language: 'de',
      fallbackLanguage: 'de',
    })
    expect(readSounds(rt.values)).toEqual([{ n: 1, assetId: a, music: 'pause', volume: 0.8 }])
  })

  it('Klicksound: Standard des Projekts, keiner oder eigener', () => {
    const std = createId('asset')
    const own = createId('asset')
    const project = { ...createProject({ name: 'S' }), clickSound: std }
    const b = createElement('button', ctx, { name: 'B' })
    expect(clickSoundOf(b, project)).toBe(std)
    expect(clickSoundOf({ ...b, props: { ...b.props, clickSound: 'none' } }, project)).toBeNull()
    expect(clickSoundOf({ ...b, props: { ...b.props, clickSound: own } }, project)).toBe(own)
    expect(validateProject(project)).toEqual([])
  })

  it('Migrationen: Projekt 2 → 3, Seite 9 → 10', () => {
    const p = JSON.parse(JSON.stringify(createProject({ name: 'Alt' }))) as Record<string, unknown>
    delete p['clickSound']
    const pr = migrateFile({ ...p, formatVersion: 2 }, PROJECT_MIGRATIONS, FORMAT_VERSIONS.project)
    expect(pr.ok && validateProject(pr.data)).toEqual([])
    const page = createPage('Alt')
    const b = JSON.parse(JSON.stringify(createElement('button', ctx, { name: 'B' }))) as {
      props: Record<string, unknown>
    }
    delete b.props['clickSound']
    const pg = migrateFile(
      { ...page, elements: [b], formatVersion: 9 },
      PAGE_MIGRATIONS,
      FORMAT_VERSIONS.page,
    )
    expect(pg.ok && validatePage(pg.data)).toEqual([])
  })
})
