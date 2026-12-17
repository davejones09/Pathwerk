import { isButtonTransition, type ButtonTransition, type ElementAnimation } from './motion'
import type { Language, LocalizedText } from './i18n'
import type { Id } from './ids'
import { createId, isId } from './ids'
import { mapActionFormulas, validateActions, type Action } from './actions'
import type { FormulaKind } from './formula'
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

/**
 * Verankerung (Grundregel 9): Wo bleibt ein Element, wenn der Bildschirm breiter oder höher ist als die
 * Arbeitsfläche und das Spiel den ganzen Bildschirm füllt? „start“ = links/oben, „end“ = rechts/unten,
 * „center“ = bleibt mittig, „stretch“ = wird mit dem Bildschirm breiter/höher.
 */
export type AnchorMode = 'start' | 'center' | 'end' | 'stretch'
export const ANCHOR_MODES: readonly AnchorMode[] = ['start', 'center', 'end', 'stretch']

export interface Anchor {
  horizontal: AnchorMode
  vertical: AnchorMode
}

export const DEFAULT_ANCHOR: Anchor = { horizontal: 'center', vertical: 'center' }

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
  anchor: Anchor
  /** Elemente mit derselben Gruppen-ID werden zusammen ausgewählt und verschoben */
  groupId: Id | null
  /** Im Spiel nur sichtbar, wenn diese Bedingung stimmt (leer = immer) */
  visibleIf: string
  /**
   * „Erscheint mit … %“ (Etappe 6a): beim Betreten der Seite wird einmal gewürfelt.
   * Formel mit Ergebnis 0 … 100, leer = immer.
   */
  chance: string
  /**
   * Kommt das Element aus einer Layout-Vorlage (Etappe 4½)? `id` = Element in der Vorlage.
   * Solange `detached` falsch ist, folgt es der Vorlage; nach einer eigenen Änderung nicht mehr.
   */
  fromTemplate: TemplateLink | null
  /** Wie das Element beim Betreten der Seite erscheint (Etappe 5e) */
  animation: ElementAnimation
  /** „Gilt für“: Objekt, dessen Felder hier kurz heißen (`{preis}`) – `null` = wie die Seite */
  context?: Id | null
  props: P
}

export interface TemplateLink {
  id: Id
  detached: boolean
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
  /**
   * Alle Formeln des Elements durchgehen (Texte mit `{…}`, Bedingungen, Aktionen) – für
   * Umbenennen, Prüfen und die Übersicht „wo wird eine Variable benutzt“.
   * `map` liefert die (evtl. geänderte) Formel zurück.
   */
  mapFormulas?(props: P, map: FormulaMapper): P
  /**
   * Eigenschaften, die ein Stil vorgibt (Etappe 4½: Button- und Text-Stile).
   * Fehlt die Liste, kann die Art keinen Stil haben.
   */
  styleKeys?: readonly string[]
}

/** Gemeinsame Felder aller Arten mit Stil */
export interface StyledProps {
  /** Benutzter Stil – `null` = kein Stil */
  styleId: Id | null
  /** Eigenschaften, die an diesem Element direkt geändert wurden und nicht mehr dem Stil folgen */
  styleOverrides: string[]
}

const isStyled = (p: Partial<StyledProps>): boolean =>
  (p.styleId === null || isId(p.styleId, 'style')) &&
  Array.isArray(p.styleOverrides) &&
  p.styleOverrides.every((k) => typeof k === 'string')

/** Bekommt eine Formel, ihre Art und eine kurze Ortsangabe; gibt die Formel (evtl. geändert) zurück. */
export type FormulaMapper = (src: string, kind: FormulaKind, where: string) => string

