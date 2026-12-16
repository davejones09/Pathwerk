import type { Command } from './commands'
import { assignFile, cleanMediaName, type MediaAsset, type MediaRegistry } from './media'
import type { ColorFile } from './colors'
import type { FlowLayout } from './flow'
import type { VariableFile } from './variables'
import type { CalendarFile } from './calendar'
import type { LogicNode } from './nodes'
import type { Rule } from './rules'
import type { Template } from './templates'
import type { StyleFile } from './styles'
import type { Page } from './pages'
import type { Project } from './project'
import type { Id } from './ids'

/**
 * Alles, was zu einem geöffneten Projekt gehört und rückgängig gemacht werden kann.
 * Kommen in späteren Etappen Seiten, Variablen usw. dazu, werden sie hier ergänzt.
 */
export interface ProjectData {
  project: Project
  media: MediaRegistry
  /** Seiten in der Reihenfolge der Seitenliste (wird beim Speichern zu `project.pageOrder`) */
  pages: Page[]
  /** Farbbibliotheken dieses Projekts (farben.json) */
  colors: ColorFile
  /** Positionen der Knoten im Ablauf (ablauf.json) */
  flow: FlowLayout
  /** Variablen (variablen.json) */
  variables: VariableFile
  /** Spielzeit & Kalender (kalender.json) */
  calendar: CalendarFile
  /** Logik-Knoten im Ablauf (knoten/<id>.json) */
  nodes: LogicNode[]
  /** Globale Regeln (regeln/<id>.json) */
  rules: Rule[]
  /** Layout-Vorlagen in der Reihenfolge der Liste (vorlagen/<id>.json) */
  templates: Template[]
  /** Button- und Text-Stile (stile.json) */
  styles: StyleFile
}

/** Macht aus einem Befehl für projekt.json einen Befehl für das ganze Projekt. */
export function onProject(command: Command<Project>): Command<ProjectData> {
  return {
    labelKey: command.labelKey,
    apply: (data) => ({ ...data, project: command.apply(data.project) }),
    revert: (data) => ({ ...data, project: command.revert(data.project) }),
  }
}

function withAssets(data: ProjectData, assets: MediaAsset[]): ProjectData {
  return { ...data, media: { ...data.media, assets } }
}

/** Ein frisch importiertes Medium aufnehmen. Der Dateiname wird dabei vergeben. */
export function addAsset(data: ProjectData, asset: Omit<MediaAsset, 'file'>): Command<ProjectData> {
  const placed = assignFile(data.media, asset)
  return {
    labelKey: 'commands.importAsset',
    apply: (state) => withAssets(state, [...state.media.assets, placed]),
    revert: (state) =>
      withAssets(
        state,
        state.media.assets.filter((a) => a.id !== placed.id),
      ),
  }
}

/** Name und/oder Kategorie ändern – Dateiname und Ordner passen sich automatisch an. */
export function renameAsset(
  data: ProjectData,
  id: Id,
  change: { name?: string; category?: string; kind?: 'sound' | 'music' },
): Command<ProjectData> | null {
  const before = data.media.assets.find((a) => a.id === id)
  if (!before) return null
  // Nur Ton lässt sich umordnen (Sound ↔ Musik) – ein Bild bleibt ein Bild
  const isAudio = before.kind === 'sound' || before.kind === 'music'
  const kind = isAudio && change.kind ? change.kind : before.kind
  const name = change.name !== undefined ? cleanMediaName(change.name, before.name) : before.name
  const category =
    change.category !== undefined
      ? cleanMediaName(change.category, before.category)
      : before.category
  if (name === before.name && category === before.category && kind === before.kind) return null
  const after = assignFile(data.media, { ...before, name, category, kind })
  const replace = (state: ProjectData, asset: MediaAsset): ProjectData =>
    withAssets(
      state,
      state.media.assets.map((a) => (a.id === id ? asset : a)),
    )
  return {
    labelKey:
      kind !== before.kind
        ? 'commands.setAssetKind'
        : category !== before.category
          ? 'commands.moveAsset'
          : 'commands.renameAsset',
    apply: (state) => replace(state, after),
    revert: (state) => replace(state, before),
  }
}

export function setAssetLicense(
  data: ProjectData,
  id: Id,
  license: string,
): Command<ProjectData> | null {
  const before = data.media.assets.find((a) => a.id === id)
  if (!before || before.license === license.trim()) return null
  const after = { ...before, license: license.trim() }
  return {
    labelKey: 'commands.setAssetLicense',
    apply: (state) =>
      withAssets(
        state,
        state.media.assets.map((a) => (a.id === id ? after : a)),
      ),
    revert: (state) =>
      withAssets(
        state,
        state.media.assets.map((a) => (a.id === id ? before : a)),
      ),
  }
}

/** Medium entfernen. Rückgängig setzt es an derselben Stelle wieder ein. */
export function removeAsset(data: ProjectData, id: Id): Command<ProjectData> | null {
  const index = data.media.assets.findIndex((a) => a.id === id)
  const asset = data.media.assets[index]
  if (!asset) return null
  return {
    labelKey: 'commands.deleteAsset',
    apply: (state) =>
      withAssets(
        state,
        state.media.assets.filter((a) => a.id !== id),
      ),
    revert: (state) => {
      const assets = [...state.media.assets]
      assets.splice(Math.min(index, assets.length), 0, asset)
      return withAssets(state, assets)
    },
  }
}
