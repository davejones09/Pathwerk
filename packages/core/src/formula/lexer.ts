import { FormulaError } from './errors'

/**
 * Zerlegt eine Formel in Bausteine („Tokens“). Kein `eval` (Grundregel 7) –
 * jede Formel wird von Hand gelesen und gerechnet.
 */

export type TokenKind =
  | 'number'
  | 'string'
  | 'name'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma'
  | 'eof'

export interface Token {
  kind: TokenKind
  /** Text des Bausteins (bei Texten ohne Anführungszeichen) */
  value: string
  start: number
  end: number
}

// Längere Zeichen zuerst, damit „<=“ nicht als „<“ + „=“ gelesen wird
const OPERATORS = [
  '+=',
  '-=',
  '*=',
  '/=',
  '==',
  '!=',
  '<>',
  '<=',
  '>=',
  '&&',
  '||',
  '+',
  '-',
  '*',
  '/',
  '%',
  '^',
  '<',
  '>',
  '=',
  '!',
]

const NAME_START = /[\p{L}_]/u
const NAME_PART = /[\p{L}\p{N}_]/u

export function tokenize(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    const start = i
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      while (i < src.length && /[0-9]/.test(src[i]!)) i++
      if (src[i] === '.' && /[0-9]/.test(src[i + 1] ?? '')) {
        i++
        while (i < src.length && /[0-9]/.test(src[i]!)) i++
      }
      tokens.push({ kind: 'number', value: src.slice(start, i), start, end: i })
      continue
    }
    if (ch === '"' || ch === "'" || ch === '„' || ch === '“') {
      // Deutsche Anführungszeichen „…“ gehen auch
      const close = ch === '„' ? '“' : ch
      i++
      let text = ''
      while (i < src.length && src[i] !== close && !(close === '“' && src[i] === '"')) {
        if (src[i] === '\\' && i + 1 < src.length) {
          text += src[i + 1]
          i += 2
        } else {
          text += src[i]
          i++
        }
      }
      if (i >= src.length) throw new FormulaError('unclosedString', start, src.length)
      i++
      tokens.push({ kind: 'string', value: text, start, end: i })
      continue
    }
    if (NAME_START.test(ch)) {
      i++
      // Punkte gehören zum Namen, z. B. `kamera.foto` – aber nicht am Ende
      while (
        i < src.length &&
        (NAME_PART.test(src[i]!) || (src[i] === '.' && NAME_START.test(src[i + 1] ?? '')))
      ) {
        i++
      }
      tokens.push({ kind: 'name', value: src.slice(start, i), start, end: i })
      continue
    }
    const simple: Partial<Record<string, TokenKind>> = {
      '(': 'lparen',
      ')': 'rparen',
      '[': 'lbracket',
      ']': 'rbracket',
      ',': 'comma',
      ';': 'comma',
    }
    const kind = simple[ch]
    if (kind) {
      tokens.push({ kind, value: ch, start, end: i + 1 })
      i++
      continue
    }
    const op = OPERATORS.find((o) => src.startsWith(o, i))
    if (op) {
      tokens.push({ kind: 'op', value: op, start, end: i + op.length })
      i += op.length
      continue
    }
    throw new FormulaError('unexpectedChar', start, start + 1, { char: ch })
  }
  tokens.push({ kind: 'eof', value: '', start: src.length, end: src.length })
  return tokens
}
