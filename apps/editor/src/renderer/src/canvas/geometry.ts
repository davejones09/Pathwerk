import type { Frame } from '@pathwerk/core'

/** Rechenhilfen für die Arbeitsfläche. Alle Werte in Pixeln der Arbeitsfläche (1920 × 1080 bzw. 1080 × 1920). */

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export const MIN_SIZE = 8

const rad = (deg: number): number => (deg * Math.PI) / 180

function rotate(p: Point, deg: number): Point {
  const c = Math.cos(rad(deg))
  const s = Math.sin(rad(deg))
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

/** Die vier Ecken eines (evtl. gedrehten) Rahmens. */
export function corners(f: Frame): Point[] {
  const cx = f.x + f.width / 2
  const cy = f.y + f.height / 2
  return [
    { x: -f.width / 2, y: -f.height / 2 },
    { x: f.width / 2, y: -f.height / 2 },
    { x: f.width / 2, y: f.height / 2 },
    { x: -f.width / 2, y: f.height / 2 },
  ].map((p) => {
    const r = rotate(p, f.rotation)
    return { x: cx + r.x, y: cy + r.y }
  })
}

/** Umgebendes Rechteck (achsenparallel) mehrerer Rahmen – berücksichtigt Drehung. */
export function boundsOf(frames: readonly Frame[]): Box | null {
  if (frames.length === 0) return null
  // Auf Tausendstel runden, damit Drehungen keine Rundungsfehler wie 49,99999 erzeugen
  const r3 = (v: number): number => Math.round(v * 1000) / 1000
  const pts = frames.flatMap(corners).map((p) => ({ x: r3(p.x), y: r3(p.y) }))
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y
}

export function normalizeBox(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

export interface SnapTargets {
  xs: number[]
  ys: number[]
}

/** Einrast-Linien: Ränder und Mitte der Arbeitsfläche sowie Ränder und Mitten der anderen Elemente. */
export function snapTargets(
  board: { width: number; height: number },
  others: readonly Frame[],
): SnapTargets {
  const xs = [0, board.width / 2, board.width]
  const ys = [0, board.height / 2, board.height]
  for (const f of others) {
    const b = boundsOf([f])!
    xs.push(b.x, b.x + b.width / 2, b.x + b.width)
    ys.push(b.y, b.y + b.height / 2, b.y + b.height)
  }
  return { xs, ys }
}

function nearest(
  candidates: number[],
  targets: number[],
  threshold: number,
): { delta: number; line: number } | null {
  let best: { delta: number; line: number } | null = null
  for (const c of candidates) {
    for (const t of targets) {
      const d = t - c
      if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta)))
        best = { delta: d, line: t }
    }
  }
  return best
}

export interface SnapResult {
  dx: number
  dy: number
  guides: { vertical: number[]; horizontal: number[] }
}

/**
 * Verschiebung einer Auswahl einrasten. Hilfslinien haben Vorrang, sonst das Raster (falls an).
 * Gibt die korrigierte Verschiebung und die anzuzeigenden Hilfslinien zurück.
 */
export function snapMove(
  start: Box,
  dx: number,
  dy: number,
  targets: SnapTargets,
  threshold: number,
  grid: number | null,
): SnapResult {
  const moved = { ...start, x: start.x + dx, y: start.y + dy }
  const guides = { vertical: [] as number[], horizontal: [] as number[] }
  const sx = nearest(
    [moved.x, moved.x + moved.width / 2, moved.x + moved.width],
    targets.xs,
    threshold,
  )
  const sy = nearest(
    [moved.y, moved.y + moved.height / 2, moved.y + moved.height],
    targets.ys,
    threshold,
  )
  let outX = dx
  let outY = dy
  if (sx) {
    outX += sx.delta
    guides.vertical.push(sx.line)
  } else if (grid) {
    outX = Math.round(moved.x / grid) * grid - start.x
  }
  if (sy) {
    outY += sy.delta
    guides.horizontal.push(sy.line)
  } else if (grid) {
    outY = Math.round(moved.y / grid) * grid - start.y
  }
  return { dx: Math.round(outX), dy: Math.round(outY), guides }
}

/** Einzelnen Wert auf Hilfslinie oder Raster ziehen (für das Größe-Ändern). */
export function snapValue(
  value: number,
  targets: number[],
  threshold: number,
  grid: number | null,
): { value: number; guide: number | null } {
  const hit = nearest([value], targets, threshold)
  if (hit) return { value: hit.line, guide: hit.line }
  if (grid) return { value: Math.round(value / grid) * grid, guide: null }
  return { value, guide: null }
}

const HANDLE_DIR: Record<Handle, [number, number]> = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
  ne: [1, -1],
  nw: [-1, -1],
  se: [1, 1],
  sw: [-1, 1],
}

/**
 * Größe über einen Anfasser ändern – auch bei gedrehten Elementen bleibt die gegenüberliegende
 * Seite bzw. Ecke an ihrem Platz. `keepRatio` (Umschalttaste) behält das Seitenverhältnis.
 */
export function resizeFrame(
  frame: Frame,
  handle: Handle,
  pointer: Point,
  keepRatio: boolean,
): Frame {
  const [hx, hy] = HANDLE_DIR[handle]
  const center = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 }
  const anchorLocal = { x: (-hx * frame.width) / 2, y: (-hy * frame.height) / 2 }
  const a = rotate(anchorLocal, frame.rotation)
  const anchor = { x: center.x + a.x, y: center.y + a.y }
  const v = rotate({ x: pointer.x - anchor.x, y: pointer.y - anchor.y }, -frame.rotation)

  let width = hx !== 0 ? Math.max(MIN_SIZE, hx * v.x) : frame.width
  let height = hy !== 0 ? Math.max(MIN_SIZE, hy * v.y) : frame.height
  if (keepRatio && frame.height > 0) {
    const ratio = frame.width / frame.height
    if (hx !== 0 && hy !== 0) {
      const scale = Math.max(width / frame.width, height / frame.height)
      width = frame.width * scale
      height = frame.height * scale
    } else if (hx !== 0) {
      height = width / ratio
    } else {
      width = height * ratio
    }
  }
  const offset = rotate({ x: (hx * width) / 2, y: (hy * height) / 2 }, frame.rotation)
  // Bei Kanten-Anfassern mit Seitenverhältnis wächst die andere Richtung gleichmäßig um die Mitte
  const cx = anchor.x + offset.x
  const cy = anchor.y + offset.y
  return {
    ...frame,
    x: Math.round(cx - width / 2),
    y: Math.round(cy - height / 2),
    width: Math.round(width),
    height: Math.round(height),
  }
}

/** Drehwinkel aus der Mausposition; mit Umschalttaste in 15°-Schritten. */
export function rotationFor(frame: Frame, pointer: Point, steps: boolean): number {
  const cx = frame.x + frame.width / 2
  const cy = frame.y + frame.height / 2
  let deg = (Math.atan2(pointer.y - cy, pointer.x - cx) * 180) / Math.PI + 90
  if (steps) deg = Math.round(deg / 15) * 15
  deg = ((Math.round(deg) % 360) + 360) % 360
  return deg > 180 ? deg - 360 : deg
}

/** Bild so groß wie möglich (max. 60 % der Arbeitsfläche), Seitenverhältnis bleibt. */
export function fitSize(
  natural: { width: number; height: number },
  board: { width: number; height: number },
  share = 0.6,
): { width: number; height: number } {
  const scale = Math.min(
    1,
    (board.width * share) / natural.width,
    (board.height * share) / natural.height,
  )
  return { width: Math.round(natural.width * scale), height: Math.round(natural.height * scale) }
}