/** Alle Sprachen eines übersetzbaren Texts als Vorlage mit `{…}` durchgehen. */
export function mapLocalizedTemplate(
  text: LocalizedText,
  map: FormulaMapper,
  where: string,
): LocalizedText {
  let changed = false
  const out: LocalizedText = {}
  for (const [lang, value] of Object.entries(text) as [keyof LocalizedText, string][]) {
    const next = map(value, 'template', `${where}.${lang}`)
    if (next !== value) changed = true
    out[lang] = next
  }
  return changed ? out : text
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

/** Davids Wunsch: Ecken sind von Anfang an abgerundet (wer nicht mag, stellt 0 ein) */
export const DEFAULT_CORNER_RADIUS = 25

export type ImageFit = 'contain' | 'cover' | 'fill'
export const IMAGE_FITS: readonly ImageFit[] = ['contain', 'cover', 'fill']

/**
 * Etappe 5d: Effekte für Bilder und Videos, per Formel steuerbar (z. B. `100 - skill * 10`).
 * Leer = kein Effekt. Werte 0 … 100.
 */
export interface EffectProps {
  /** Verwacklung in % (0 = ruhig, 100 = stark verwackelt) */
  shake: string
  /** Bildqualität in % (100 = scharf, darunter zunehmend weich/verpixelt) */
  quality: string
  /** Bildrauschen in % (0 = sauber, 100 = sehr starkes Rauschen wie bei hoher ISO) */
  noise: string
  /**
   * Davids Wunsch: Richtung umkehren, damit alle Effekte gleich „denken“ können
   * (z. B. Rauschen umgekehrt: 100 = sauber, 0 = starkes Rauschen – wie die Schärfe)
   */
  shakeInvert: boolean
  qualityInvert: boolean
  noiseInvert: boolean
}

export type EffectKey = 'shake' | 'quality' | 'noise'

export const EFFECT_DEFAULTS: EffectProps = {
  shake: '',
  quality: '',
  noise: '',
  shakeInvert: false,
  qualityInvert: false,
  noiseInvert: false,
}

export const isEffects = (p: Partial<EffectProps>): boolean =>
  typeof p.shake === 'string' &&
  typeof p.quality === 'string' &&
  typeof p.noise === 'string' &&
  typeof p.shakeInvert === 'boolean' &&
  typeof p.qualityInvert === 'boolean' &&
  typeof p.noiseInvert === 'boolean'

/**
 * Wert eines Effekts in seiner eigenen Richtung (Verwacklung/Rauschen: 0 = keins,
 * Qualität: 100 = scharf). `entered` = ausgerechnete Formel; leer/ungültig = kein Effekt.
 * Umgekehrt wird die eingegebene Zahl vorher zu 100 − Zahl.
 */
export function effectValue(entered: unknown, key: EffectKey, invert: boolean): number {
  const none = key === 'quality' ? 100 : 0
  if (typeof entered !== 'number' || !Number.isFinite(entered)) return none
  const v = Math.max(0, Math.min(100, entered))
  return invert ? 100 - v : v
}

/** Formeln der Effekte beim Umbenennen von Variablen mitändern */
export function mapEffectFormulas<P extends EffectProps>(props: P, map: FormulaMapper): P {
  const shake = map(props.shake, 'expression', 'shake')
  const quality = map(props.quality, 'expression', 'quality')
  const noise = map(props.noise, 'expression', 'noise')
  return shake === props.shake && quality === props.quality && noise === props.noise
    ? props
    : { ...props, shake, quality, noise }
}

export interface ImageProps extends EffectProps {
  assetId: Id | null
  fit: ImageFit
  borderRadius: number
  /** Beim Größe-Ändern Seitenverhältnis beibehalten (Umschalttaste kehrt es um) */
  lockRatio: boolean
  /**
   * Bild aus einem Objekt („Gilt für“): `folder: null` = Hauptbild, sonst zufällig aus dem
   * Bilder-Ordner mit diesem Namen. `null` = die gewählte Datei (`assetId`).
   */
  fromObject: { folder: string | null } | null
}

export type TextAlign = 'left' | 'center' | 'right'
export type VerticalAlign = 'top' | 'middle' | 'bottom'

export interface TextProps extends StyledProps {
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
  /** Höhe passt sich dem Text an (wächst nach unten mit) – sonst feste Höhe */
  autoHeight: boolean
  /**
   * Davids Wunsch: Text-Buttons. Im Text steht `[[Beschriftung|id]]`, hier die Einstellungen
   * je Link (Ziel, Aktionen, Bedingung, Farben). Im Spiel klickbar wie ein Button.
   */
  links: TextLink[]
}

/** Ein Textstück, das wie ein Button funktioniert */
export interface TextLink {
  id: string
  target: { kind: 'page'; pageId: Id } | { kind: 'node'; nodeId: Id; input?: string } | null
  actions: Action[]
  enabledIf: string
  disabledHint: LocalizedText
  color: string
  hoverColor: string
  underline: boolean
}

/** `[[Beschriftung|id]]` im Text = Text-Button */
export const TEXT_LINK_PATTERN = /\[\[([^\]|]+)\|([a-z0-9]+)\]\]/g

