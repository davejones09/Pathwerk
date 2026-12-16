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
  kind:
    | 'contextMissing'
    | 'repeaterNoType'
    | 'repeaterEmpty'
    | 'imageMissing'
    // Etappe 6g
    | 'characterMissing'
    | 'characterMediaMissing'
    | 'inventoryObjectMissing'
    | 'achievementMissing'
    | 'chartNoType'
    | 'chartNoHistory'
    | 'levelImageEmpty'
    | 'barNoValue'
  location: UsageLocation
}

interface PlacedAction {
  action: { type?: string; [key: string]: unknown }
  location: UsageLocation
}

/** Alle Aktionen im Projekt mit ihrem Ort (Buttons, Logik-Kästen, Regeln, Ereignisse) */
function allActions(data: ProjectData): PlacedAction[] {
  const out: PlacedAction[] = []
  const push = (list: unknown, location: UsageLocation): void => {
    if (Array.isArray(list))
      for (const action of list)
        if (action && typeof action === 'object') out.push({ action, location })
  }
  for (const page of data.pages)
    for (const el of page.elements)
      push(el.props['actions'], { pageId: page.id, elementId: el.id, where: 'actions' })
  for (const node of data.nodes) {
    const loc: UsageLocation = { kind: 'node', id: node.id, where: 'actions' }
    push(node.props['actions'], loc)
    for (const key of ['entries', 'cases'])
      for (const row of (node.props[key] as { actions?: unknown }[] | undefined) ?? [])
        push(row.actions, loc)
  }
  for (const rule of data.rules) push(rule.actions, { kind: 'rule', id: rule.id, where: 'actions' })
  for (const ev of data.calendar.events)
    push(ev.actions, { kind: 'event', id: ev.id, where: 'actions' })
  return out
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
  // Etappe 6g: Figuren, Dialoge, Inventar, Erfolge, Anzeigen
  const characters = new Set<string>((data.characters ?? []).map((c) => c.id))
  const achievements = new Set<string>((data.achievements?.achievements ?? []).map((a) => a.id))
  const noChar = (id: unknown): boolean => typeof id === 'string' && !characters.has(id)
  for (const page of data.pages)
    for (const el of page.elements) {
      const loc: UsageLocation = { pageId: page.id, elementId: el.id, where: el.type }
      const p = el.props as Record<string, unknown>
      if (el.type === 'dialogBox' && noChar(p['characterId']))
        issues.push({ kind: 'characterMissing', location: loc })
      if (
        el.type === 'chart' &&
        p['source'] === 'objects' &&
        !(p['typeId'] && types.has(p['typeId'] as string))
      )
        issues.push({ kind: 'chartNoType', location: loc })
      if (el.type === 'chart' && p['source'] === 'history' && !String(p['history'] ?? '').trim())
        issues.push({ kind: 'chartNoHistory', location: loc })
      if (
        el.type === 'levelImage' &&
        !((p['levels'] as { assetIds: string[] }[] | undefined) ?? []).some(
          (l) => l.assetIds.length > 0,
        )
      )
        issues.push({ kind: 'levelImageEmpty', location: loc })
      if (el.type === 'bar' && !String(p['value'] ?? '').trim())
        issues.push({ kind: 'barNoValue', location: loc })
    }
  for (const node of data.nodes) {
    if (node.type !== 'dialog') continue
    const lines = (node.props['lines'] as { characterId: unknown }[] | undefined) ?? []
    if (lines.some((l) => noChar(l.characterId)))
      issues.push({
        kind: 'characterMissing',
        location: { kind: 'node', id: node.id, where: 'lines' },
      })
  }
  for (const c of data.characters ?? []) {
    const ids = [...c.portraits.map((p) => p.assetId), c.voiceAssetId].filter((x): x is Id => !!x)
    if (ids.some((id) => !assets.has(id)))
      issues.push({
        kind: 'characterMediaMissing',
        location: { kind: 'character', id: c.id, where: 'portraits' },
      })
  }
  for (const { action, location } of allActions(data)) {
    if (action.type === 'inventory' && missing(action['objectId'] as Id | null))
      issues.push({ kind: 'inventoryObjectMissing', location })
    if (
      action.type === 'achievement' &&
      (!action['achievementId'] || !achievements.has(action['achievementId'] as string))
    )
      issues.push({ kind: 'achievementMissing', location })
  }
  for (const o of data.objects) {
    const ids = [...(o.image ? [o.image] : []), ...o.folders.flatMap((f) => f.assetIds)]
    if (ids.some((id) => !assets.has(id)))
      issues.push({ kind: 'imageMissing', location: { kind: 'object', id: o.id, where: 'image' } })
  }
  return issues
}
