import type { Id } from './ids'
import type { ProjectData } from './project-data'
import { repeaterOf, type RepeaterProps } from './repeater'
import type { UsageLocation } from './usage'

/**
 * Prüfen für Personen, Orte & Objekte:
 * - `contextMissing`: „Gilt für“ zeigt auf ein gelöschtes Objekt
 * - `repeaterNoType`: Wiederholer ohne (gültige) Art
 * - `repeaterEmpty`: im Rahmen des Wiederholers liegt nichts
 * - `imageMissing`: Hauptbild oder Ordner-Bild eines Objekts gibt es nicht mehr
 */
export interface ObjectIssue {
  kind: 'contextMissing' | 'repeaterNoType' | 'repeaterEmpty' | 'imageMissing'
  location: UsageLocation
}

export function checkObjects(data: ProjectData): ObjectIssue[] {
  const objects = new Set<string>(data.objects.map((o) => o.id))
  const types = new Set<string>(data.objectTypes.map((t) => t.id))
  const assets = new Set<string>(data.media.assets.map((a) => a.id))
  const issues: ObjectIssue[] = []
  const missing = (id: Id | null | undefined): boolean => !!id && !objects.has(id)

  for (const page of data.pages) {
    if (missing(page.context))
      issues.push({
        kind: 'contextMissing',
        location: { kind: 'page', id: page.id, where: 'context' },
      })
    for (const el of page.elements) {
      const loc = (where: string): UsageLocation => ({ pageId: page.id, elementId: el.id, where })
      if (missing(el.context)) issues.push({ kind: 'contextMissing', location: loc('context') })
      if (el.type !== 'repeater') continue
      const p = el.props as unknown as RepeaterProps
      if (!p.typeId || !types.has(p.typeId))
        issues.push({ kind: 'repeaterNoType', location: loc('typeId') })
      if (!page.elements.some((m) => repeaterOf(page, m)?.id === el.id))
        issues.push({ kind: 'repeaterEmpty', location: loc('frame') })
    }
  }
  for (const node of data.nodes) {
    const loc: UsageLocation = { kind: 'node', id: node.id, where: 'context' }
    if (missing(node.context)) issues.push({ kind: 'contextMissing', location: loc })
    const entries = node.props['entries'] as { context?: Id | null }[] | undefined
    if (Array.isArray(entries) && entries.some((e) => missing(e.context)))
      issues.push({ kind: 'contextMissing', location: loc })
  }
  for (const o of data.objects) {
    const ids = [...(o.image ? [o.image] : []), ...o.folders.flatMap((f) => f.assetIds)]
    if (ids.some((id) => !assets.has(id)))
      issues.push({ kind: 'imageMissing', location: { kind: 'object', id: o.id, where: 'image' } })
  }
  return issues
}
