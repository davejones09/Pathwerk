import { findCharacter, characterName, portraitFor } from './characters'
import { mapLocalizedTemplate, registerElementType, type PageElement } from './elements'
import { evaluateCondition, renderTemplate } from './formula'
import { resolveText, type Language, type LocalizedText } from './i18n'
import { createId, isId, type Id } from './ids'
import { hideClickStep } from './motion'
import { registerNodeType, type LogicNode } from './nodes'
import type { ProjectData } from './project-data'
import { gameEnvironment, type GameValues } from './variables'

/**
 * Etappe 6e: Dialoge.
 * - Element `dialogBox`: eine Figur sagt etwas auf einer Seite (Figur aus dem Reiter auf die Seite ziehen).
 * - Logik-Kasten `dialog`: mehrere Zeilen nacheinander, danach Antworten – jede Antwort ein Ausgang.
 *   Das Spiel hält an diesem Kasten an (`GameState.dialog`), bis der Spieler antwortet.
 */

const isColor = (v: unknown): boolean =>
  typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v)
const isText = (v: unknown): v is LocalizedText =>
  !!v && typeof v === 'object' && Object.values(v).every((x) => typeof x === 'string')

// ---------------------------------------------------------------------------
// Dialogbox auf der Seite
// ---------------------------------------------------------------------------

export interface DialogBoxProps {
  /** Wer spricht – `null` = Erzähler (ohne Namen und Bild) */
  characterId: Id | null
  /** Stimmung → welches Portrait */
  mood: string
  text: LocalizedText
  portraitSide: 'left' | 'right'
  showPortrait: boolean
  showName: boolean
  backColor: string
  textColor: string
  fontSize: number
  fontFamily: string
  borderRadius: number
  /** Text erscheint Buchstabe für Buchstabe (Tempo aus der Einstellung „Textgeschwindigkeit“) */
  typewriter: boolean
  /**
   * Prüfstein: weitere Zeilen in derselben Box. Jeder Klick auf die Seite zeigt die nächste
   * (als Klick-Schritte nach dem Schritt der Box) – nach der letzten passiert nichts mehr.
   * Fehlt in älteren Seiten = keine weiteren Zeilen.
   */
  more?: DialogBoxLine[]
  /**
   * Davids Wunsch: wie lange die Box bleibt – `null`/fehlt = bleibt stehen,
   * sonst verschwindet sie beim Klick Nr. … (für Boxen untereinander wie in einem Chat)
   */
  hideStep?: number | null
}

/** Klick-Nr., bei der die Box verschwindet (oder null) */
export function dialogBoxHideStep(p: Partial<DialogBoxProps>): number | null {
  return typeof p.hideStep === 'number' && p.hideStep >= 1 ? Math.round(p.hideStep) : null
}

/** Eine weitere Zeile der Dialogbox */
export interface DialogBoxLine {
  id: string
  characterId: Id | null
  text: LocalizedText
}

export function createDialogBoxLine(characterId: Id | null = null): DialogBoxLine {
  return { id: `z${createId('node').slice(4, 12)}`, characterId, text: {} }
}

/** Weitere Zeilen einer Dialogbox (leer, wenn keine) */
export function dialogBoxLines(p: Partial<DialogBoxProps>): DialogBoxLine[] {
  return Array.isArray(p.more) ? p.more : []
}

/**
 * Welche Zeile gerade dran ist: 0 = erste (`text`), 1 = erste weitere Zeile …
 * `base` = Klick-Schritt der Box selbst (0, wenn sie beim Betreten erscheint).
 */
export function dialogBoxLineIndex(
  p: Partial<DialogBoxProps>,
  base: number,
  revealed: number,
): number {
  return Math.max(0, Math.min(dialogBoxLines(p).length, revealed - base))
}

/**
 * Alle Klick-Schritte eines Elements: sein eigener („Erscheinen: beim Klick“) und bei
 * Dialogboxen je weitere Zeile einer mehr.
 */
