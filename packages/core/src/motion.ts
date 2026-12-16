import type { Command } from './commands'
import type { Project } from './project'

/**
 * Etappe 5e: Animationen (Elemente erscheinen) und Seitenübergänge.
 * Beides ist reine Darstellung – der Player spielt es ab, die Spiellogik bleibt unberührt.
 */

export const ANIMATION_KINDS = [
  'none',
  'fade',
  'slideLeft',
  'slideRight',
  'slideUp',
  'slideDown',
  'zoom',
  'pop',
] as const
export type AnimationKind = (typeof ANIMATION_KINDS)[number]

/** Wie ein Element beim Betreten der Seite erscheint */
export interface ElementAnimation {
  kind: AnimationKind
  /** Verzögerung in ms (z. B. Elemente nacheinander erscheinen lassen) */
  delay: number
  /** Dauer in ms */
  duration: number
}

export const MAX_ANIMATION_MS = 10_000

export function defaultAnimation(): ElementAnimation {
  return { kind: 'none', delay: 0, duration: 500 }
}

export function isAnimation(a: unknown): a is ElementAnimation {
  const x = a as ElementAnimation | null
  return (
    !!x &&
    ANIMATION_KINDS.includes(x.kind) &&
    typeof x.delay === 'number' &&
    x.delay >= 0 &&
    x.delay <= MAX_ANIMATION_MS &&
    typeof x.duration === 'number' &&
    x.duration >= 0 &&
    x.duration <= MAX_ANIMATION_MS
  )
}

export const TRANSITION_KINDS = [
  'none',
  'fade',
  'black',
  'slideLeft',
  'slideRight',
  'slideUp',
] as const
export type TransitionKind = (typeof TRANSITION_KINDS)[number]

/** Seitenübergang */
export interface Transition {
  kind: TransitionKind
  duration: number
}

/** Button: Übergang des Projekts oder ein eigener */
export type ButtonTransition = 'default' | TransitionKind

export function defaultTransition(): Transition {
  return { kind: 'fade', duration: 350 }
}

export function isTransition(t: unknown): t is Transition {
  const x = t as Transition | null
  return (
    !!x &&
    TRANSITION_KINDS.includes(x.kind) &&
    typeof x.duration === 'number' &&
    x.duration >= 0 &&
    x.duration <= MAX_ANIMATION_MS
  )
}

export function isButtonTransition(t: unknown): t is ButtonTransition {
  return t === 'default' || TRANSITION_KINDS.includes(t as TransitionKind)
}

/** Welcher Übergang gilt beim Klick auf diesen Button? */
export function transitionFor(
  buttonTransition: ButtonTransition | undefined,
  project: Pick<Project, 'transition'>,
): Transition {
  const base = project.transition ?? { kind: 'none', duration: 0 }
  if (!buttonTransition || buttonTransition === 'default') return base
  return { kind: buttonTransition, duration: base.duration || defaultTransition().duration }
}

/** Standard-Übergang des Projekts ändern */
export function setTransition(project: Project, transition: Transition): Command<Project> {
  const before = project.transition
  return {
    labelKey: 'commands.setTransition',
    apply: (state) => ({ ...state, transition }),
    revert: (state) => ({ ...state, transition: before }),
  }
}
