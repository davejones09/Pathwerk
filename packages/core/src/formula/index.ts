import type { Language } from '../i18n'
import { FormulaError } from './errors'
import {
  evaluate,
  functionNames,
  suggestName,
  truthy,
  typeOf,
  type FormulaEnvironment,
  type Value,
  type ValueType,
} from './evaluate'
import {
  KEYWORDS,
  namesIn,
  parseAssignment,
  parseFormula,
  type AssignOp,
  type FormulaNode,
} from './parser'
import { parseTemplate } from './template'

export * from './errors'
export * from './lexer'
export * from './parser'
export * from './evaluate'
export * from './template'

/** Wo eine Formel steht – Bedingung, Aktion oder Text mit `{…}`. */
export type FormulaKind = 'expression' | 'action' | 'template'

export interface FormulaProblem {
  message: string
  start: number
  end: number
}

/**
 * Formel prüfen, ohne sie auszuführen: Schreibweise und unbekannte Namen.
 * `known` = alle Namen, die es gibt (Variablen, Kalender-Werte …).
 */
export function checkFormula(
  src: string,
  kind: FormulaKind,
  known: readonly string[],
  language: Language,
): FormulaProblem | null {
  try {
    // Bei Texten liegen die Formeln in `{…}` – Stellen auf den ganzen Text umrechnen
    const nodes: { node: FormulaNode; offset: number }[] =
      kind === 'template'
        ? parseTemplate(src).flatMap((p) =>
            p.kind === 'value' ? [{ node: p.node, offset: p.start + 1 }] : [],
          )
        : kind === 'action'
          ? (() => {
              const a = parseAssignment(src)
              if (!hasName(known, a.target)) {
                throw new FormulaError('unknownName', a.targetStart, a.targetEnd, {
                  name: a.target,
                  ...suggest(a.target, known),
                })
              }
              return [{ node: a.value, offset: 0 }]
            })()
          : [{ node: parseFormula(src), offset: 0 }]
    // Unbekannte Namen finden, ohne zu rechnen (Werte stehen erst im Spiel fest)
    for (const { node, offset } of nodes) {
      const unknown = firstUnknownName(node, known)
      if (unknown) {
        throw new FormulaError('unknownName', unknown.start + offset, unknown.end + offset, {
          name: unknown.name,
          ...suggest(unknown.name, known),
        })
      }
    }
    return null
  } catch (e) {
    if (e instanceof FormulaError) {
      return { message: e.messageIn(language), start: e.start, end: e.end }
    }
    throw e
  }
}

function hasName(known: readonly string[], name: string): boolean {
  const lower = name.toLowerCase()
  return known.some((k) => k.toLowerCase() === lower)
}

function suggest(name: string, known: readonly string[]): { suggestion?: string } {
  const s = suggestName(name, known)
  return s ? { suggestion: s } : {}
}

/** Erster Name im Baum, den es nicht gibt – mit seiner Stelle. */
function firstUnknownName(
  node: FormulaNode,
  known: readonly string[],
): { name: string; start: number; end: number } | null {
  switch (node.type) {
    case 'name':
      return hasName(known, node.name) ? null : node
    case 'unary':
      return firstUnknownName(node.arg, known)
    case 'binary':
      return firstUnknownName(node.left, known) ?? firstUnknownName(node.right, known)
    case 'list':
    case 'call':
      for (const child of node.type === 'list' ? node.items : node.args) {
        const hit = firstUnknownName(child, known)
        if (hit) return hit
      }
      return null
    default:
      return null
  }
}

/** Bedingung ausrechnen. Kaputte Formel = Nein (das Spiel läuft weiter, Prüfen meldet sie). */
export function evaluateCondition(src: string, env: FormulaEnvironment): boolean {
  if (src.trim() === '') return true
  try {
    return truthy(evaluate(parseFormula(src), env))
  } catch {
    return false
  }
}