export type TextPart = { kind: 'text'; text: string } | { kind: 'link'; label: string; id: string }

/** Text in normale Stücke und Text-Buttons zerlegen */
export function parseTextLinks(text: string): TextPart[] {
  const parts: TextPart[] = []
  let last = 0
  for (const m of text.matchAll(TEXT_LINK_PATTERN)) {
    if (m.index! > last) parts.push({ kind: 'text', text: text.slice(last, m.index) })
    parts.push({ kind: 'link', label: m[1]!, id: m[2]! })
    last = m.index! + m[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}

/** Text ohne Link-Markierungen (nur die Beschriftungen) */
export function stripTextLinks(text: string): string {
  return text.replace(TEXT_LINK_PATTERN, '$1')
}

export function createTextLink(): TextLink {
  return {
    id: `l${createId('element')
      .slice(4, 10)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, 'x')}`,
    target: null,
    actions: [],
    enabledIf: '',
    disabledHint: {},
    color: '#4a9eff',
    hoverColor: '#8cc2ff',
    underline: true,
  }
}

function isTextLink(l: unknown): l is TextLink {
  const x = l as Partial<TextLink> | null
  if (!x || typeof x.id !== 'string' || !/^[a-z0-9]+$/.test(x.id)) return false
  const t = x.target
  const targetOk =
    t === null ||
    (t?.kind === 'page' && isId(t.pageId, 'page')) ||
    (t?.kind === 'node' && isId(t.nodeId, 'node'))
  return (
    targetOk &&
    validateActions(x.actions) &&
    typeof x.enabledIf === 'string' &&
    typeof x.disabledHint === 'object' &&
    x.disabledHint !== null &&
    isColor(x.color) &&
    isColor(x.hoverColor) &&
    typeof x.underline === 'boolean'
  )
}

/** Was ein Text-Stil vorgibt (wie eine Formatvorlage in Word) */
export const TEXT_STYLE_KEYS = [
  'fontFamily',
  'fontSize',
  'color',
  'bold',
  'italic',
  'align',
  'verticalAlign',
  'lineHeight',
  'backgroundColor',
  'padding',
  'borderRadius',
  'shadow',
] as const

/** Was ein Button-Stil vorgibt */
/** Weitere Klick-Bedingung eines Buttons mit eigenem Hinweis */
export interface ButtonCondition {
  id: string
  condition: string
  hint: LocalizedText
}

export const isButtonCondition = (c: unknown): c is ButtonCondition => {
  const x = c as Partial<ButtonCondition> | null
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.condition === 'string' &&
    typeof x.hint === 'object' &&
    x.hint !== null
  )
}

/** Neue weitere Klick-Bedingung (leer) */
export function createButtonCondition(): ButtonCondition {
  return { id: `b${createId('element').slice(4, 12)}`, condition: '', hint: {} }
}

export const BUTTON_STYLE_KEYS = [
  'fontFamily',
  'fontSize',
  'bold',
  'borderWidth',
  'borderRadius',
  'shadow',
  'normal',
  'hover',
  'pressed',
  'disabled',
] as const

const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)
const isNum = (v: unknown, min = -Infinity, max = Infinity): boolean =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

