import { DEFAULT_CORNER_RADIUS, registerElementType } from './elements'
import type { LocalizedText } from './i18n'

/**
 * Etappe 5f: Schieberegler und Schalter – z. B. für ein Einstellungsmenü
 * (`lautstaerke_musik`, `untertitel`) oder für eigene Variablen (Zahl bzw. Ja/Nein).
 * `target` ist der Name des Werts; beim Umbenennen einer Variable wird er mitgeändert.
 */

const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)

export interface SliderProps {
  target: string
  min: number
  max: number
  step: number
  /** Zahl neben dem Regler anzeigen */
  showValue: boolean
  trackColor: string
  fillColor: string
  knobColor: string
  textColor: string
  fontSize: number
}

registerElementType<SliderProps>({
  type: 'slider',
  labelKey: 'elements.slider',
  defaultSize: () => ({ width: 640, height: 64 }),
  createProps: () => ({
    target: '',
    min: 0,
    max: 100,
    step: 1,
    showValue: true,
    trackColor: '#3a3c42',
    fillColor: '#c25a12',
    knobColor: '#ffffff',
    textColor: '#ffffff',
    fontSize: 32,
  }),
  validateProps(props) {
    const p = props as Partial<SliderProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (typeof p.target !== 'string') errors.push('target')
    for (const k of ['min', 'max', 'step', 'fontSize'] as const)
      if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) errors.push(k)
    if (typeof p.step === 'number' && p.step <= 0) errors.push('step')
    if (typeof p.min === 'number' && typeof p.max === 'number' && p.max <= p.min) errors.push('max')
    if (typeof p.showValue !== 'boolean') errors.push('showValue')
    for (const k of ['trackColor', 'fillColor', 'knobColor', 'textColor'] as const)
      if (!isColor(p[k])) errors.push(k)
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map) => {
    const target = map(p.target, 'expression', 'target')
    return target === p.target ? p : { ...p, target }
  },
})

export interface ToggleProps {
  target: string
  onColor: string
  offColor: string
  knobColor: string
}

registerElementType<ToggleProps>({
  type: 'toggle',
  labelKey: 'elements.toggle',
  defaultSize: () => ({ width: 160, height: 80 }),
  createProps: () => ({
    target: '',
    onColor: '#c25a12',
    offColor: '#3a3c42',
    knobColor: '#ffffff',
  }),
  validateProps(props) {
    const p = props as Partial<ToggleProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (typeof p.target !== 'string') errors.push('target')
    for (const k of ['onColor', 'offColor', 'knobColor'] as const)
      if (!isColor(p[k])) errors.push(k)
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map) => {
    const target = map(p.target, 'expression', 'target')
    return target === p.target ? p : { ...p, target }
  },
})

/**
 * Davids Wunsch (Prüfstein): Eingabefeld – der Spieler tippt Text oder eine Zahl
 * (z. B. Namen des Studios). Gespeichert wird beim Drücken von Enter oder beim Verlassen
 * des Felds in die Variable `target` (Text- oder Zahl-Variable; Zahlen werden umgewandelt).
 */
export interface InputProps {
  target: string
  placeholder: LocalizedText
  /** Höchstens so viele Zeichen */
  maxLength: number
  fontFamily: string
  fontSize: number
  textColor: string
  backgroundColor: string
  borderColor: string
  borderWidth: number
  borderRadius: number
  padding: number
}

registerElementType<InputProps>({
  type: 'input',
  labelKey: 'elements.input',
  defaultSize: () => ({ width: 640, height: 96 }),
  createProps: () => ({
    target: '',
    placeholder: {},
    maxLength: 40,
    fontFamily: 'Inter',
    fontSize: 40,
    textColor: '#ffffff',
    backgroundColor: '#202227',
    borderColor: '#c25a12',
    borderWidth: 3,
    borderRadius: DEFAULT_CORNER_RADIUS,
    padding: 20,
  }),
  validateProps(props) {
    const p = props as Partial<InputProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (typeof p.target !== 'string') errors.push('target')
    if (typeof p.placeholder !== 'object' || p.placeholder === null) errors.push('placeholder')
    if (typeof p.maxLength !== 'number' || p.maxLength < 1 || p.maxLength > 1000)
      errors.push('maxLength')
    if (typeof p.fontFamily !== 'string') errors.push('fontFamily')
    for (const k of ['fontSize', 'borderWidth', 'borderRadius', 'padding'] as const)
      if (typeof p[k] !== 'number' || !Number.isFinite(p[k]) || p[k] < 0) errors.push(k)
    for (const k of ['textColor', 'backgroundColor', 'borderColor'] as const)
      if (!isColor(p[k])) errors.push(k)
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map) => {
    const target = map(p.target, 'expression', 'target')
    return target === p.target ? p : { ...p, target }
  },
})
