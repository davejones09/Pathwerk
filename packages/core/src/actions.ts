import type { FormulaMapper } from './elements'
import { mapLocalizedTemplate } from './elements'
import { renderTemplate } from './formula'
import { resolveText, type Language, type LocalizedText } from './i18n'
import type { Id } from './ids'
import type { ProjectData } from './project-data'
import { applyAction, gameEnvironment, type GameValues } from './variables'

/**
 * Aktionen: Was passiert, wenn ein Button gedrückt wird (später auch in Regeln, Knoten, Ereignissen).
 * Grundregel 10: Jede Art hängt sich über `registerActionType` ein.
 */
export interface Action {
  type: string
  [key: string]: unknown
}

/** Was während des Ausführens passiert: neue Werte, Meldungen, evtl. ein Sprung */
export interface ActionRuntime {
  data: Pick<ProjectData, 'variables'> & Partial<ProjectData>
  values: GameValues
  /** Meldungen, die der Spieler nacheinander mit „OK“ bestätigt */
  messages: string[]
  language: Language
  fallbackLanguage: Language
  /** Ein Ereignis möchte auf diese Seite springen (z. B. „Monatsabrechnung“) */
  goto?: Id | null
  /** Verschachtelungstiefe (Ereignisse, die wieder Zeit vorspulen) */
  depth?: number
}

export interface ActionDefinition<A extends Action = Action> {
  type: string
  /** i18n-Schlüssel für den Namen im Editor */
  labelKey: string
  create(): A
  validate(action: unknown): boolean
  mapFormulas?(action: A, map: FormulaMapper, where: string): A
  run(action: A, runtime: ActionRuntime): ActionRuntime
}

const registry = new Map<string, ActionDefinition>()

export function registerActionType<A extends Action>(definition: ActionDefinition<A>): void {
  registry.set(definition.type, definition as unknown as ActionDefinition)
}

export function getActionType(type: string): ActionDefinition | undefined {
  return registry.get(type)
}

export function actionTypes(): string[] {
  return [...registry.keys()]
}

export function validateActions(actions: unknown): boolean {
  return (
    Array.isArray(actions) &&
    actions.every(
      (a) =>
        typeof a === 'object' &&
        a !== null &&
        typeof (a as Action).type === 'string' &&
        getActionType((a as Action).type)?.validate(a) === true,
    )
  )
}

export function mapActionFormulas(actions: Action[], map: FormulaMapper, where: string): Action[] {
  let changed = false
  const out = actions.map((a, i) => {
    const definition = getActionType(a.type)
    const next = definition?.mapFormulas ? definition.mapFormulas(a, map, `${where}[${i}]`) : a
    if (next !== a) changed = true
    return next
  })
  return changed ? out : actions
}

/** Aktionen der Reihe nach ausführen. Kaputte Aktionen werden übersprungen (Prüfen meldet sie). */
export function runActions(actions: readonly Action[], runtime: ActionRuntime): ActionRuntime {
  let rt = runtime
  for (const action of actions) {
    const definition = getActionType(action.type)
    if (!definition) continue
    try {
      rt = definition.run(action, rt)
    } catch {
      // weiter mit der nächsten Aktion – das Spiel soll nicht hängen bleiben
    }
  }
  return rt
}

// ---------------------------------------------------------------------------
// Eingebaute Aktionen
// ---------------------------------------------------------------------------

/** Wert ändern: `geld -= 500`, `ruf = ruf + 5`, `inventar += "Blitz"` */
export interface ChangeAction extends Action {
  type: 'change'
  formula: string
}

registerActionType<ChangeAction>({
  type: 'change',
  labelKey: 'actions.change',
  create: () => ({ type: 'change', formula: '' }),
  validate: (a) => typeof (a as ChangeAction).formula === 'string',
  mapFormulas: (a, map, where) => {
    const formula = map(a.formula, 'action', `${where}.formula`)
    return formula === a.formula ? a : { ...a, formula }
  },
  run: (a, rt) =>
    a.formula.trim() === '' ? rt : { ...rt, values: applyAction(rt.data, rt.values, a.formula) },
})

/** Meldung zeigen – mit Werten, z. B. „Miete bezahlt: {miete} €“ */
export interface MessageAction extends Action {
  type: 'message'
  text: LocalizedText
}

registerActionType<MessageAction>({
  type: 'message',
  labelKey: 'actions.message',
  create: () => ({ type: 'message', text: {} }),
  validate: (a) =>
    typeof (a as MessageAction).text === 'object' && (a as MessageAction).text !== null,
  mapFormulas: (a, map, where) => {
    const text = mapLocalizedTemplate(a.text, map, `${where}.text`)
    return text === a.text ? a : { ...a, text }
  },
  run: (a, rt) => {
    const raw = resolveText(a.text, rt.language, rt.fallbackLanguage)
    if (raw.trim() === '') return rt
    const text = renderTemplate(raw, gameEnvironment(rt.data, rt.values), rt.language)
    return { ...rt, messages: [...rt.messages, text] }
  },
})