registerElementType<ImageProps>({
  type: 'image',
  labelKey: 'elements.image',
  defaultSize: () => ({ width: 640, height: 360 }),
  createProps: () => ({
    assetId: null,
    fit: 'contain',
    borderRadius: 0,
    lockRatio: true,
    fromObject: null,
    ...EFFECT_DEFAULTS,
  }),
  validateProps(props) {
    const p = props as Partial<ImageProps> | null
    const errors: string[] = []
    if (!p || (p.assetId !== null && !isId(p.assetId, 'asset'))) errors.push('assetId')
    if (!p || !IMAGE_FITS.includes(p.fit as ImageFit)) errors.push('fit')
    if (!p || !isNum(p.borderRadius, 0)) errors.push('borderRadius')
    if (!p || typeof p.lockRatio !== 'boolean') errors.push('lockRatio')
    if (
      !p ||
      !(
        p.fromObject === null ||
        (typeof p.fromObject === 'object' &&
          (p.fromObject.folder === null || typeof p.fromObject.folder === 'string'))
      )
    )
      errors.push('fromObject')
    if (!p || !isEffects(p)) errors.push('effects')
    return errors
  },
  assetIds: (props) => (props.assetId ? [props.assetId] : []),
  mapFormulas: (props, map) => mapEffectFormulas(props, map),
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
    borderRadius: DEFAULT_CORNER_RADIUS,
    shadow: false,
    autoHeight: true,
    styleId: null,
    styleOverrides: [],
    links: [],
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
    if (typeof p.autoHeight !== 'boolean') errors.push('autoHeight')
    if (!isStyled(p)) errors.push('style')
    if (!Array.isArray(p.links) || !p.links.every(isTextLink)) errors.push('links')
    return errors
  },
  assetIds: () => [],
  styleKeys: TEXT_STYLE_KEYS,
  mapFormulas: (props, map) => {
    const text = mapLocalizedTemplate(props.text, map, 'text')
    let linksChanged = false
    const links = (props.links ?? []).map((l, i) => {
      const enabledIf = map(l.enabledIf, 'expression', `links.${i}.enabledIf`)
      const disabledHint = mapLocalizedTemplate(l.disabledHint, map, `links.${i}.disabledHint`)
      const actions = mapActionFormulas(l.actions, map, `links.${i}.actions`)
      if (enabledIf === l.enabledIf && disabledHint === l.disabledHint && actions === l.actions)
        return l
      linksChanged = true
      return { ...l, enabledIf, disabledHint, actions }
    })
    return text === props.text && !linksChanged
      ? props
      : { ...props, text, links: linksChanged ? links : props.links }
  },
})

// ---------------------------------------------------------------------------
// Etappe 2b: Button und Video
// ---------------------------------------------------------------------------

export type ButtonState = 'normal' | 'hover' | 'pressed' | 'disabled'
export const BUTTON_STATES: readonly ButtonState[] = ['normal', 'hover', 'pressed', 'disabled']

/** Aussehen eines Buttons in einem Zustand. Bei „hover“, „pressed“, „disabled“ gilt: `null` = wie normal. */
export interface ButtonLook {
  backgroundColor: string | null
  textColor: string | null
  borderColor: string | null
  imageAssetId: Id | null
  /** Vergrößern/Verkleinern, z. B. 1.05 beim Drüberfahren */
  scale: number | null
  opacity: number | null
}

export interface ButtonProps extends StyledProps {
  /** Klicksound: Standard des Projekts, keiner oder ein bestimmter Sound (Etappe 5c) */
  clickSound: 'default' | 'none' | Id
  /** Seitenübergang beim Klick: der des Projekts oder ein eigener (Etappe 5e) */
  transition: ButtonTransition
  label: LocalizedText
  /** Wohin der Button führt (Etappe 3) – `null` = noch nicht verbunden */
  /** Wohin der Button führt: Seite oder Logik-Knoten (Etappe 4d) */
  target: { kind: 'page'; pageId: Id } | { kind: 'node'; nodeId: Id } | null
  /** Klickbar nur, wenn diese Bedingung stimmt (leer = immer) */
  enabledIf: string
  /** Wenn die Bedingung nicht stimmt: ausgegraut (mit Hinweis) oder ganz ausgeblendet */
  whenDisabled: 'grey' | 'hide'
  /** Hinweis beim Klick auf einen ausgegrauten Button, z. B. „Zu wenig Geld“ */
  disabledHint: LocalizedText
  /**
   * Davids Wunsch: weitere Bedingungen mit je eigenem Hinweis (z. B. „Ruf zu niedrig“).
   * Klickbar nur, wenn alle stimmen; der Hinweis kommt von der ersten, die nicht stimmt.
   */
  moreConditions: ButtonCondition[]
  /** Was beim Klick passiert, bevor zum Ziel gewechselt wird */
  actions: Action[]
  fontFamily: string
  fontSize: number
  bold: boolean
  borderWidth: number
  borderRadius: number
  shadow: boolean
  normal: ButtonLook
  hover: ButtonLook
  pressed: ButtonLook
  disabled: ButtonLook
}

