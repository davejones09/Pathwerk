import { describe, expect, it } from 'vitest'
import { checkMedia } from './media-check'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import { createId } from './ids'
import { createNode } from './nodes'
import { createRule } from './rules'
import './sounds'
import './video'
import './music'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Prüfen: fehlende Medien (Etappe 5g)', () => {
  it('findet gelöschte und nicht gewählte Medien überall', () => {
    const gone = createId('asset')
    const data = emptyProjectData({ ...createProject({ name: 'M' }), clickSound: gone })
    const page = createPage('P')
    const img = createElement('image', ctx, { name: 'Bild' })
    img.props = { ...img.props, assetId: gone }
    const btn = createElement('button', ctx, { name: 'B' })
    btn.props = {
      ...btn.props,
      clickSound: gone,
      actions: [{ type: 'sound', assetId: null, music: 'keep', volume: 100 }],
    }
    page.elements = [img, btn]
    page.music = { mode: 'play', tracks: [gone], shuffle: false, loop: true, fade: 0 }
    const node = createNode(data, 'video', 'V')
    const rule = createRule('R')
    rule.actions = [{ type: 'video', assetId: gone, music: 'pause', skippable: true } as never]
    const issues = checkMedia({ ...data, pages: [page], nodes: [node], rules: [rule] })
    const summary = issues.map((i) => `${i.kind}:${i.media}:${i.location.where}`)
    expect(summary).toEqual([
      'missing:sound:clickSound',
      'missing:music:music',
      'missing:image:asset',
      'missing:sound:clickSound',
      'empty:sound:actions[0]',
      'empty:video:assetId',
      'missing:video:actions[0]',
    ])
  })

  it('alles vorhanden → keine Meldung', () => {
    const data = emptyProjectData(createProject({ name: 'M' }))
    expect(checkMedia({ ...data, pages: [createPage('P')] })).toEqual([])
  })
})
