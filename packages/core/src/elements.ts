import type { Language, LocalizedText } from './i18n'
import type { Id } from './ids'
import { isId } from './ids'
import type { Orientation } from './project'

/**
 * Grundregel 10: Element-Arten werden über ein Register eingehängt.
 * Der Kern kennt nur die Daten einer Art (Standardgröße, Standardwerte, Prüfung).
 * Wie ein Element aussieht, regelt der Player; wie man es bearbeitet, der Editor –
 * beide haben dafür ihr eigenes Register mit demselben Schlüssel `type`.
 */

export interface Frame {
  x: number
  y: number
  width: number
  height: number
  /** Drehung in Grad, im Uhrzeigersinn */
  rotation: number
}

export interface PageElement<P = Record<string, unknown>> {
  id: Id
  type: string
  /** Name in der Ebenenliste, z. B. „Titel“ */
  name: string
  frame: Frame
  /** 0 bis 1 */
  opacity: number
  hidden: boolean
  locked: boolean
  props: P
}

export interface ElementContext {
  language: Language
  orientation: Orientation
}

export interface ElementDefinition<P = Record<string, unknown>> {
  type: string
  /** i18n-Schlüssel für den Namen der Art, z. B. „elements.text“ */
  labelKey: string
  defaultSize(context: ElementContext): { width: number; height: number }
  createProps(context: ElementContext): P
  /** Fehlerliste – leer, wenn alles passt */
  validateProps(props: unknown): string[]
  /** Medien, auf die das Element verweist (für „Wo wird das benutzt?“ und die Prüfung) */
  assetIds(props: P): Id[]
}

const registry = new Map<string, ElementDefinition<never>>()

export function registerElementType<P>(definition: ElementDefinition<P>): void {
  registry.set(definition.type, definition as unknown as ElementDefinition<never>)
}

export function getElementType(type: string): ElementDefinition | undefined {
  return registry.get(type) as ElementDefinition | undefined
}

export function elementTypes(): string[] {
  return [...registry.keys()]
}

// ---------------------------------------------------------------------------
// Eingebaute Arten (Etappe 2a): Bild und Text
// ---------------------------------------------------------------------------

export type ImageFit = 'contain' | 'cover' | 'fill'
export const IMAGE_FITS: readonly ImageFit[] = ['contain', 'cover', 'fill']

export interface ImageProps {
  assetId: Id | null
  fit: ImageFit
  borderRadius: number
}

export type TextAlign = 'left' | 'center' | 'right'
export type VerticalAlign = 'top' | 'middle' | 'bottom'

export interface TextProps {
  text: LocalizedText
  fontFamily: string
  fontSize: number
  color: string
  bold: boolean
  italic: boolean
  align: TextAlign
  verticalAlign: VerticalAlign
  lineHeight: number
  /** `null` = durchsichtig */
  backgroundColor: string | null
  padding: number
  borderRadius: number
  shadow: boolean
}

const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)
const isNum = (v: unknown, min = -Infinity, max = Infinity): boolean =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

registerElementType<ImageProps>({
  type: 'image',
  labelKey: 'elements.image',
  defaultSize: () => ({ width: 640, height: 360 }),
  createProps: () => ({ assetId: null, fit: 'contain', borderRadius: 0 }),
  validateProps(props) {
    const p = props as Partial<ImageProps> | null
    const errors: string[] = []
    if (!p || (p.assetId !== null && !isId(p.assetId, 'asset'))) errors.push('assetId')
    if (!p || !IMAGE_FITS.includes(p.fit as ImageFit)) errors.push('fit')
    if (!p || !isNum(p.borderRadius, 0)) errors.push('borderRadius')
    return errors
  },
  assetIds: (props) => (props.assetId ? [props.assetId] : []),
})

registerElementType<TextProps>({
  type: 'text',
  labelKey: 'elements.text',
  defaultSize: ({ orientation }) =>
    orientation === 'portrait' ? { width: 800, height: 160 } : { width: 900, height: 160 },
  createProps: () => ({
    text: {},
    fontFamily: 'Inter',
    fontSize: 64,
    color: '#ffffff',
    bold: false,
    italic: false,
    align: 'left',
    verticalAlign: 'top',
    lineHeight: 1.25,
    backgroundColor: null,
    padding: 0,
    borderRadius: 0,
    shadow: false,
  }),
  validateProps(props) {
    const p = props as Partial<TextProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (typeof p.text !== 'object' || p.text === null) errors.push('text')
    if (typeof p.fontFamily !== 'string') errors.push('fontFamily')
    if (!isNum(p.fontSize, 1, 2000)) errors.push('fontSize')
    if (!isColor(p.color)) errors.push('color')
    if (p.backgroundColor !== null && !isColor(p.backgroundColor)) errors.push('backgroundColor')
    if (!['left', 'center', 'right'].includes(p.align as string)) errors.push('align')
    if (!['top', 'middle', 'bottom'].includes(p.verticalAlign as string))
      errors.push('verticalAlign')
    if (!isNum(p.lineHeight, 0.5, 5)) errors.push('lineHeight')
    return errors
  },
  assetIds: () => [],
})

// ---------------------------------------------------------------------------
// Mitgelieferte Schriften (frei, SIL Open Font License – dürfen in verkauften Spielen stecken)
// ---------------------------------------------------------------------------

export interface FontInfo {
  family: string
  /** CSS-Ausweichschriften */
  fallback: string
  hasBold: boolean
  hasItalic: boolean
}

export const BUILTIN_FONTS: readonly FontInfo[] = [
  { family: 'Inter', fallback: 'sans-serif', hasBold: true, hasItalic: true },
  { family: 'Poppins', fallback: 'sans-serif', hasBold: true, hasItalic: true },
  { family: 'Montserrat', fallback: 'sans-serif', hasBold: true, hasItalic: true },
  { family: 'Oswald', fallback: 'sans-serif', hasBold: true, hasItalic: false },
  { family: 'Bebas Neue', fallback: 'sans-serif', hasBold: false, hasItalic: false },
  { family: 'Playfair Display', fallback: 'serif', hasBold: true, hasItalic: true },
  { family: 'Lora', fallback: 'serif', hasBold: true, hasItalic: true },
  { family: 'Merriweather', fallback: 'serif', hasBold: true, hasItalic: true },
  { family: 'Roboto Slab', fallback: 'serif', hasBold: true, hasItalic: false },
  { family: 'Roboto Mono', fallback: 'monospace', hasBold: true, hasItalic: true },
  { family: 'Caveat', fallback: 'cursive', hasBold: true, hasItalic: false },
  { family: 'Pacifico', fallback: 'cursive', hasBold: false, hasItalic: false },
]

export function fontStack(family: string): string {
  const font = BUILTIN_FONTS.find((f) => f.family === family)
  return `'${family}', ${font?.fallback ?? 'sans-serif'}`
}
