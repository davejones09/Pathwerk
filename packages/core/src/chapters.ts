import type { Command } from './commands'
import {
  FIRST_TAB_ID,
  buttonTarget,
  pageButtons,
  type FlowFrame,
  type FlowLayout,
  type FlowTab,
} from './flow'
import { targetId } from './nodes'
import type { PageElement } from './elements'
import type { Id } from './ids'
import { createId } from './ids'
import type { ProjectData } from './project-data'

/**
 * Davids Wunsch: Kapitel als Tabs im Ablauf. Jede Seite, jeder Logik-Kasten und jede Regel
 * gehört zu einem Kapitel (`tabOf`, fehlt = erstes). Absprünge erreichen Landepunkte in jedem
 * Kapitel. Sprünge zwischen Kapiteln müssen gewollt sein: Ziel „kapitelübergreifend“, bei
 * Absprüngen zusätzlich „Kapitelsprung“ – sonst warnt „Prüfen“ (gegen versehentliche Schleifen).
 */

/** Kapitel eines Eintrags (Seite, Kasten, Regel, „start“) – unbekannt/gelöscht = erstes */
export function tabOfItem(layout: FlowLayout, id: string): string {
  const tab = layout.tabOf[id]
  return tab && layout.tabs.some((t) => t.id === tab) ? tab : (layout.tabs[0]?.id ?? FIRST_TAB_ID)
}

export function tabName(layout: FlowLayout, tabId: string): string {
  return layout.tabs.find((t) => t.id === tabId)?.name ?? ''
}

function flowCommand(
  labelKey: string,
  before: FlowLayout,
  after: FlowLayout,
): Command<ProjectData> {
  return {
    labelKey,
    apply: (state) => ({ ...state, flow: after }),
    revert: (state) => ({ ...state, flow: before }),
  }
}

export function createFlowTab(name: string): FlowTab {
  return { id: `tab_${createId('node').slice(4, 12)}`, name }
}

export function addFlowTab(data: ProjectData, tab: FlowTab): Command<ProjectData> {
  return flowCommand('commands.addChapter', data.flow, {
    ...data.flow,
    tabs: [...data.flow.tabs, tab],
  })
}

export function renameFlowTab(
  data: ProjectData,
  tabId: string,
  name: string,
): Command<ProjectData> | null {
  const trimmed = name.trim()
  const tab = data.flow.tabs.find((t) => t.id === tabId)
  if (!tab || !trimmed || tab.name === trimmed) return null
  return flowCommand('commands.renameChapter', data.flow, {
    ...data.flow,
    tabs: data.flow.tabs.map((t) => (t.id === tabId ? { ...t, name: trimmed } : t)),
  })
}

/** Kapitel löschen: sein Inhalt (und seine Rahmen) wandern ins erste übrige Kapitel */
export function removeFlowTab(data: ProjectData, tabId: string): Command<ProjectData> | null {
  const tabs = data.flow.tabs.filter((t) => t.id !== tabId)
  if (tabs.length === data.flow.tabs.length || tabs.length === 0) return null
  const fallback = tabs[0]!.id
  const tabOf: Record<string, string> = {}
  for (const [id, t] of Object.entries(data.flow.tabOf)) tabOf[id] = t === tabId ? fallback : t
  // Einträge ohne Angabe lagen im ersten Kapitel – wird das gelöscht, bleiben sie im neuen ersten
  return flowCommand('commands.removeChapter', data.flow, {
    ...data.flow,
    tabs,
    tabOf,
    frames: data.flow.frames.map((f) => (f.tabId === tabId ? { ...f, tabId: fallback } : f)),
  })
}

/** Kapitel in der Reihenfolge verschieben (−1 = nach links, +1 = nach rechts) */
export function moveFlowTab(
  data: ProjectData,
  tabId: string,
  delta: -1 | 1,
): Command<ProjectData> | null {
  const i = data.flow.tabs.findIndex((t) => t.id === tabId)
  const j = i + delta
  if (i < 0 || j < 0 || j >= data.flow.tabs.length) return null
  // Das erste Kapitel ist der Platz für alles ohne Angabe – vorher festschreiben
  const firstId = data.flow.tabs[0]!.id
  const tabOf = { ...data.flow.tabOf }
  for (const id of allItemIds(data)) if (!tabOf[id]) tabOf[id] = firstId
  const tabs = [...data.flow.tabs]
  ;[tabs[i], tabs[j]] = [tabs[j]!, tabs[i]!]
  return flowCommand('commands.moveChapter', data.flow, { ...data.flow, tabs, tabOf })
}

function allItemIds(data: ProjectData): string[] {
  return [
    'start',
    ...data.pages.map((p) => p.id),
    ...data.nodes.map((n) => n.id),
    ...data.rules.map((r) => r.id),
  ]
}

/** Seiten/Kästen/Regeln in ein Kapitel legen */
export function assignToTab(
  data: ProjectData,
  ids: readonly string[],
  tabId: string,
): Command<ProjectData> | null {
  if (!data.flow.tabs.some((t) => t.id === tabId)) return null
  const tabOf = { ...data.flow.tabOf }
  let changed = false
  for (const id of ids) {
    if (tabOfItem(data.flow, id) === tabId && tabOf[id] === tabId) continue
    tabOf[id] = tabId
    changed = true
  }
  if (!changed) return null
  return flowCommand('commands.moveToChapter', data.flow, { ...data.flow, tabOf })
}

