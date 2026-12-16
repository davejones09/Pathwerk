import { FormulaError } from './errors'
import type { FormulaNode } from './parser'
import { random } from '../random'

/** Werte in Formeln: Zahl, Text, Ja/Nein oder Liste. */
export type Value = number | string | boolean | Value[]
export type ValueType = 'number' | 'text' | 'bool' | 'list'

export function typeOf(value: Value): ValueType {
  if (Array.isArray(value)) return 'list'
  if (typeof value === 'number') return 'number'
  if (typeof value === 'boolean') return 'bool'
  return 'text'
}

/** Woher Formeln ihre Werte holen (Variablen, Kalender, …). */
export interface FormulaEnvironment {
  get(name: string): Value | undefined
  /** Alle bekannten Namen – für „Meintest du …?“ */
  names(): readonly string[]
}

export function mapEnvironment(values: Record<string, Value>): FormulaEnvironment {
  return {
    get: (name) => values[name],
    names: () => Object.keys(values),
  }
}

// ---------------------------------------------------------------------------
// Funktionen (Grundregel 10: über ein Register erweiterbar)
// ---------------------------------------------------------------------------

export interface FormulaFunction {
  /** Hauptname (deutsch) und weitere Namen (englisch …) */
  names: string[]
  minArgs: number
  maxArgs: number
  call(args: Value[], node: FormulaNode): Value
}

const functions = new Map<string, FormulaFunction>()

export function registerFunction(fn: FormulaFunction): void {
  for (const name of fn.names) functions.set(name.toLowerCase(), fn)
}

export function getFunction(name: string): FormulaFunction | undefined {
  return functions.get(name.toLowerCase())
}

/** Alle Funktionsnamen (für Vorschläge im Editor) */
export function functionNames(): string[] {
  return [...functions.keys()]
}

function num(value: Value, node: FormulaNode): number {
  if (typeof value === 'number') return value
  throw new FormulaError('wrongType', node.start, node.end, {
    expected: 'number',
    found: typeOf(value),
  })
}

/** Liste aus den Angaben: `max(1, 2, 3)` oder `max([1, 2, 3])` */
function numbers(args: Value[], node: FormulaNode): number[] {
  const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args
  return flat.map((v) => num(v, node))
}

/** `zufall(1, 6)` = ganze Zufallszahl von 1 bis 6 (beide eingeschlossen); `zufall()` = 0 … <1 */
registerFunction({
  names: ['zufall', 'random'],
  minArgs: 0,
  maxArgs: 2,
  call: (args, node) => {
    if (args.length === 0) return random()
    const a = Math.ceil(num(args[0]!, node))
    const b = args.length > 1 ? Math.floor(num(args[1]!, node)) : 1
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    return lo + Math.floor(random() * (hi - lo + 1))
  },
})

registerFunction({
  names: ['min'],
  minArgs: 1,
  maxArgs: 99,
  call: (args, node) => Math.min(...numbers(args, node)),
})
registerFunction({
  names: ['max'],
  minArgs: 1,
  maxArgs: 99,
  call: (args, node) => Math.max(...numbers(args, node)),
})
registerFunction({
  names: ['summe', 'sum'],
  minArgs: 1,
  maxArgs: 99,
  call: (args, node) => numbers(args, node).reduce((a, b) => a + b, 0),
})
registerFunction({
  names: ['abs', 'betrag'],
  minArgs: 1,
  maxArgs: 1,
  call: ([x], node) => Math.abs(num(x!, node)),
})
registerFunction({
  names: ['runden', 'round'],
  minArgs: 1,
  maxArgs: 2,
  call: ([x, digits], node) => {
    const f = 10 ** (digits === undefined ? 0 : num(digits, node))
    return Math.round(num(x!, node) * f) / f
  },
})
registerFunction({
  names: ['abrunden', 'floor'],
  minArgs: 1,
  maxArgs: 1,
  call: ([x], node) => Math.floor(num(x!, node)),
})
registerFunction({
  names: ['aufrunden', 'ceil'],
  minArgs: 1,
  maxArgs: 1,
  call: ([x], node) => Math.ceil(num(x!, node)),
})
registerFunction({
  names: ['begrenzen', 'clamp'],
  minArgs: 3,
  maxArgs: 3,
  call: ([x, lo, hi], node) => Math.min(num(hi!, node), Math.max(num(lo!, node), num(x!, node))),
})
registerFunction({
  names: ['länge', 'laenge', 'len', 'length'],
  minArgs: 1,
  maxArgs: 1,
  call: ([x]) => (Array.isArray(x) ? x.length : String(x).length),
})
registerFunction({
  names: ['enthält', 'enthaelt', 'contains'],
  minArgs: 2,
  maxArgs: 2,
  call: ([container, item]) =>
    Array.isArray(container)
      ? container.some((v) => equals(v, item!))
      : String(container).toLowerCase().includes(String(item).toLowerCase()),
})
registerFunction({
  names: ['text', 'str'],
  minArgs: 1,
  maxArgs: 1,
  call: ([x]) => toText(x!),
})
registerFunction({
  names: ['zahl', 'number'],
  minArgs: 1,
  maxArgs: 1,
  call: ([x], node) => {
    if (typeof x === 'number') return x
    const n = Number(String(x).replace(',', '.'))
    if (Number.isNaN(n))
      throw new FormulaError('wrongType', node.start, node.end, {
        expected: 'number',
        found: typeOf(x!),
      })
    return n
  },
})