export function elementClickSteps(el: Pick<PageElement, 'type' | 'props' | 'animation'>): number[] {
  const own = el.animation && el.animation.trigger === 'click' ? el.animation.step : null
  const vanish = hideClickStep(el.animation)
  if (el.type !== 'dialogBox')
    return [...(own === null ? [] : [own]), ...(vanish === null ? [] : [vanish])]
  const base = own ?? 0
  const p = el.props as Partial<DialogBoxProps>
  const lines = dialogBoxLines(p)
  const hide = dialogBoxHideStep(p)
  return [
    ...(own === null ? [] : [own]),
    ...lines.map((_, i) => base + i + 1),
    ...(hide === null ? [] : [hide]),
    ...(vanish === null ? [] : [vanish]),
  ]
}

/** Ist die Dialogbox schon wieder verschwunden? */
export function dialogBoxGone(el: Pick<PageElement, 'type' | 'props'>, revealed: number): boolean {
  if (el.type !== 'dialogBox') return false
  const hide = dialogBoxHideStep(el.props as Partial<DialogBoxProps>)
  return hide !== null && revealed >= hide
}

registerElementType<DialogBoxProps>({
  type: 'dialogBox',
  labelKey: 'elements.dialogBox',
  defaultSize: () => ({ width: 1600, height: 300 }),
  createProps: () => ({
    characterId: null,
    mood: '',
    text: {},
    portraitSide: 'left',
    showPortrait: true,
    showName: true,
    backColor: '#000000cc',
    textColor: '#ffffff',
    fontSize: 36,
    fontFamily: 'Inter',
    borderRadius: 18,
    typewriter: true,
  }),
  validateProps(props) {
    const p = props as Partial<DialogBoxProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (!(p.characterId === null || isId(p.characterId, 'character'))) errors.push('characterId')
    if (typeof p.mood !== 'string') errors.push('mood')
    if (!isText(p.text)) errors.push('text')
    if (!['left', 'right'].includes(p.portraitSide as string)) errors.push('portraitSide')
    for (const k of ['showPortrait', 'showName', 'typewriter'] as const)
      if (typeof p[k] !== 'boolean') errors.push(k)
    for (const k of ['backColor', 'textColor'] as const) if (!isColor(p[k])) errors.push(k)
    for (const k of ['fontSize', 'borderRadius'] as const)
      if (typeof p[k] !== 'number' || (p[k] as number) < 0) errors.push(k)
    if (typeof p.fontFamily !== 'string') errors.push('fontFamily')
    if (
      p.more !== undefined &&
      !(
        Array.isArray(p.more) &&
        p.more.every(
          (l) =>
            l &&
            typeof l.id === 'string' &&
            (l.characterId === null || isId(l.characterId, 'character')) &&
            isText(l.text),
        )
      )
    )
      errors.push('more')
    if (
      p.hideStep !== undefined &&
      p.hideStep !== null &&
      !(typeof p.hideStep === 'number' && p.hideStep >= 1)
    )
      errors.push('hideStep')
    return errors
  },
  assetIds: () => [],
  mapFormulas: (p, map) => {
    const text = mapLocalizedTemplate(p.text, map, 'text')
    const lines = dialogBoxLines(p)
    const more = lines.map((l, i) => {
      const t = mapLocalizedTemplate(l.text, map, `more.${i}`)
      return t === l.text ? l : { ...l, text: t }
    })
    const moreChanged = more.some((l, i) => l !== lines[i])
    if (text === p.text && !moreChanged) return p
    return { ...p, text, ...(moreChanged ? { more } : {}) }
  },
})

// ---------------------------------------------------------------------------
// Kasten „Dialog“
// ---------------------------------------------------------------------------

export interface DialogLine {
  id: string
  characterId: Id | null
  mood: string
  text: LocalizedText
}

export interface DialogAnswer {
  id: string
  text: LocalizedText
  /** Nur zeigen, wenn … (leer = immer) */
  condition: string
}

export interface DialogNodeProps {
  lines: DialogLine[]
  answers: DialogAnswer[]
}

const rowId = (prefix: string): string => `${prefix}${createId('node').slice(4, 12)}`

export function createDialogLine(characterId: Id | null = null): DialogLine {
  return { id: rowId('d'), characterId, mood: '', text: {} }
}

export function createDialogAnswer(): DialogAnswer {
  return { id: rowId('a'), text: {}, condition: '' }
}

