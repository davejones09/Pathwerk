import { checkFormula, formulaUsage, type FormulaKind } from './formula'
import type { Language } from './i18n'
import { isId } from './ids'
import type { ProjectData } from './project-data'
import {
  knownNames,
  listProjectFormulas,
  type FormulaLocation,
  type GenericLocation,
} from './variables'

/**
 * Übersicht & Prüfung (Etappe 4f): Wo wird ein Wert gelesen oder geändert – und welche Formeln
 * sind kaputt oder benutzen unbekannte Namen?
 */

export type UsageLocation = FormulaLocation | GenericLocation

export function isPageLocation(location: UsageLocation): location is FormulaLocation {
  return 'pageId' in location
}

export interface ValueUse {
  location: UsageLocation
  /** read = wird gelesen (Bedingung, Anzeige), write = wird geändert (Aktion) */
  access: 'read' | 'write'
  src: string
  kind: FormulaKind
}

/** Formel in einer Layout-Vorlage? (Die Kopien auf den Seiten werden schon gezählt.) */
const inTemplate = (location: UsageLocation): boolean =>
  'pageId' in location && isId(location.pageId, 'template')

/** Alle Stellen, an denen ein Name (Variable oder fertiger Wert) vorkommt. Groß-/Kleinschreibung egal. */
export function valueUsage(data: ProjectData, name: string): ValueUse[] {
  const wanted = name.trim().toLowerCase()
  const out: ValueUse[] = []
  for (const { src, kind, location } of listProjectFormulas(data)) {
    if (inTemplate(location)) continue
    const { reads, writes } = formulaUsage(src, kind)
    const has = (list: string[]) => list.some((n) => n.toLowerCase() === wanted)
    if (has(writes)) out.push({ location, access: 'write', src, kind })
    else if (has(reads)) out.push({ location, access: 'read', src, kind })
  }
  return out
}

/** Für die Variablenliste: wie oft wird jeder Name gelesen bzw. geändert? (Schlüssel klein geschrieben) */
export function usageCounts(data: ProjectData): Map<string, { reads: number; writes: number }> {
  const counts = new Map<string, { reads: number; writes: number }>()
  const bump = (name: string, key: 'reads' | 'writes') => {
    const k = name.toLowerCase()
    const c = counts.get(k) ?? { reads: 0, writes: 0 }
    c[key]++
    counts.set(k, c)
  }
  for (const { src, kind, location } of listProjectFormulas(data)) {
    if (inTemplate(location)) continue
    const { reads, writes } = formulaUsage(src, kind)
    for (const n of new Set(writes)) bump(n, 'writes')
    for (const n of new Set(reads)) if (!writes.includes(n)) bump(n, 'reads')
  }
  return counts
}

export interface FormulaIssue {
  location: UsageLocation
  src: string
  /** Erklärung in der gewünschten Sprache, z. B. „Unbekannter Name „gled“. Meintest du „geld“?“ */
  message: string
}

/** Alle kaputten Formeln im Projekt (Schreibfehler, unbekannte Namen, falsche Art). */
export function checkProjectFormulas(data: ProjectData, language: Language): FormulaIssue[] {
  const known = knownNames(data)
  const issues: FormulaIssue[] = []
  // Unveränderte Vorlagen-Kopien nicht doppelt melden – der Fehler steht schon bei der Vorlage
  const linked = new Set<string>()
  for (const page of data.pages)
    for (const el of page.elements)
      if (el.fromTemplate && !el.fromTemplate.detached) linked.add(`${page.id}/${el.id}`)
  for (const { src, kind, location } of listProjectFormulas(data)) {
    if ('pageId' in location && linked.has(`${location.pageId}/${location.elementId}`)) continue
    const problem = checkFormula(src, kind, known, language)
    if (problem) issues.push({ location, src, message: problem.message })
  }
  return issues
}