function toggleIn(list: readonly string[], id: string, on: boolean): string[] {
  const has = list.includes(id)
  if (on === has) return [...list]
  return on ? [...list, id] : list.filter((x) => x !== id)
}

/** Seite oder Landepunkt darf aus anderen Kapiteln angesprungen werden */
export function setCrossChapter(
  data: ProjectData,
  id: string,
  on: boolean,
): Command<ProjectData> | null {
  if (data.flow.crossChapter.includes(id) === on) return null
  return flowCommand('commands.crossChapter', data.flow, {
    ...data.flow,
    crossChapter: toggleIn(data.flow.crossChapter, id, on),
  })
}

/** Absprung als „Kapitelsprung“ kennzeichnen */
export function setChapterJump(
  data: ProjectData,
  id: string,
  on: boolean,
): Command<ProjectData> | null {
  if (data.flow.chapterJumps.includes(id) === on) return null
  return flowCommand('commands.chapterJump', data.flow, {
    ...data.flow,
    chapterJumps: toggleIn(data.flow.chapterJumps, id, on),
  })
}

export const FRAME_COLORS = ['#c25a12', '#2f7dd1', '#4caf6e', '#9b59b6', '#d4a017', '#d9534f']

export function createFlowFrame(tabId: string, x: number, y: number): FlowFrame {
  return {
    id: `frm_${createId('node').slice(4, 12)}`,
    tabId,
    title: '',
    color: FRAME_COLORS[0]!,
    x: Math.round(x),
    y: Math.round(y),
    width: 640,
    height: 400,
  }
}

export function addFlowFrame(data: ProjectData, frame: FlowFrame): Command<ProjectData> {
  return flowCommand('commands.addFrame', data.flow, {
    ...data.flow,
    frames: [...data.flow.frames, frame],
  })
}

export function updateFlowFrame(
  data: ProjectData,
  id: string,
  change: Partial<Omit<FlowFrame, 'id'>>,
): Command<ProjectData> | null {
  const frame = data.flow.frames.find((f) => f.id === id)
  if (!frame) return null
  const next = { ...frame, ...change }
  for (const k of ['x', 'y', 'width', 'height'] as const) next[k] = Math.round(next[k])
  next.width = Math.max(120, next.width)
  next.height = Math.max(80, next.height)
  if (JSON.stringify(next) === JSON.stringify(frame)) return null
  return flowCommand('commands.updateFrame', data.flow, {
    ...data.flow,
    frames: data.flow.frames.map((f) => (f.id === id ? next : f)),
  })
}

export function removeFlowFrame(data: ProjectData, id: string): Command<ProjectData> | null {
  if (!data.flow.frames.some((f) => f.id === id)) return null
  return flowCommand('commands.removeFrame', data.flow, {
    ...data.flow,
    frames: data.flow.frames.filter((f) => f.id !== id),
  })
}

// ---------------------------------------------------------------------------
// Prüfen: Sprünge zwischen Kapiteln
// ---------------------------------------------------------------------------

export type ChapterIssue =
  | { kind: 'chapterButton'; pageId: Id; elementId: Id; targetId: string }
  | { kind: 'chapterNode'; nodeId: Id; targetId: string }

type ChapterData = Pick<ProjectData, 'pages' | 'nodes' | 'flow'>

/**
 * Verbindungen in ein anderes Kapitel, die nicht als gewollt gekennzeichnet sind:
 * Das Ziel (Seite/Landepunkt bzw. Kasten) braucht „kapitelübergreifend“, ein Absprung zusätzlich
 * „Kapitelsprung“. Mit nur einem Kapitel gibt es nie Meldungen.
 */
export function checkChapters(data: ChapterData): ChapterIssue[] {
  const layout = data.flow
  if (!layout || layout.tabs.length < 2) return []
  const issues: ChapterIssue[] = []
  const allowed = (id: string): boolean => layout.crossChapter.includes(id)
  for (const page of data.pages) {
    const from = tabOfItem(layout, page.id)
    for (const b of pageButtons(page)) {
      const target = targetId(buttonTarget(b as unknown as PageElement))
      if (!target) continue
      if (tabOfItem(layout, target) !== from && !allowed(target))
        issues.push({ kind: 'chapterButton', pageId: page.id, elementId: b.id, targetId: target })
    }
  }
  for (const node of data.nodes) {
    const from = tabOfItem(layout, node.id)
    const targets = Object.values(node.next).map((t) => targetId(t))
    if (node.type === 'jump') {
      const landing = (node.props['landingId'] as string | null) ?? null
      if (landing && tabOfItem(layout, landing) !== from) {
        if (!allowed(landing) || !layout.chapterJumps.includes(node.id))
          issues.push({ kind: 'chapterNode', nodeId: node.id, targetId: landing })
      }
    }
    for (const target of targets) {
      if (!target) continue
      if (tabOfItem(layout, target) !== from && !allowed(target))
        issues.push({ kind: 'chapterNode', nodeId: node.id, targetId: target })
    }
  }
  return issues
}

/** Für Verbindungen in andere Kapitel: kurzer Platzhalter-Text „→ Name (Kapitel)“ */
export function crossTarget(
  data: Pick<ProjectData, 'flow'>,
  fromId: string,
  target: string | null,
): { tabId: string; tab: string } | null {
  const plain = target?.split('#')[0]
  if (!plain) return null
  const tabId = tabOfItem(data.flow, plain)
  if (tabId === tabOfItem(data.flow, fromId)) return null
  return { tabId, tab: tabName(data.flow, tabId) }
}
