import { mapActionFormulas, runActions, validateActions, type Action } from './actions'
import type { Command } from './commands'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { evaluateCondition, type Value } from './formula'
import type { Language } from './i18n'
import { createId, isId, type Id } from './ids'
import type { ProjectData } from './project-data'
import { gameEnvironment, registerFormulaWalker, type GameValues } from './variables'

/**
 * Globale Regeln (Etappe 4e): „Wenn <Auslöser> und <Bedingung>, dann <Aktionen>“ – einmalig oder jedes Mal.
 * Beispiel: Wenn sich `tag` ändert und `tag % 7 = 0`: `geld -= 300`, Meldung zeigen.
 * Jede Regel = `regeln/<id>.json`. Grundregel 10: Auslöser hängen sich über `registerRuleTrigger` ein.
 */

export const RULES_FOLDER = 'regeln'

export interface RuleTrigger {
  kind: string
  [key: string]: unknown
}

export interface Rule extends VersionedFile {
  id: Id
  name: string
  enabled: boolean
  trigger: RuleTrigger
  /** Formel; leer = immer */
  condition: string
  actions: Action[]
  /** true = nur einmal pro Spiel */
  once: boolean
  /** Danach auf diese Seite wechseln (optional) */
  goto: Id | null
  /** Nur in der Datei: Position in der Liste (Regeln laufen der Reihe nach) */
  order?: number
}

/** Was gerade im Spiel passiert ist */
export type RuleEvent =
  | { kind: 'start' }
  | { kind: 'enterPage'; pageId: Id }
  /** Namen (klein geschrieben), deren Wert sich geändert hat */
  | { kind: 'valueChange'; changed: readonly string[] }

export interface RuleTriggerDefinition<T extends RuleTrigger = RuleTrigger> {
  kind: string
  labelKey: string
  create(): T
  validate(trigger: unknown): boolean
  matches(trigger: T, event: RuleEvent): boolean
}

const triggers = new Map<string, RuleTriggerDefinition>()

export function registerRuleTrigger<T extends RuleTrigger>(definition: RuleTriggerDefinition<T>) {
  triggers.set(definition.kind, definition as unknown as RuleTriggerDefinition)
}

export function getRuleTrigger(kind: string): RuleTriggerDefinition | undefined {
  return triggers.get(kind)
}

export function ruleTriggerKinds(): string[] {
  return [...triggers.keys()]
}

registerRuleTrigger({
  kind: 'start',
  labelKey: 'rules.triggers.start',
  create: () => ({ kind: 'start' }),
  validate: () => true,
  matches: (_t, e) => e.kind === 'start',
})

export interface EnterPageTrigger extends RuleTrigger {
  kind: 'enterPage'
  /** null = jede Seite */
  pageId: Id | null
}

registerRuleTrigger<EnterPageTrigger>({
  kind: 'enterPage',
  labelKey: 'rules.triggers.enterPage',
  create: () => ({ kind: 'enterPage', pageId: null }),
  validate: (t) => {
    const id = (t as EnterPageTrigger).pageId
    return id === null || isId(id, 'page')
  },
  matches: (t, e) => e.kind === 'enterPage' && (t.pageId === null || t.pageId === e.pageId),
})

export interface ValueChangeTrigger extends RuleTrigger {
  kind: 'valueChange'
  /** Name einer Variable oder eines fertigen Werts (z. B. `tag`) */
  name: string
}

registerRuleTrigger<ValueChangeTrigger>({
  kind: 'valueChange',
  labelKey: 'rules.triggers.valueChange',
  create: () => ({ kind: 'valueChange', name: '' }),
  validate: (t) => typeof (t as ValueChangeTrigger).name === 'string',
  matches: (t, e) =>
    e.kind === 'valueChange' &&
    t.name.trim() !== '' &&
    e.changed.includes(t.name.trim().toLowerCase()),
})

export function createRule(name: string): Rule {
  return {
    formatVersion: FORMAT_VERSIONS.rule,
    id: createId('rule'),
    name,
    enabled: true,
    trigger: { kind: 'valueChange', name: '' },
    condition: '',
    actions: [],
    once: false,
    goto: null,
  }
}

export function validateRule(data: unknown): string[] {
  const r = data as Partial<Rule> | null
  if (!r || typeof r !== 'object') return ['not-an-object']
  const errors: string[] = []
  if (r.formatVersion !== FORMAT_VERSIONS.rule) errors.push('formatVersion')
  if (!isId(r.id, 'rule')) errors.push('id')
  if (typeof r.name !== 'string') errors.push('name')
  if (typeof r.enabled !== 'boolean') errors.push('enabled')
  if (typeof r.once !== 'boolean') errors.push('once')
  if (typeof r.condition !== 'string') errors.push('condition')
  const kind = r.trigger && typeof r.trigger === 'object' ? r.trigger.kind : undefined
  const definition = typeof kind === 'string' ? getRuleTrigger(kind) : undefined
  if (!definition || !definition.validate(r.trigger)) errors.push('trigger')
  if (!validateActions(r.actions)) errors.push('actions')
  if (r.goto !== null && !isId(r.goto, 'page')) errors.push('goto')
  return errors
}

// ---------------------------------------------------------------------------
// Im Spiel
// ---------------------------------------------------------------------------

/** Höchstens so tief lösen Regeln weitere Regeln aus (Schutz vor Endlos-Ketten) */
export const MAX_RULE_DEPTH = 5

