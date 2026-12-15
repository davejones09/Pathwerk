import { FormulaError } from './errors'
import { tokenize, type Token } from './lexer'

/** Aufbau einer Formel als Baum – so kann sie ohne `eval` ausgerechnet werden. */
export type FormulaNode =
  | { type: 'number'; value: number; start: number; end: number }
  | { type: 'string'; value: string; start: number; end: number }
  | { type: 'bool'; value: boolean; start: number; end: number }
  | { type: 'list'; items: FormulaNode[]; start: number; end: number }
  | { type: 'name'; name: string; start: number; end: number }
  | { type: 'unary'; op: '-' | 'not'; arg: FormulaNode; start: number; end: number }
  | {
      type: 'binary'
      op: BinaryOp
      left: FormulaNode
      right: FormulaNode
      start: number
      end: number
    }
  | { type: 'call'; name: string; args: FormulaNode[]; start: number; end: number }

export type BinaryOp =
  '+' | '-' | '*' | '/' | '%' | '^' | '==' | '!=' | '<' | '<=' | '>' | '>=' | 'and' | 'or'

/** Schlüsselwörter auf Deutsch und Englisch (Davids Wunsch) */
const AND = new Set(['und', 'and'])
const OR = new Set(['oder', 'or'])
const NOT = new Set(['nicht', 'not'])
const TRUE = new Set(['wahr', 'true', 'ja', 'yes'])
const FALSE = new Set(['falsch', 'false', 'nein', 'no'])

export const KEYWORDS: ReadonlySet<string> = new Set([...AND, ...OR, ...NOT, ...TRUE, ...FALSE])

export function isKeyword(name: string): boolean {
  return KEYWORDS.has(name.toLowerCase())
}

const COMPARE: Record<string, BinaryOp> = {
  '==': '==',
  '=': '==',
  '!=': '!=',
  '<>': '!=',
  '<': '<',
  '<=': '<=',
  '>': '>',
  '>=': '>=',
}

class Parser {
  private pos = 0
  constructor(private readonly tokens: Token[]) {}

  private get peek(): Token {
    return this.tokens[this.pos]!
  }

  private next(): Token {
    return this.tokens[this.pos++]!
  }

  private keyword(set: Set<string>): boolean {
    const t = this.peek
    return t.kind === 'name' && set.has(t.value.toLowerCase())
  }

  private isOp(...ops: string[]): boolean {
    return this.peek.kind === 'op' && ops.includes(this.peek.value)
  }

  private fail(token: Token): never {
    if (token.kind === 'eof') throw new FormulaError('unexpectedEnd', token.start, token.end)
    throw new FormulaError('unexpectedToken', token.start, token.end, { found: token.value })
  }

  parseExpression(): FormulaNode {
    return this.or()
  }

  expectEnd(): void {
    if (this.peek.kind !== 'eof') this.fail(this.peek)
  }

  private or(): FormulaNode {
    let left = this.and()
    while (this.keyword(OR) || this.isOp('||')) {
      this.next()
      const right = this.and()
      left = { type: 'binary', op: 'or', left, right, start: left.start, end: right.end }
    }
    return left
  }

  private and(): FormulaNode {
    let left = this.not()
    while (this.keyword(AND) || this.isOp('&&')) {
      this.next()
      const right = this.not()
      left = { type: 'binary', op: 'and', left, right, start: left.start, end: right.end }
    }
    return left
  }

  private not(): FormulaNode {
    if (this.keyword(NOT) || this.isOp('!')) {
      const t = this.next()
      const arg = this.not()
      return { type: 'unary', op: 'not', arg, start: t.start, end: arg.end }
    }
    return this.compare()
  }

  private compare(): FormulaNode {
    let left = this.additive()
    while (this.peek.kind === 'op' && COMPARE[this.peek.value]) {
      const op = COMPARE[this.next().value]!
      const right = this.additive()
      left = { type: 'binary', op, left, right, start: left.start, end: right.end }
    }
    return left
  }

  private additive(): FormulaNode {
    let left = this.multiplicative()
    while (this.isOp('+', '-')) {
      const op = this.next().value as '+' | '-'
      const right = this.multiplicative()
      left = { type: 'binary', op, left, right, start: left.start, end: right.end }
    }
    return left
  }

  private multiplicative(): FormulaNode {
    let left = this.unary()
    while (this.isOp('*', '/', '%')) {
      const op = this.next().value as '*' | '/' | '%'
      const right = this.unary()
      left = { type: 'binary', op, left, right, start: left.start, end: right.end }
    }
    return left
  }

  private unary(): FormulaNode {
    if (this.isOp('-', '+')) {
      const t = this.next()
      const arg = this.unary()
      if (t.value === '+') return arg
      return { type: 'unary', op: '-', arg, start: t.start, end: arg.end }
    }
    return this.power()
  }

