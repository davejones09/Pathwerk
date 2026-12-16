import type { Anchor, Frame, PageElement } from './elements'
import type { Id } from './ids'

/** Ausrichten, Verteilen, Verankern und Gruppen – reine Rechenregeln ohne Oberfläche. */

interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

/** Umgebendes Rechteck eines (evtl. gedrehten) Rahmens. */
export function frameBounds(f: Frame): Bounds {
  const rad = (f.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const w = f.width * cos + f.height * sin
  const h = f.width * sin + f.height * cos
  const cx = f.x + f.width / 2
  const cy = f.y + f.height / 2
  const r = (v: number): number => Math.round(v * 1000) / 1000
  return { left: r(cx - w / 2), top: r(cy - h / 2), right: r(cx + w / 2), bottom: r(cy + h / 2) }
}

function unionBounds(frames: readonly Frame[]): Bounds {
  const all = frames.map(frameBounds)
  return {
    left: Math.min(...all.map((b) => b.left)),
    top: Math.min(...all.map((b) => b.top)),
    right: Math.max(...all.map((b) => b.right)),
    bottom: Math.max(...all.map((b) => b.bottom)),
  }
}

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'

/**
 * Elemente aneinander ausrichten. Bei nur einem Element (oder `toBoard`) wird an der Arbeitsfläche ausgerichtet.
 * Gibt die neuen Rahmen zurück (nur verschoben, nie in der Größe verändert).
 */
export function alignFrames(
  frames: readonly Frame[],
  mode: AlignMode,
  board: { width: number; height: number },
  toBoard = frames.length === 1,
): Frame[] {
  if (frames.length === 0) return []
  const target = toBoard
    ? { left: 0, top: 0, right: board.width, bottom: board.height }
    : unionBounds(frames)
  return frames.map((f) => {
    const b = frameBounds(f)
    let dx = 0
    let dy = 0
    if (mode === 'left') dx = target.left - b.left
    if (mode === 'right') dx = target.right - b.right
    if (mode === 'center') dx = (target.left + target.right) / 2 - (b.left + b.right) / 2
    if (mode === 'top') dy = target.top - b.top
    if (mode === 'bottom') dy = target.bottom - b.bottom
    if (mode === 'middle') dy = (target.top + target.bottom) / 2 - (b.top + b.bottom) / 2
    return { ...f, x: Math.round(f.x + dx), y: Math.round(f.y + dy) }
  })
}

/** Gleiche Abstände zwischen mindestens drei Elementen (die äußeren bleiben stehen). */
export function distributeFrames(
  frames: readonly Frame[],
  axis: 'horizontal' | 'vertical',
  /** Seite: bei zwei Elementen wird über die ganze Seite verteilt (gleiche Abstände auch zum Rand) */
  page?: { width: number; height: number },
): Frame[] {
  const onPage = frames.length === 2 && page !== undefined
  if (frames.length < 3 && !onPage) return [...frames]
  const h = axis === 'horizontal'
  const items = frames.map((f, index) => ({ f, index, b: frameBounds(f) }))
  items.sort((a, b) =>
    h ? a.b.left + a.b.right - b.b.left - b.b.right : a.b.top + a.b.bottom - b.b.top - b.b.bottom,
  )
  const first = items[0]!.b
  const last = items[items.length - 1]!.b
  const sizes = items.map(({ b }) => (h ? b.right - b.left : b.bottom - b.top))
  const total = sizes.reduce((a, s) => a + s, 0)
  const span = onPage
    ? h
      ? page.width
      : page.height
    : h
      ? last.right - first.left
      : last.bottom - first.top
  const gap = onPage ? (span - total) / (items.length + 1) : (span - total) / (items.length - 1)
  const result = [...frames]
  let pos = onPage ? gap : h ? first.left : first.top
  items.forEach(({ f, index, b }, i) => {
    const delta = pos - (h ? b.left : b.top)
    result[index] = h ? { ...f, x: Math.round(f.x + delta) } : { ...f, y: Math.round(f.y + delta) }
    pos += sizes[i]! + gap
  })
  return result
}

/**
 * Wo erscheint ein Element, wenn das Spiel den ganzen Bildschirm füllt?
 * `extra` = zusätzlicher Platz (in Pixeln der Arbeitsfläche) links+rechts bzw. oben+unten zusammen.
 * Die Arbeitsfläche liegt dabei mittig; der Platz verteilt sich je zur Hälfte auf beide Seiten.
 */
export function anchoredFrame(
  frame: Frame,
  anchor: Anchor,
  extra: { x: number; y: number },
): Frame {
  const shift = (mode: Anchor['horizontal'], amount: number): { offset: number; grow: number } => {
    const half = amount / 2
    if (mode === 'start') return { offset: -half, grow: 0 }
    if (mode === 'end') return { offset: half, grow: 0 }
    if (mode === 'stretch') return { offset: -half, grow: amount }
    return { offset: 0, grow: 0 }
  }
  const hx = shift(anchor.horizontal, extra.x)
  const vy = shift(anchor.vertical, extra.y)
  return {
    ...frame,
    x: frame.x + hx.offset,
    y: frame.y + vy.offset,
    width: frame.width + hx.grow,
    height: frame.height + vy.grow,
  }
}

/** Zusätzlicher Platz, wenn die Arbeitsfläche einen Bildschirm füllt (Skalierung „ganz sichtbar“). */
export function extraSpace(
  board: { width: number; height: number },
  screen: { width: number; height: number },
): { x: number; y: number; scale: number } {
  const scale = Math.min(screen.width / board.width, screen.height / board.height)
  return { x: screen.width / scale - board.width, y: screen.height / scale - board.height, scale }
}

/** Auswahl um alle Mitglieder der betroffenen Gruppen erweitern. */
export function expandToGroups(elements: readonly PageElement[], ids: readonly Id[]): Id[] {
  const groups = new Set(
    elements.filter((e) => ids.includes(e.id) && e.groupId).map((e) => e.groupId),
  )
  return elements
    .filter((e) => ids.includes(e.id) || (e.groupId !== null && groups.has(e.groupId)))
    .map((e) => e.id)
}
