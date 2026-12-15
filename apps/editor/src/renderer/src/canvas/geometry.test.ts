import { describe, expect, it } from 'vitest'
import {
  boundsOf,
  fitSize,
  resizeFrame,
  rotationFor,
  snapMove,
  snapTargets,
  snapValue,
} from './geometry'

const frame = (x: number, y: number, width: number, height: number, rotation = 0) => ({
  x,
  y,
  width,
  height,
  rotation,
})

describe('Größe ändern', () => {
  it('zieht die rechte untere Ecke, die linke obere bleibt stehen', () => {
    expect(resizeFrame(frame(100, 100, 200, 100), 'se', { x: 400, y: 300 }, false)).toEqual(
      frame(100, 100, 300, 200),
    )
  })
  it('zieht die linke Kante, die rechte bleibt stehen', () => {
    expect(resizeFrame(frame(100, 100, 200, 100), 'w', { x: 50, y: 999 }, false)).toEqual(
      frame(50, 100, 250, 100),
    )
  })
  it('behält mit Umschalt das Seitenverhältnis', () => {
    expect(resizeFrame(frame(0, 0, 200, 100), 'se', { x: 400, y: 120 }, true)).toEqual(
      frame(0, 0, 400, 200),
    )
  })
  it('hält bei gedrehten Elementen die gegenüberliegende Ecke fest', () => {
    const f = frame(0, 0, 200, 100, 90)
    const r = resizeFrame(f, 'e', { x: 100, y: 200 }, false)
    // um 90° gedreht zeigt „rechts“ nach unten; die obere Kante (vorher links) bleibt bei y = -50
    expect(r.width).toBe(250)
    expect(r.height).toBe(100)
    expect(r.y + r.height / 2 - r.width / 2).toBe(-50)
  })
  it('wird nie kleiner als 8 px', () => {
    expect(resizeFrame(frame(0, 0, 100, 100), 'se', { x: -50, y: -50 }, false).width).toBe(8)
  })
})

describe('Einrasten', () => {
  const targets = snapTargets({ width: 1920, height: 1080 }, [frame(500, 500, 100, 100)])
  it('rastet an der Mitte der Arbeitsfläche ein', () => {
    const r = snapMove({ x: 0, y: 0, width: 200, height: 100 }, 857, 300, targets, 8, null)
    expect(r.dx).toBe(860) // Mitte 960 − halbe Breite 100
    expect(r.guides.vertical).toEqual([960])
  })
  it('rastet an anderen Elementen ein', () => {
    const r = snapMove({ x: 0, y: 0, width: 50, height: 50 }, 603, 30, targets, 8, null)
    expect(r.dx).toBe(600)
    expect(r.guides.vertical).toEqual([600])
  })
  it('nutzt sonst das Raster', () => {
    const r = snapMove({ x: 0, y: 0, width: 50, height: 50 }, 233, 77, { xs: [], ys: [] }, 8, 40)
    expect([r.dx, r.dy]).toEqual([240, 80])
  })
  it('rastet einzelne Werte ein', () => {
    expect(snapValue(955, [960], 8, 40)).toEqual({ value: 960, guide: 960 })
    expect(snapValue(55, [960], 8, 40)).toEqual({ value: 40, guide: null })
  })
})

describe('Sonstiges', () => {
  it('berechnet den Rahmen gedrehter Elemente', () => {
    expect(boundsOf([frame(0, 0, 200, 100, 90)])).toEqual({
      x: 50,
      y: -50,
      width: 100,
      height: 200,
    })
  })
  it('dreht in 15°-Schritten', () => {
    expect(rotationFor(frame(0, 0, 100, 100), { x: 100, y: 50 }, false)).toBe(90)
    expect(rotationFor(frame(0, 0, 100, 100), { x: 100, y: 10 }, true)).toBe(45)
  })
  it('passt Bilder in 60 % der Fläche ein', () => {
    expect(fitSize({ width: 4000, height: 2000 }, { width: 1920, height: 1080 })).toEqual({
      width: 1152,
      height: 576,
    })
    expect(fitSize({ width: 100, height: 50 }, { width: 1920, height: 1080 })).toEqual({
      width: 100,
      height: 50,
    })
  })
})