  private power(): FormulaNode {
    const base = this.primary()
    if (this.isOp('^')) {
      this.next()
      const exponent = this.unary() // rechts gebunden: 2^3^2 = 2^(3^2)
      return {
        type: 'binary',
        op: '^',
        left: base,
        right: exponent,
        start: base.start,
        end: exponent.end,
      }
    }
    return base
  }

  private list<T extends 'rparen' | 'rbracket'>(close: T): { items: FormulaNode[]; end: number } {
    const items: FormulaNode[] = []
    if (this.peek.kind !== close) {
      for (;;) {
        items.push(this.parseExpression())
        if (this.peek.kind === 'comma') {
          this.next()
          continue
        }
        break
      }
    }
    if (this.peek.kind !== close) {
      if (this.peek.kind === 'eof') {
        throw new FormulaError(
          close === 'rparen' ? 'missingParen' : 'missingBracket',
          this.peek.start,
          this.peek.end,
        )
      }
      this.fail(this.peek)
    }
    return { items, end: this.next().end }
  }

  private primary(): FormulaNode {
    const t = this.next()
    switch (t.kind) {
      case 'number':
        return { type: 'number', value: Number(t.value), start: t.start, end: t.end }
      case 'string':
        return { type: 'string', value: t.value, start: t.start, end: t.end }
      case 'lparen': {
        const inner = this.parseExpression()
        if (this.peek.kind !== 'rparen') {
          if (this.peek.kind === 'eof')
            throw new FormulaError('missingParen', this.peek.start, this.peek.end)
          this.fail(this.peek)
        }
        this.next()
        return inner
      }
      case 'lbracket': {
        const { items, end } = this.list('rbracket')
        return { type: 'list', items, start: t.start, end }
      }
      case 'name': {
        const lower = t.value.toLowerCase()
        if (TRUE.has(lower)) return { type: 'bool', value: true, start: t.start, end: t.end }
        if (FALSE.has(lower)) return { type: 'bool', value: false, start: t.start, end: t.end }
        if (KEYWORDS.has(lower)) this.fail(t)
        if (this.peek.kind === 'lparen') {
          this.next()
          const { items, end } = this.list('rparen')
          return { type: 'call', name: t.value, args: items, start: t.start, end }
        }
        return { type: 'name', name: t.value, start: t.start, end: t.end }
      }
      default:
        return this.fail(t)
    }
  }
}

/** Formel lesen. Wirft `FormulaError` mit Stelle, wenn etwas nicht stimmt. */
export function parseFormula(src: string): FormulaNode {
  const tokens = tokenize(src)
  if (tokens.length === 1) throw new FormulaError('empty', 0, 0)
  const parser = new Parser(tokens)
  const node = parser.parseExpression()
  parser.expectEnd()
  return node
}

export type AssignOp = '=' | '+=' | '-=' | '*=' | '/='

/** Eine Aktion: Wert ändern, z. B. `geld -= 500`. */
export interface Assignment {
  target: string
  targetStart: number
  targetEnd: number
  op: AssignOp
  value: FormulaNode
}

const ASSIGN_OPS: ReadonlySet<string> = new Set(['=', '+=', '-=', '*=', '/='])

/** Aktion lesen: `name = Formel`, `name += Formel`, … */
export function parseAssignment(src: string): Assignment {
  const tokens = tokenize(src)
  if (tokens.length === 1) throw new FormulaError('empty', 0, 0)
  const target = tokens[0]!
  const op = tokens[1]
  if (!op || op.kind !== 'op' || !ASSIGN_OPS.has(op.value)) {
    throw new FormulaError('notAnAction', 0, src.length)
  }
  if (target.kind !== 'name' || isKeyword(target.value)) {
    throw new FormulaError('notAssignable', target.start, target.end)
  }
  const parser = new Parser(tokens)
  // Ziel und Zeichen überspringen
  parser['pos'] = 2
  const value = parser.parseExpression()
  parser.expectEnd()
  return {
    target: target.value,
    targetStart: target.start,
    targetEnd: target.end,
    op: op.value as AssignOp,
    value,
  }
}

/** Alle Namen, die eine Formel liest (für die Abhängigkeits-Übersicht). */
export function namesIn(node: FormulaNode, out: Set<string> = new Set()): Set<string> {
  switch (node.type) {
    case 'name':
      out.add(node.name)
      break
    case 'unary':
      namesIn(node.arg, out)
      break
    case 'binary':
      namesIn(node.left, out)
      namesIn(node.right, out)
      break
    case 'list':
      node.items.forEach((n) => namesIn(n, out))
      break
    case 'call':
      node.args.forEach((n) => namesIn(n, out))
      break
  }
  return out
}
