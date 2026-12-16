import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { createElement, createPage, validatePage } from './pages'
import { addElements, addPage } from './page-commands'
import { followButton, setButtonTarget, startGame } from './flow'
import { addNode, createNode, setNodeOutput, updateNode } from './nodes'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { createId } from './ids'
import { effectAmount, pickRandom, readVideos } from './video'
import { addVariable, createVariable, updateVariable } from './variables'
import { migrateFile, PAGE_MIGRATIONS } from './migrations'
import { FORMAT_VERSIONS } from './format'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Video & Zufalls-Medium (Etappe 5d)', () => {
  it('Kasten „Video abspielen“ legt das Video in die Warteliste und geht weiter', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'V' }))
    const a = createPage('A')
    const b = createPage('B')
    d = h.execute(d, addPage(d, a))
    d = h.execute(d, addPage(d, b))
    const btn = createElement('button', ctx, { name: 'Weiter' })
    d = h.execute(d, addElements(d, a.id, [btn])!)
    const node = createNode(d, 'video', 'Intro')
    const clip = createId('asset')
    d = h.execute(d, addNode(d, node, { x: 0, y: 0 }))
    d = h.execute(
      d,
      updateNode(d, node.id, { props: { assetId: clip, music: 'pause', skippable: false } })!,
    )
    d = h.execute(d, setNodeOutput(d, node.id, 'out', { kind: 'page', pageId: b.id })!)
    d = h.execute(d, setButtonTarget(d, a.id, btn.id, node.id)!)
    const g = followButton(d, startGame(d), d.pages[0]!.elements[0]!)
    expect(g.pageId).toBe(b.id)
    expect(readVideos(g.values)).toEqual([
      { n: 1, assetId: clip, music: 'pause', skippable: false },
    ])
  })

  it('Zufalls-Medium ist gültig, zählt seine Medien, Effekt-Formeln werden umbenannt', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'Z' }))
    const p = createPage('P')
    d = h.execute(d, addPage(d, p))
    const v = createVariable('skill', 'number', 0)
    d = h.execute(d, addVariable(d, v))
    const ids = [createId('asset'), createId('asset')]
    const el = createElement('randomMedia', ctx, { name: 'Zufall' })
    const withMedia = {
      ...el,
      props: { ...el.props, assetIds: ids, weights: ['', ''], shake: '100 - skill * 10' },
    }
    d = h.execute(d, addElements(d, p.id, [withMedia])!)
    expect(validatePage(d.pages[0]!)).toEqual([])
    d = h.execute(d, updateVariable(d, v.id, { name: 'ruhe' })!)
    expect(d.pages[0]!.elements[0]!.props['shake']).toBe('100 - ruhe * 10')
    expect(pickRandom(ids, () => 0.99)).toBe(ids[1])
    expect(pickRandom([], () => 0.5)).toBeUndefined()
    expect(effectAmount(150, 0)).toBe(100)
    expect(effectAmount('x', 7)).toBe(7)
  })

  it('Migration 10 → 11: Effekte leer, Musik bei Videos leiser', () => {
    const page = createPage('Alt')
    const strip = (type: string, keys: string[]) => {
      const e = JSON.parse(JSON.stringify(createElement(type, ctx, { name: type }))) as {
        props: Record<string, unknown>
      }
      for (const k of keys) delete e.props[k]
      return e
    }
    const result = migrateFile(
      {
        ...page,
        formatVersion: 10,
        elements: [
          strip('image', ['shake', 'quality']),
          strip('video', ['shake', 'quality', 'musicDuring']),
        ],
      },
      PAGE_MIGRATIONS,
      FORMAT_VERSIONS.page,
    )
    expect(result.ok && validatePage(result.data)).toEqual([])
  })
})