/** Formel ausrechnen; leer oder kaputt = `null` (z. B. für Effekt-Stärken). */
export function evaluateValue(src: string, env: FormulaEnvironment): Value | null {
  if (src.trim() === '') return null
  try {
    return evaluate(parseFormula(src), env)
  } catch {
    return null
  }
}

/** Ergebnis einer Aktion: welcher Wert bekommt welchen neuen Inhalt. */
export interface AssignmentResult {
  target: string
  value: Value
}

/** Aktion ausrechnen (`geld -= 500`), ohne etwas zu verändern. */
export function computeAssignment(src: string, env: FormulaEnvironment): AssignmentResult {
  const a = parseAssignment(src)
  const right = evaluate(a.value, env)
  if (a.op === '=') return { target: a.target, value: right }
  const current = env.get(a.target)
  if (current === undefined) {
    throw new FormulaError('unknownName', a.targetStart, a.targetEnd, { name: a.target })
  }
  const op = a.op.slice(0, 1) as '+' | '-' | '*' | '/'
  // Über denselben Rechner wie in Formeln (Listen, Texte, Teilen durch 0 …)
  const node = {
    type: 'binary' as const,
    op,
    left: { type: 'name' as const, name: a.target, start: a.targetStart, end: a.targetEnd },
    right: a.value,
    start: 0,
    end: src.length,
  }
  return { target: a.target, value: evaluate(node, env) }
}

/** Welche Namen eine Formel liest und (bei Aktionen) welchen sie ändert. */
export function formulaUsage(
  src: string,
  kind: FormulaKind,
): { reads: string[]; writes: string[] } {
  try {
    if (kind === 'template') {
      const names = new Set<string>()
      for (const p of parseTemplate(src)) if (p.kind === 'value') namesIn(p.node, names)
      return { reads: [...names], writes: [] }
    }
    if (kind === 'action') {
      const a = parseAssignment(src)
      const reads = namesIn(a.value)
      if (a.op !== '=') reads.add(a.target)
      return { reads: [...reads], writes: [a.target] }
    }
    return { reads: [...namesIn(parseFormula(src))], writes: [] }
  } catch {
    return { reads: [], writes: [] }
  }
}

export interface Completion {
  label: string
  kind: 'name' | 'function' | 'keyword'
}

/**
 * Vorschläge beim Tippen: das angefangene Wort vor dem Cursor wird ergänzt.
 * Liefert, welcher Bereich ersetzt wird und die passenden Namen.
 */
export function completionsAt(
  src: string,
  cursor: number,
  names: readonly string[],
): { from: number; to: number; items: Completion[] } {
  let from = cursor
  while (from > 0 && /[\p{L}\p{N}_.]/u.test(src[from - 1]!)) from--
  const prefix = src.slice(from, cursor).toLowerCase()
  const all: Completion[] = [
    ...names.map((n) => ({ label: n, kind: 'name' as const })),
    ...[
      'wenn',
      'min',
      'max',
      'runden',
      'abs',
      'länge',
      'enthält',
      'summe',
      'begrenzen',
      'zufall',
    ].map((n) => ({ label: n, kind: 'function' as const })),
    ...['und', 'oder', 'nicht', 'wahr', 'falsch'].map((n) => ({
      label: n,
      kind: 'keyword' as const,
    })),
  ]
  const items =
    prefix === ''
      ? all.filter((c) => c.kind === 'name')
      : all.filter(
          (c) => c.label.toLowerCase().startsWith(prefix) && c.label.toLowerCase() !== prefix,
        )
  return { from, to: cursor, items: items.slice(0, 12) }
}

/** Ist das ein erlaubter Name für eine Variable? (Buchstabe am Anfang, kein Schlüsselwort) */
export function isValidName(name: string): boolean {
  return (
    /^[\p{L}_][\p{L}\p{N}_]*(\.[\p{L}_][\p{L}\p{N}_]*)*$/u.test(name) &&
    !KEYWORDS.has(name.toLowerCase()) &&
    !functionNames().includes(name.toLowerCase()) &&
    !['wenn', 'if'].includes(name.toLowerCase())
  )
}

export type { AssignOp, Value, ValueType }
export { typeOf }
