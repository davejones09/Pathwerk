import type { AnimationKind, ElementAnimation, TransitionKind } from '@pathwerk/core'
import type { CSSProperties } from 'react'

/** Etappe 5e: Keyframes für Element-Animationen und Seitenübergänge (einmal ins Dokument) */
const STYLE_ID = 'pathwerk-motion-keyframes'

const CSS = `
@keyframes pw-in-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes pw-in-slideLeft { from { opacity: 0; transform: translateX(120px) } to { opacity: 1; transform: none } }
@keyframes pw-in-slideRight { from { opacity: 0; transform: translateX(-120px) } to { opacity: 1; transform: none } }
@keyframes pw-in-slideUp { from { opacity: 0; transform: translateY(120px) } to { opacity: 1; transform: none } }
@keyframes pw-in-slideDown { from { opacity: 0; transform: translateY(-120px) } to { opacity: 1; transform: none } }
@keyframes pw-in-zoom { from { opacity: 0; transform: scale(0.6) } to { opacity: 1; transform: none } }
@keyframes pw-in-pop { 0% { opacity: 0; transform: scale(0.5) } 70% { opacity: 1; transform: scale(1.08) } 100% { transform: none } }
@keyframes pw-page-fade-in { from { opacity: 0 } to { opacity: 1 } }
@keyframes pw-page-black-in { 0%, 50% { opacity: 0 } 100% { opacity: 1 } }
@keyframes pw-page-black-out { 0% { opacity: 1 } 50%, 100% { opacity: 0 } }
@keyframes pw-page-in-slideLeft { from { transform: translateX(100%) } to { transform: none } }
@keyframes pw-page-out-slideLeft { from { transform: none } to { transform: translateX(-100%) } }
@keyframes pw-page-in-slideRight { from { transform: translateX(-100%) } to { transform: none } }
@keyframes pw-page-out-slideRight { from { transform: none } to { transform: translateX(100%) } }
@keyframes pw-page-in-slideUp { from { transform: translateY(100%) } to { transform: none } }
@keyframes pw-page-out-slideUp { from { transform: none } to { transform: translateY(-100%) } }
`

export function ensureMotionKeyframes(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
}

/** Stil für ein erscheinendes Element */
export function animationStyle(a: ElementAnimation | undefined): CSSProperties | undefined {
  if (!a || a.kind === 'none') return undefined
  ensureMotionKeyframes()
  return {
    animation: `pw-in-${a.kind as Exclude<AnimationKind, 'none'>} ${a.duration}ms ease-out ${a.delay}ms both`,
  }
}

/** Stile für neue und alte Seite während eines Übergangs */
export function transitionStyles(
  kind: TransitionKind,
  duration: number,
): { enter: CSSProperties; leave: CSSProperties } {
  ensureMotionKeyframes()
  const t = `${duration}ms ease-in-out both`
  switch (kind) {
    case 'fade':
      return { enter: { animation: `pw-page-fade-in ${t}` }, leave: {} }
    case 'black':
      return {
        enter: { animation: `pw-page-black-in ${t}` },
        leave: { animation: `pw-page-black-out ${t}` },
      }
    case 'slideLeft':
    case 'slideRight':
    case 'slideUp':
      return {
        enter: { animation: `pw-page-in-${kind} ${t}` },
        leave: { animation: `pw-page-out-${kind} ${t}` },
      }
    default:
      return { enter: {}, leave: {} }
  }
}