export interface RuleState {
  values: GameValues
  messages: string[]
  /** Einmal-Regeln, die schon ausgelöst haben */
  firedRules: Id[]
  /** Eine Regel möchte auf diese Seite wechseln */
  goto: Id | null
}

type RuleData = Pick<ProjectData, 'variables'> & Partial<ProjectData>

/** Welche beobachteten Werte haben sich zwischen vorher und nachher geändert? */
export function changedNames(data: RuleData, before: GameValues, after: GameValues): string[] {
  const rules = data.rules ?? []
  const watched = new Set<string>()
  for (const r of rules)
    if (r.enabled && r.trigger.kind === 'valueChange')
      watched.add(
        String(r.trigger['name'] ?? '')
          .trim()
          .toLowerCase(),
      )
  watched.delete('')
  if (watched.size === 0 || before === after) return []
  const envBefore = gameEnvironment(data, before)
  const envAfter = gameEnvironment(data, after)
  const same = (a: Value | undefined, b: Value | undefined) =>
    JSON.stringify(a) === JSON.stringify(b)
  return [...watched].filter((n) => !same(envBefore.get(n), envAfter.get(n)))
}

/** Alle passenden Regeln der Reihe nach ausführen (und Regeln, die dadurch ausgelöst werden). */
export function runRules(
  data: RuleData,
  state: Omit<RuleState, 'goto'> & { goto?: Id | null },
  event: RuleEvent,
  lang: { language: Language; fallbackLanguage: Language },
  depth = 0,
): RuleState {
  let current: RuleState = { goto: null, ...state }
  if (depth >= MAX_RULE_DEPTH) return current
  for (const rule of data.rules ?? []) {
    if (!rule.enabled) continue
    if (rule.once && current.firedRules.includes(rule.id)) continue
    const definition = getRuleTrigger(rule.trigger.kind)
    if (!definition?.matches(rule.trigger, event)) continue
    if (!evaluateCondition(rule.condition, gameEnvironment(data, current.values))) continue
    const before = current.values
    const rt = runActions(rule.actions, {
      data,
      values: current.values,
      messages: current.messages,
      ...lang,
      goto: null,
    })
    current = {
      values: rt.values,
      messages: rt.messages,
      firedRules: rule.once ? [...current.firedRules, rule.id] : current.firedRules,
      goto: rule.goto ?? rt.goto ?? current.goto,
    }
    // Hat die Regel Werte geändert, dürfen andere Regeln darauf reagieren
    const changed = changedNames(data, before, current.values)
    if (changed.length > 0) {
      const inner = runRules(data, current, { kind: 'valueChange', changed }, lang, depth + 1)
      current = { ...inner, goto: inner.goto ?? current.goto }
    }
  }
  return current
}

// Formeln in Regeln (Umbenennen, Prüfen, Übersicht) – der beobachtete Name zählt mit
registerFormulaWalker((data, map) => {
  if (!data.rules) return data
  let changed = false
  const rules = data.rules.map((rule) => {
    const where = (w: string) => (src: string, kind: 'expression' | 'action' | 'template') =>
      map(src, kind, { kind: 'rule', id: rule.id, where: w })
    let next = rule
    const condition = where('condition')(rule.condition, 'expression')
    if (condition !== rule.condition) next = { ...next, condition }
    const actions = mapActionFormulas(
      rule.actions,
      (src, kind, w) => map(src, kind, { kind: 'rule', id: rule.id, where: w }),
      'actions',
    )
    if (actions !== rule.actions) next = { ...next, actions }
    if (rule.trigger.kind === 'valueChange') {
      const name = String(rule.trigger['name'] ?? '')
      const mapped = where('trigger')(name, 'expression')
      if (mapped !== name) next = { ...next, trigger: { ...rule.trigger, name: mapped } }
    }
    if (next !== rule) changed = true
    return next
  })
  return changed ? { ...data, rules } : data
})

// ---------------------------------------------------------------------------
// Befehle
// ---------------------------------------------------------------------------

function setRules(labelKey: string, before: Rule[], after: Rule[]): Command<ProjectData> {
  return {
    labelKey,
    apply: (state) => ({ ...state, rules: after }),
    revert: (state) => ({ ...state, rules: before }),
  }
}

export function addRule(data: ProjectData, rule: Rule): Command<ProjectData> {
  return setRules('commands.addRule', data.rules, [...data.rules, rule])
}

export type RuleChange = Partial<Omit<Rule, 'id' | 'formatVersion'>>

export function updateRule(
  data: ProjectData,
  id: Id,
  change: RuleChange,
): Command<ProjectData> | null {
  const before = data.rules.find((r) => r.id === id)
  if (!before) return null
  const after = { ...before, ...change }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  return setRules(
    'commands.updateRule',
    data.rules,
    data.rules.map((r) => (r.id === id ? after : r)),
  )
}

export function removeRule(data: ProjectData, id: Id): Command<ProjectData> | null {
  if (!data.rules.some((r) => r.id === id)) return null
  return setRules(
    'commands.deleteRule',
    data.rules,
    data.rules.filter((r) => r.id !== id),
  )
}

export function moveRule(data: ProjectData, id: Id, dir: -1 | 1): Command<ProjectData> | null {
  const i = data.rules.findIndex((r) => r.id === id)
  const j = i + dir
  if (i === -1 || j < 0 || j >= data.rules.length) return null
  const rules = [...data.rules]
  ;[rules[i], rules[j]] = [rules[j]!, rules[i]!]
  return setRules('commands.moveRule', data.rules, rules)
}
