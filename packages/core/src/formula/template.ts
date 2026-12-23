import type { Language } from '../i18n'
import { FormulaError } from './errors'
import { evaluate, type FormulaEnvironment, type Value } from './evaluate'
import { tokenize } from './lexer'
import { parseFormula, type FormulaNode } from './parser'

/**
 * Texte mit Werten: „Konto: {geld} €“. In den Klammern steht eine Formel,
 * optional mit Nachkommastellen: `{geld:2}` → 1.234,50. `{{` schreibt eine echte Klammer.
 */
export type TemplatePart =
  | { kind: 'text'; text: string }
  | {
      kind: 'value'
      src: string
      node: FormulaNode
      decimals: number | null
      start: number
      end: number
    }

export function parseTemplate(text: string): TemplatePart[] {
  const parts: TemplatePart[] = []
  let literal = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]!
    if (ch === '{' && text[i + 1] === '{') {
      literal += '{'
      i += 2
      continue
    }
    if (ch === '}' && text[i + 1] === '}') {
      literal += '}'
      i += 2
      continue
    }
    if (ch !== '{') {
      literal += ch
      i++
      continue
    }
    const close = text.indexOf('}', i + 1)
    if (close < 0) throw new FormulaError('unclosedBrace', i, text.length)
    if (literal) parts.push({ kind: 'text', text: literal })
    literal = ''
    let inner = text.slice(i + 1, close)
    let decimals: number | null = null
    const format = /:(\d)\s*$/.exec(inner)
    if (format) {
      decimals = Number(format[1])
      inner = inner.slice(0, format.index)
    }
    const offset = i + 1
    let node: FormulaNode
    try {
      node = parseFormula(inner)
    } catch (e) {
      // Stellen auf den ganzen Text umrechnen, damit der Editor richtig markiert
      if (e instanceof FormulaError) {
        throw new FormulaError(e.code, e.start + offset, e.end + offset, e.params)
      }
      throw e
    }
    parts.push({ kind: 'value', src: inner, node, decimals, start: i, end: close + 1 })
    i = close + 1
  }
  if (literal) parts.push({ kind: 'text', text: literal })
  return parts
}

/** Enthält der Text überhaupt `{…}`? (schnelle Prüfung, damit normale Texte nichts kosten) */
export function hasTemplate(text: string): boolean {
  return text.includes('{') || text.includes('}}')
}

const LOCALES: Record<Language, string> = { de: 'de-DE', en: 'en-US', es: 'es-ES' }
const YES_NO: Record<Language, [string, string]> = {
  de: ['Ja', 'Nein'],
  en: ['Yes', 'No'],
  es: ['Sí', 'No'],
}

/** Wert für die Anzeige im Spiel – Zahlen nach Spielsprache (Davids Wahl): 1.234,5 / 1,234.5 */
export function formatValue(
  value: Value,
  language: Language,
  decimals: number | null = null,
): string {
  if (Array.isArray(value)) return value.map((v) => formatValue(v, language, decimals)).join(', ')
  if (typeof value === 'boolean') return YES_NO[language][value ? 0 : 1]
  if (typeof value === 'string') return value
  return new Intl.NumberFormat(LOCALES[language], {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? 2,
  }).format(value)
}

/**
 * Text mit Werten füllen. Fehler in einer Klammer zeigen sich als „⚠“ im Text,
 * damit das Spiel nicht abstürzt; der Editor meldet sie beim Prüfen.
 */
export function renderTemplate(text: string, env: FormulaEnvironment, language: Language): string {
  if (!hasTemplate(text)) return text
  // Prüfstein: jede Klammer für sich – eine kaputte zeigt „⚠“, der Rest des Texts funktioniert
  let out = ''
  let i = 0
  while (i < text.length) {
    const ch = text[i]!
    if ((ch === '{' && text[i + 1] === '{') || (ch === '}' && text[i + 1] === '}')) {
      out += ch
      i += 2
      continue
    }
    if (ch !== '{') {
      out += ch
      i++
      continue
    }
    const close = text.indexOf('}', i + 1)
    if (close < 0) {
      out += text.slice(i)
      break
    }
    let inner = text.slice(i + 1, close)
    let decimals: number | null = null
    const format = /:(\d)\s*$/.exec(inner)
    if (format) {
      decimals = Number(format[1])
      inner = inner.slice(0, format.index)
    }
    try {
      out += formatValue(evaluate(parseFormula(inner), env), language, decimals)
    } catch {
      out += '⚠'
    }
    i = close + 1
  }
  return out
}

/**
 * Namen in einer Formel umbenennen (wenn eine Variable einen neuen Namen bekommt).
 * Ersetzt nur echte Namen – nicht Teile anderer Namen oder Texte in Anführungszeichen.
 * Ist die Formel kaputt, bleibt sie unverändert.
 */
export function renameInFormula(src: string, from: string, to: string): string {
  let tokens
  try {
    tokens = tokenize(src)
  } catch {
    return src
  }
  let out = ''
  let last = 0
  const lower = from.toLowerCase()
  for (const t of tokens) {
    if (t.kind !== 'name') continue
    const name = t.value.toLowerCase()
    // auch `kamera.foto`, wenn `kamera` umbenannt wird
    if (name === lower || name.startsWith(`${lower}.`)) {
      out += src.slice(last, t.start) + to + t.value.slice(from.length)
      last = t.end
    }
  }
  return out + src.slice(last)
}

/** Dasselbe für Texte mit `{…}`: nur innerhalb der Klammern wird umbenannt. */
export function renameInTemplate(text: string, from: string, to: string): string {
  if (!hasTemplate(text)) return text
  let parts: TemplatePart[]
  try {
    parts = parseTemplate(text)
  } catch {
    return text
  }
  let out = ''
  let last = 0
  for (const p of parts) {
    if (p.kind !== 'value') continue
    const renamed = renameInFormula(p.src, from, to)
    if (renamed !== p.src) {
      out += text.slice(last, p.start + 1) + renamed
      last = p.start + 1 + p.src.length
    }
  }
  return out + text.slice(last)
}
