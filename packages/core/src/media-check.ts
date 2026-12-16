import type { Action } from './actions'
import { getElementType } from './elements'
import type { Id } from './ids'
import type { ProjectData } from './project-data'
import type { UsageLocation } from './usage'

/**
 * Etappe 5g: Prüfen findet fehlende Medien.
 *
 * - `missing`: Ein Bild, Sound, Musiktitel oder Video wird benutzt, steht aber nicht mehr in der
 *   Medienverwaltung (z. B. gelöscht).
 * - `empty`: Eine Aktion „Sound abspielen“, „Video abspielen“ oder „Musik abspielen“ bzw. ein
 *   Kasten „Video abspielen“ hat noch keine Datei.
 */
export interface MediaIssue {
  kind: 'missing' | 'empty'
  /** sound | music | video | image | media */
  media: string
  location: UsageLocation
}

type Push = (issue: MediaIssue) => void

function checkActions(
  actions: unknown,
  location: (where: string) => UsageLocation,
  known: Set<Id>,
  push: Push,
): void {
  if (!Array.isArray(actions)) return
  actions.forEach((raw, i) => {
    const a = raw as Action & { assetId?: Id | null; tracks?: Id[]; op?: string }
    const where = `actions[${i}]`
    if (a.type === 'sound' || a.type === 'video') {
      if (!a.assetId) push({ kind: 'empty', media: a.type, location: location(where) })
      else if (!known.has(a.assetId))
        push({ kind: 'missing', media: a.type, location: location(where) })
    } else if (a.type === 'music' && a.op === 'play') {
      const tracks = Array.isArray(a.tracks) ? a.tracks : []
      if (tracks.length === 0) push({ kind: 'empty', media: 'music', location: location(where) })
      else if (tracks.some((t) => !known.has(t)))
        push({ kind: 'missing', media: 'music', location: location(where) })
    }
  })
}

export function checkMedia(data: ProjectData): MediaIssue[] {
  const known = new Set(data.media.assets.map((a) => a.id))
  const issues: MediaIssue[] = []
  const push: Push = (i) => issues.push(i)

  if (data.project.clickSound && !known.has(data.project.clickSound))
    push({
      kind: 'missing',
      media: 'sound',
      location: { kind: 'project', id: data.project.id, where: 'clickSound' },
    })

  for (const page of data.pages) {
    const pageLoc = (where: string): UsageLocation => ({ kind: 'page', id: page.id, where })
    if (page.background.assetId && !known.has(page.background.assetId))
      push({ kind: 'missing', media: 'image', location: pageLoc('background') })
    if (page.music?.mode === 'play') {
      if (page.music.tracks.length === 0)
        push({ kind: 'empty', media: 'music', location: pageLoc('music') })
      else if (page.music.tracks.some((t) => !known.has(t)))
        push({ kind: 'missing', media: 'music', location: pageLoc('music') })
    }
    for (const el of page.elements) {
      const elLoc = (where: string): UsageLocation => ({ pageId: page.id, elementId: el.id, where })
      const props = el.props as { actions?: unknown; clickSound?: unknown }
      // Der eigene Klicksound eines Buttons wird unten extra gemeldet
      const ids = (getElementType(el.type)?.assetIds(el.props) ?? []).filter(
        (id) => id !== props.clickSound,
      )
      if (ids.some((id) => !known.has(id)))
        push({
          kind: 'missing',
          media: el.type === 'image' ? 'image' : el.type === 'video' ? 'video' : 'media',
          location: elLoc('asset'),
        })
      if (el.type === 'button') {
        const own = props.clickSound
        if (typeof own === 'string' && own !== 'default' && own !== 'none' && !known.has(own as Id))
          push({ kind: 'missing', media: 'sound', location: elLoc('clickSound') })
      }
      checkActions(props.actions, elLoc, known, push)
    }
  }

  for (const node of data.nodes) {
    const loc = (where: string): UsageLocation => ({ kind: 'node', id: node.id, where })
    const p = node.props as {
      assetId?: Id | null
      actions?: unknown
      rows?: unknown
      cases?: unknown
      entries?: unknown
    }
    if (node.type === 'video') {
      if (!p.assetId) push({ kind: 'empty', media: 'video', location: loc('assetId') })
      else if (!known.has(p.assetId))
        push({ kind: 'missing', media: 'video', location: loc('assetId') })
    }
    checkActions(p.actions, loc, known, push)
    if (Array.isArray(p.rows))
      for (const row of p.rows as { actions?: unknown }[])
        checkActions(row.actions, loc, known, push)
  }

  for (const rule of data.rules)
    checkActions(rule.actions, (where) => ({ kind: 'rule', id: rule.id, where }), known, push)
  for (const event of data.calendar.events)
    checkActions(event.actions, (where) => ({ kind: 'event', id: event.id, where }), known, push)

  return issues
}