registerNodeType<DialogNodeProps>({
  type: 'dialog',
  labelKey: 'nodes.dialog',
  icon: '💬',
  hasInput: true,
  create: (data) => ({ lines: [createDialogLine(data.characters?.[0]?.id ?? null)], answers: [] }),
  validate: (p) => {
    const d = p as DialogNodeProps
    if (!d || !Array.isArray(d.lines) || !Array.isArray(d.answers)) return false
    return (
      d.lines.every(
        (l) =>
          !!l &&
          typeof l.id === 'string' &&
          (l.characterId === null || isId(l.characterId, 'character')) &&
          typeof l.mood === 'string' &&
          isText(l.text),
      ) &&
      d.answers.every(
        (a) =>
          !!a &&
          typeof a.id === 'string' &&
          /^a[a-z0-9]+$/.test(a.id) &&
          isText(a.text) &&
          typeof a.condition === 'string',
      )
    )
  },
  outputs: (p, _data, language) =>
    p.answers.length === 0
      ? [{ id: 'out', labelKey: 'nodes.next' }]
      : p.answers.map((a, i) => ({
          id: a.id,
          text: resolveText(a.text, language, language) || `${i + 1}.`,
        })),
  mapFormulas: (p, map) => {
    let changed = false
    const lines = p.lines.map((l, i) => {
      const text = mapLocalizedTemplate(l.text, map, `lines.${i}.text`)
      if (text === l.text) return l
      changed = true
      return { ...l, text }
    })
    const answers = p.answers.map((a, i) => {
      const text = mapLocalizedTemplate(a.text, map, `answers.${i}.text`)
      const condition = map(a.condition, 'expression', `answers.${i}.condition`)
      if (text === a.text && condition === a.condition) return a
      changed = true
      return { ...a, text, condition }
    })
    return changed ? { ...p, lines, answers } : p
  },
  // Das Spiel hält hier an – weiter geht es mit `answerDialog`
  run: (_p, ctx) => ({ values: ctx.values, messages: ctx.messages, wait: true }),
})

// ---------------------------------------------------------------------------
// Für den Player: was gerade gezeigt wird
// ---------------------------------------------------------------------------

export interface ShownLine {
  id: string
  name: string
  color: string
  portraitAssetId: Id | null
  voiceAssetId: Id | null
  text: string
}

export interface ShownDialog {
  nodeId: Id
  lines: ShownLine[]
  /** Leer = nur „Weiter“ */
  answers: { id: string; text: string }[]
}

type Data = Pick<ProjectData, 'variables'> & Partial<ProjectData>

/** Eine Zeile mit Namen, Farbe, Portrait und fertigem Text (`{…}` ausgefüllt) */
export function showLine(
  data: Data,
  values: GameValues,
  line: Pick<DialogLine, 'characterId' | 'mood' | 'text'> & { id?: string },
  language: Language,
  fallbackLanguage: Language,
): ShownLine {
  const c = findCharacter(data, line.characterId)
  const env = gameEnvironment(data, values)
  return {
    id: line.id ?? '',
    // Davids Wunsch: Figuren-Name darf `{spielername}` enthalten
    name: c ? renderTemplate(characterName(data, c, values), env, language) : '',
    color: c?.color ?? '#ffffff',
    portraitAssetId: c ? portraitFor(c, line.mood) : null,
    voiceAssetId: c?.voiceAssetId ?? null,
    text: renderTemplate(resolveText(line.text, language, fallbackLanguage), env, language),
  }
}

/** Der Dialog, an dem das Spiel gerade steht – `null`, wenn keiner (mehr) da ist */
export function shownDialog(
  data: Data,
  values: GameValues,
  nodeId: Id | null | undefined,
  language: Language,
  fallbackLanguage: Language,
): ShownDialog | null {
  const node: LogicNode | undefined = nodeId ? data.nodes?.find((n) => n.id === nodeId) : undefined
  if (!node || node.type !== 'dialog') return null
  const p = node.props as unknown as DialogNodeProps
  const env = gameEnvironment(data, values)
  return {
    nodeId: node.id,
    lines: p.lines.map((l) => showLine(data, values, l, language, fallbackLanguage)),
    answers: p.answers
      .filter((a) => a.condition.trim() === '' || evaluateCondition(a.condition, env))
      .map((a) => ({
        id: a.id,
        text: renderTemplate(resolveText(a.text, language, fallbackLanguage), env, language),
      })),
  }
}