const emptyLook = (): ButtonLook => ({
  backgroundColor: null,
  textColor: null,
  borderColor: null,
  imageAssetId: null,
  scale: null,
  opacity: null,
})

export interface ResolvedButtonLook {
  backgroundColor: string | null
  textColor: string
  borderColor: string | null
  imageAssetId: Id | null
  scale: number
  opacity: number
}

/** Aussehen in einem Zustand – fehlende Werte kommen vom Normalzustand. */
export function resolveButtonLook(p: ButtonProps, state: ButtonState): ResolvedButtonLook {
  const n = p.normal
  const s = state === 'normal' ? n : p[state]
  return {
    backgroundColor: s.backgroundColor ?? n.backgroundColor,
    textColor: s.textColor ?? n.textColor ?? '#ffffff',
    borderColor: s.borderColor ?? n.borderColor,
    imageAssetId: s.imageAssetId ?? n.imageAssetId,
    scale: s.scale ?? n.scale ?? 1,
    opacity: s.opacity ?? n.opacity ?? 1,
  }
}

export type VideoFit = 'contain' | 'cover'

export interface VideoProps extends EffectProps {
  assetId: Id | null
  fit: VideoFit
  autoplay: boolean
  loop: boolean
  muted: boolean
  /** Abspiel-Leiste für den Spieler anzeigen */
  controls: boolean
  /** Was die Musik macht, solange das Video mit Ton läuft (Etappe 5d) */
  musicDuring: 'keep' | 'duck' | 'pause'
  /** Beim Größe-Ändern Seitenverhältnis beibehalten (Umschalttaste kehrt es um) */
  lockRatio: boolean
  /** Eckrundung in px (Davids Wunsch: wie bei Bildern) */
  borderRadius: number
}

const isLook = (l: unknown): boolean => {
  const x = l as Partial<ButtonLook> | null
  return (
    !!x &&
    [x.backgroundColor, x.textColor, x.borderColor].every((c) => c === null || isColor(c)) &&
    (x.imageAssetId === null || isId(x.imageAssetId, 'asset')) &&
    (x.scale === null || isNum(x.scale, 0.1, 5)) &&
    (x.opacity === null || isNum(x.opacity, 0, 1))
  )
}

