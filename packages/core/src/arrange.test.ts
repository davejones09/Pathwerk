import { describe, expect, it } from 'vitest'
import { alignFrames, anchoredFrame, distributeFrames, expandToGroups, extraSpace } from './arrange'
import { BUTTON_STATES, getElementType, resolveButtonLook, type ButtonProps } from './elements'
import { createId } from './ids'
import { PAGE_MIGRATIONS, migrateFile } from './migrations'
import { FORMAT_VERSIONS } from './format'
import { createElement, createPage, validatePage, pageAssetIds } from './pages'

const f = (x: number, y: number, width = 100, height = 50, rotation = 0) => ({
  x,
  y,
  width,
  height,
  rotation,
})
const board = { width: 1920, height: 1080 }
const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Ausrichten', () => {
  it('richtet mehrere Elemente aneinander aus', () => {
    const frames = [f(10, 0), f(200, 100, 300)]
    expect(alignFrames(frames, 'left', board).map((x) => x.x)).toEqual([10, 10])
    expect(alignFrames(frames, 'right', board).map((x) => x.x)).toEqual([400, 200])
    expect(alignFrames(frames, 'center', board).map((x) => x.x)).toEqual([205, 105])
    expect(alignFrames(frames, 'bottom', board).map((x) => x.y)).toEqual([100, 100])
  })
  it('richtet ein einzelnes Element an der Arbeitsfläche aus', () => {
    expect(alignFrames([f(10, 10)], 'center', board)[0]).toMatchObject({ x: 910 })
    expect(alignFrames([f(10, 10)], 'bottom', board)[0]).toMatchObject({ y: 1030 })
  })
  it('berücksichtigt gedrehte Elemente', () => {
    // 100 × 50 um 90° gedreht ist 50 breit; linke Kante liegt bei x + 25
    expect(alignFrames([f(0, 0, 100, 50, 90)], 'left', board)[0]).toMatchObject({ x: -25 })
  })
})

describe('Verteilen', () => {
  it('setzt gleiche Abstände, die äußeren bleiben', () => {
    const frames = [f(0, 0), f(500, 0), f(130, 0)]
    expect(distributeFrames(frames, 'horizontal').map((x) => x.x)).toEqual([0, 500, 250])
  })
  it('braucht mindestens drei Elemente', () => {
    expect(distributeFrames([f(0, 0), f(9, 0)], 'vertical').map((x) => x.y)).toEqual([0, 0])
    // Zwei Elemente: gleichmäßig über die Seite – gleiche Abstände zum Rand und zueinander
    const two = distributeFrames([f(500, 0), f(0, 0)], 'horizontal', { width: 1000, height: 500 })
    const w = two[0]!.width
    const gap = (1000 - 2 * w) / 3
    expect(two.map((x) => x.x)).toEqual([Math.round(gap * 2 + w), Math.round(gap)])
  })
})

describe('Verankern', () => {
  it('berechnet den zusätzlichen Platz auf breiteren Bildschirmen', () => {
    expect(extraSpace(board, { width: 2560, height: 1080 })).toEqual({ x: 640, y: 0, scale: 1 })
  })
  it('hält Elemente am Rand, in der Mitte oder zieht sie mit', () => {
    const frame = f(1700, 50, 200, 100)
    const extra = { x: 640, y: 0 }
    expect(anchoredFrame(frame, { horizontal: 'end', vertical: 'start' }, extra).x).toBe(2020)
    expect(anchoredFrame(frame, { horizontal: 'start', vertical: 'start' }, extra).x).toBe(1380)
    expect(anchoredFrame(frame, { horizontal: 'center', vertical: 'center' }, extra).x).toBe(1700)
    expect(
      anchoredFrame(frame, { horizontal: 'stretch', vertical: 'center' }, extra),
    ).toMatchObject({ x: 1380, width: 840 })
  })
})

describe('Gruppen', () => {
  it('erweitert die Auswahl auf die ganze Gruppe', () => {
    const g = createId('group')
    const a = { ...createElement('text', ctx, { name: 'A' }), groupId: g }
    const b = { ...createElement('text', ctx, { name: 'B' }), groupId: g }
    const c = createElement('text', ctx, { name: 'C' })
    expect(expandToGroups([a, b, c], [a.id])).toEqual([a.id, b.id])
    expect(expandToGroups([a, b, c], [c.id])).toEqual([c.id])
  })
})

describe('Button und Video', () => {
  it('sind gültig und nennen ihre Medien', () => {
    const page = createPage('A')
    const img = createId('asset')
    const vid = createId('asset')
    const button = createElement('button', ctx, { name: 'Start' })
    const video = createElement('video', ctx, { name: 'Intro' })
    page.elements.push(
      {
        ...button,
        props: {
          ...button.props,
          hover: { ...(button.props as unknown as ButtonProps).hover, imageAssetId: img },
        },
      },
      { ...video, props: { ...video.props, assetId: vid } },
    )
    expect(validatePage(page)).toEqual([])
    expect(pageAssetIds(page).sort()).toEqual([img, vid].sort())
    expect(getElementType('video')?.labelKey).toBe('elements.video')
  })

  it('übernimmt fehlende Zustandswerte vom Normalzustand', () => {
    const p = createElement('button', ctx, { name: 'B' }).props as unknown as ButtonProps
    expect(resolveButtonLook(p, 'hover')).toMatchObject({
      backgroundColor: '#d96a1d',
      textColor: '#ffffff',
      scale: 1.04,
    })
    expect(resolveButtonLook(p, 'disabled')).toMatchObject({ textColor: '#b8b8b8', opacity: 0.8 })
    expect(BUTTON_STATES).toHaveLength(4)
  })
})

describe('Migration Seiten 1 → 2', () => {
  it('ergänzt Verankerung und Gruppe', () => {
    const page = createPage('Alt')
    const { anchor: _a, groupId: _g, ...oldElement } = createElement('text', ctx, { name: 'T' })
    void _a
    void _g
    const old = { ...page, formatVersion: 1, elements: [oldElement] }
    const result = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(validatePage(result.data)).toEqual([])
    expect((result.data['elements'] as { anchor: unknown }[])[0]?.anchor).toEqual({
      horizontal: 'center',
      vertical: 'center',
    })
  })
})