// ---------------------------------------------------------------------------
// Rechnen
// ---------------------------------------------------------------------------

export function equals(a: Value, b: Value): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => equals(v, b[i]!))
  }
  if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase()
  return a === b
}

/** Ja/Nein-Wert einer Bedingung: 0, leerer Text und leere Liste zählen als Nein. */
export function truthy(value: Value): boolean {
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') return value !== ''
  return value
}

export function toText(value: Value): string {
  if (Array.isArray(value)) return value.map(toText).join(', ')
  return String(value)
}

/** Ähnlichster bekannter Name (für „Meintest du …?“) */
export function suggestName(name: string, candidates: readonly string[]): string | undefined {
  const lower = name.toLowerCase()
  let best: string | undefined
  let bestDistance = Math.max(1, Math.floor(name.length / 3)) + 1
  for (const c of candidates) {
    const d = distance(lower, c.toLowerCase())
    if (d < bestDistance) {
      best = c
      bestDistance = d
    }
  }
  return best
}

/** Tippfehler-Abstand; zwei vertauschte Buchstaben zählen als ein Fehler („gled“ → „geld“). */
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2]![j - 2]! + 1)
      }
      d[i]![j] = v
    }
  }
  return d[a.length]![b.length]!
}

function compareValues(a: Value, b: Value, node: FormulaNode): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b)
  throw new FormulaError('wrongType', node.start, node.end, {
    expected: typeOf(a) === 'text' ? 'text' : 'number',
    found: typeOf(b),
  })
}

export function evaluate(node: FormulaNode, env: FormulaEnvironment): Value {
  switch (node.type) {
    case 'number':
    case 'string':
    case 'bool':
      return node.value
    case 'list':
      return node.items.map((n) => evaluate(n, env))
    case 'name': {
      const value = env.get(node.name)
      if (value === undefined) {
        const suggestion = suggestName(node.name, [...env.names()])
        throw new FormulaError('unknownName', node.start, node.end, {
          name: node.name,
          ...(suggestion ? { suggestion } : {}),
        })
      }
      return value
    }
    case 'unary': {
      const v = evaluate(node.arg, env)
      return node.op === 'not' ? !truthy(v) : -num(v, node.arg)
    }
    case 'call': {
      const lower = node.name.toLowerCase()
      // „wenn“ rechnet nur den Zweig aus, der gebraucht wird
      if (lower === 'wenn' || lower === 'if') {
        if (node.args.length < 2 || node.args.length > 3) {
          throw new FormulaError('argCount', node.start, node.end, {
            name: node.name,
            expected: '2–3',
            found: node.args.length,
          })
        }
        const cond = truthy(evaluate(node.args[0]!, env))
        if (cond) return evaluate(node.args[1]!, env)
        return node.args[2] ? evaluate(node.args[2], env) : false
      }
      const fn = getFunction(node.name)
      if (!fn) {
        const suggestion = suggestName(node.name, [...functionNames(), 'wenn'])
        throw new FormulaError('unknownFunction', node.start, node.end, {
          name: node.name,
          ...(suggestion ? { suggestion } : {}),
        })
      }
      if (node.args.length < fn.minArgs || node.args.length > fn.maxArgs) {
        throw new FormulaError('argCount', node.start, node.end, {
          name: node.name,
          expected:
            fn.minArgs === fn.maxArgs
              ? fn.minArgs
              : fn.maxArgs >= 99
                ? `${fn.minArgs}+`
                : `${fn.minArgs}–${fn.maxArgs}`,
          found: node.args.length,
        })
      }
      return fn.call(
        node.args.map((a) => evaluate(a, env)),
        node,
      )
    }
    case 'binary': {
      if (node.op === 'and') {
        return truthy(evaluate(node.left, env)) && truthy(evaluate(node.right, env))
      }
      if (node.op === 'or') {
        return truthy(evaluate(node.left, env)) || truthy(evaluate(node.right, env))
      }
      const a = evaluate(node.left, env)
      const b = evaluate(node.right, env)
      switch (node.op) {
        case '==':
          return equals(a, b)
        case '!=':
          return !equals(a, b)
        case '<':
          return compareValues(a, b, node.right) < 0
        case '<=':
          return compareValues(a, b, node.right) <= 0
        case '>':
          return compareValues(a, b, node.right) > 0
        case '>=':
          return compareValues(a, b, node.right) >= 0
        case '+':
          if (Array.isArray(a)) return [...a, ...(Array.isArray(b) ? b : [b])]
          // Text + irgendwas = zusammengesetzter Text
          if (typeof a === 'string' || typeof b === 'string') return toText(a) + toText(b)
          return num(a, node.left) + num(b, node.right)
        case '-':
          if (Array.isArray(a)) return a.filter((v) => !equals(v, b))
          return num(a, node.left) - num(b, node.right)
        case '*':
          return num(a, node.left) * num(b, node.right)
        case '/': {
          const d = num(b, node.right)
          if (d === 0) throw new FormulaError('divisionByZero', node.right.start, node.right.end)
          return num(a, node.left) / d
        }
        case '%': {
          const d = num(b, node.right)
          if (d === 0) throw new FormulaError('divisionByZero', node.right.start, node.right.end)
          // Immer positiver Rest, auch bei negativen Zahlen
          const n = num(a, node.left)
          return ((n % d) + d) % d
        }
        case '^':
          return num(a, node.left) ** num(b, node.right)
      }
    }
  }
}