registerElementType<ButtonProps>({
  type: 'button',
  labelKey: 'elements.button',
  defaultSize: () => ({ width: 420, height: 110 }),
  createProps: () => ({
    label: {},
    target: null,
    enabledIf: '',
    whenDisabled: 'grey',
    disabledHint: {},
    moreConditions: [],
    actions: [],
    fontFamily: 'Inter',
    fontSize: 44,
    bold: true,
    borderWidth: 0,
    borderRadius: DEFAULT_CORNER_RADIUS,
    shadow: true,
    normal: {
      ...emptyLook(),
      backgroundColor: '#c25a12',
      textColor: '#ffffff',
      borderColor: '#ffffff',
      scale: 1,
      opacity: 1,
    },
    hover: { ...emptyLook(), backgroundColor: '#d96a1d', scale: 1.04 },
    pressed: { ...emptyLook(), backgroundColor: '#a94c0d', scale: 0.97 },
    disabled: { ...emptyLook(), backgroundColor: '#55575d', textColor: '#b8b8b8', opacity: 0.8 },
    styleId: null,
    styleOverrides: [],
    clickSound: 'default',
    transition: 'default',
  }),
  validateProps(props) {
    const p = props as Partial<ButtonProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (typeof p.label !== 'object' || p.label === null) errors.push('label')
    if (
      p.target !== null &&
      !(
        typeof p.target === 'object' &&
        ((p.target?.kind === 'page' && isId(p.target.pageId, 'page')) ||
          (p.target?.kind === 'node' && isId(p.target.nodeId, 'node')))
      )
    ) {
      errors.push('target')
    }
    if (typeof p.enabledIf !== 'string') errors.push('enabledIf')
    if (p.whenDisabled !== 'grey' && p.whenDisabled !== 'hide') errors.push('whenDisabled')
    if (typeof p.disabledHint !== 'object' || p.disabledHint === null) errors.push('disabledHint')
    if (!Array.isArray(p.moreConditions) || !p.moreConditions.every(isButtonCondition))
      errors.push('moreConditions')
    if (!validateActions(p.actions)) errors.push('actions')
    if (typeof p.fontFamily !== 'string') errors.push('fontFamily')
    if (!isNum(p.fontSize, 1, 2000)) errors.push('fontSize')
    if (!isNum(p.borderWidth, 0, 200) || !isNum(p.borderRadius, 0)) errors.push('border')
    for (const state of BUTTON_STATES) if (!isLook(p[state])) errors.push(state)
    if (!isStyled(p)) errors.push('style')
    if (!(p.clickSound === 'default' || p.clickSound === 'none' || isId(p.clickSound, 'asset')))
      errors.push('clickSound')
    if (!isButtonTransition(p.transition)) errors.push('transition')
    return errors
  },
  styleKeys: BUTTON_STYLE_KEYS,
  assetIds: (p) => [
    ...BUTTON_STATES.map((s) => p[s].imageAssetId).filter((id): id is Id => id !== null),
    ...(p.clickSound !== 'default' && p.clickSound !== 'none' ? [p.clickSound] : []),
  ],
  mapFormulas: (props, map) => {
    const label = mapLocalizedTemplate(props.label, map, 'label')
    const enabledIf = map(props.enabledIf, 'expression', 'enabledIf')
    const disabledHint = mapLocalizedTemplate(props.disabledHint, map, 'disabledHint')
    const actions = mapActionFormulas(props.actions, map, 'actions')
    let moreChanged = false
    const moreConditions = props.moreConditions.map((c, i) => {
      const condition = map(c.condition, 'expression', `moreConditions.${i}`)
      const hint = mapLocalizedTemplate(c.hint, map, `moreConditions.${i}.hint`)
      if (condition === c.condition && hint === c.hint) return c
      moreChanged = true
      return { ...c, condition, hint }
    })
    return label === props.label &&
      enabledIf === props.enabledIf &&
      disabledHint === props.disabledHint &&
      actions === props.actions &&
      !moreChanged
      ? props
      : {
          ...props,
          label,
          enabledIf,
          disabledHint,
          actions,
          moreConditions: moreChanged ? moreConditions : props.moreConditions,
        }
  },
})

registerElementType<VideoProps>({
  type: 'video',
  labelKey: 'elements.video',
  defaultSize: () => ({ width: 960, height: 540 }),
  createProps: () => ({
    assetId: null,
    fit: 'contain',
    autoplay: true,
    loop: false,
    muted: false,
    controls: false,
    lockRatio: true,
    musicDuring: 'duck',
    borderRadius: 0,
    ...EFFECT_DEFAULTS,
  }),
  validateProps(props) {
    const p = props as Partial<VideoProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (p.assetId !== null && !isId(p.assetId, 'asset')) errors.push('assetId')
    if (!['contain', 'cover'].includes(p.fit as string)) errors.push('fit')
    for (const key of ['autoplay', 'loop', 'muted', 'controls', 'lockRatio'] as const)
      if (typeof p[key] !== 'boolean') errors.push(key)
    if (!['keep', 'duck', 'pause'].includes(p.musicDuring as string)) errors.push('musicDuring')
    if (!isNum(p.borderRadius, 0)) errors.push('borderRadius')
    if (!isEffects(p)) errors.push('effects')
    return errors
  },
  assetIds: (p) => (p.assetId ? [p.assetId] : []),
  mapFormulas: (props, map) => mapEffectFormulas(props, map),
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
