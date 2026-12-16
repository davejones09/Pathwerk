import { registerActionType, type Action } from './actions'
import { evaluateValue } from './formula'
import { isId, type Id } from './ids'
import { findObject, inventoryCount, setInventoryCount } from './objects'
import { CONTEXT_KEY, gameEnvironment } from './variables'

/**
 * Etappe 6c: Inventar ohne Formel – Aktion „Ins Inventar / Aus dem Inventar / Anzahl setzen“.
 * Mit Formeln geht es auch: `akku.anzahl += 2`, im Objekt kurz `anzahl += 1`.
 */
export type InventoryMode = 'add' | 'remove' | 'set'

export interface InventoryAction extends Action {
  type: 'inventory'
  /** Objekt – `null` = das aktuelle Objekt („Gilt für“, z. B. im Wiederholer) */
  objectId: Id | null
  mode: InventoryMode
  /** Menge als Formel, leer = 1 */
  amount: string
}

const MODES: readonly InventoryMode[] = ['add', 'remove', 'set']

registerActionType<InventoryAction>({
  type: 'inventory',
  labelKey: 'actions.inventory',
  create: () => ({ type: 'inventory', objectId: null, mode: 'add', amount: '' }),
  validate: (a) => {
    const x = a as InventoryAction
    return (
      (x.objectId === null || isId(x.objectId, 'object')) &&
      MODES.includes(x.mode) &&
      typeof x.amount === 'string'
    )
  },
  mapFormulas: (a, map, where) => {
    const amount = map(a.amount, 'expression', `${where}.amount`)
    return amount === a.amount ? a : { ...a, amount }
  },
  run: (a, rt) => {
    const current = rt.values[CONTEXT_KEY]
    const id = a.objectId ?? (typeof current === 'string' ? (current as Id) : null)
    const object = findObject(rt.data, id)
    if (!object) return rt
    let amount = 1
    if (a.amount.trim()) {
      const v = evaluateValue(a.amount, gameEnvironment(rt.data, rt.values))
      if (typeof v !== 'number' || !Number.isFinite(v)) return rt
      amount = v
    }
    const now = inventoryCount(rt.values, object.id)
    const next = a.mode === 'add' ? now + amount : a.mode === 'remove' ? now - amount : amount
    return { ...rt, values: setInventoryCount(rt.values, object.id, next) }
  },
})
