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
  /**
   * Davids Wunsch: wann es erscheint – beim Betreten der Seite oder erst nach Klicks
   * (wie Klick-Animationen in PowerPoint). Bei `click` bestimmt `step` die Reihenfolge:
   * Klick 1 zeigt alle mit Nummer 1, Klick 2 alle mit Nummer 2 …
   */
  trigger: 'enter' | 'click'
  step: number
  /**
   * Prüfstein: Verschwinden – nie, beim Klick Nr. `hideStep` oder `hideAfter` ms nach dem
   * Erscheinen; ausgeblendet wird in `hideDuration` ms. Fehlt = bleibt stehen.
   */
  hide?: 'none' | 'click' | 'time'
  hideStep?: number
  hideAfter?: number
  hideDuration?: number
}

/** Klick-Nr., bei der das Element verschwindet (oder null) */
export function hideClickStep(a: ElementAnimation | undefined): number | null {
  return a && a.hide === 'click' && typeof a.hideStep === 'number' ? a.hideStep : null
}

/** Nach wie vielen ms (ab Betreten bzw. Erscheinen) das Element verschwindet (oder null) */
export function hideAfterMs(a: ElementAnimation | undefined): number | null {
  return a && a.hide === 'time' && typeof a.hideAfter === 'number' ? a.hideAfter : null
}

export const MAX_CLICK_STEP = 99

export const MAX_ANIMATION_MS = 10_000

export function defaultAnimation(): ElementAnimation {
  return { kind: 'none', delay: 0, duration: 500, trigger: 'enter', step: 1 }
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
    x.duration <= MAX_ANIMATION_MS &&
    (x.trigger === 'enter' || x.trigger === 'click') &&
    Number.isInteger(x.step) &&
    x.step >= 1 &&
    x.step <= MAX_CLICK_STEP &&
    (x.hide === undefined || ['none', 'click', 'time'].includes(x.hide)) &&
    (x.hideStep === undefined ||
      (Number.isInteger(x.hideStep) && x.hideStep >= 1 && x.hideStep <= MAX_CLICK_STEP)) &&
    (x.hideAfter === undefined ||
      (typeof x.hideAfter === 'number' && x.hideAfter >= 0 && x.hideAfter <= 600_000)) &&
    (x.hideDuration === undefined ||
      (typeof x.hideDuration === 'number' &&
        x.hideDuration >= 0 &&
        x.hideDuration <= MAX_ANIMATION_MS))
  )
}

/** Erscheint das Element erst nach Klicks? Dann ab welchem Klick. */
export function clickStep(a: ElementAnimation | undefined): number | null {
  return a && a.trigger === 'click' ? a.step : null
}

/** Nächster Klick-Schritt nach `revealed` (oder null, wenn alle gezeigt sind) */
export function nextClickStep(
  animations: readonly (ElementAnimation | undefined)[],
  revealed: number,
): number | null {
  let next: number | null = null
  for (const a of animations) {
    const s = clickStep(a)
    if (s !== null && s > revealed && (next === null || s < next)) next = s
  }
  return next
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
