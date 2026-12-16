import type { AchievementFile } from './achievements'
import type { Character } from './characters'
import type { Command } from './commands'
import {
  assignFile,
  cleanMediaName,
  mediaFolders,
  type MediaAsset,
  type MediaRegistry,
  type SubtitleCue,
} from './media'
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
import type { Language } from './i18n'
import type { GameObject, ObjectType } from './objects'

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
  /** Arten von Objekten (arten/<id>.json) – Personen, Orte & Objekte */
  objectTypes: ObjectType[]
  /** Objekte in Listen-Reihenfolge (objekte/<id>.json) */
  objects: GameObject[]
  /** Figuren in Listen-Reihenfolge (figuren/<id>.json) – Etappe 6e */
  characters: Character[]
  /** Erfolge (erfolge.json) – Etappe 6f */
  achievements: AchievementFile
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

// ---------------------------------------------------------------------------
// Etappe 5a: Ordner im Medien-Reiter (= Kategorien; Dateien ziehen beim Speichern mit um)
// ---------------------------------------------------------------------------

function mediaSnapshot(
  labelKey: string,
  before: ProjectData,
  after: MediaRegistry,
): Command<ProjectData> {
  return {
    labelKey,
    apply: (state) => ({ ...state, media: after }),
    revert: (state) => ({ ...state, media: before.media }),
  }
}

/** Neuen (leeren) Ordner anlegen */
export function addMediaFolder(data: ProjectData, name: string): Command<ProjectData> | null {
  const clean = cleanMediaName(name, '')
  if (!clean || mediaFolders(data.media).includes(clean)) return null
  return mediaSnapshot('commands.addMediaFolder', data, {
    ...data.media,
    folders: [...data.media.folders, clean],
  })
}

/** Medien in einen Ordner verschieben (ein Rückgängig-Schritt) */
export function moveAssetsToFolder(
  data: ProjectData,
  ids: readonly Id[],
  folder: string,
): Command<ProjectData> | null {
  const clean = cleanMediaName(folder, '')
  if (!clean) return null
  let media = data.media
  for (const id of ids) {
    const asset = media.assets.find((a) => a.id === id)
    if (!asset || asset.category === clean) continue
    const moved = assignFile(media, { ...asset, category: clean })
    media = { ...media, assets: media.assets.map((a) => (a.id === id ? moved : a)) }
  }
  if (media === data.media) return null
  return mediaSnapshot('commands.moveAsset', data, media)
}

/** Ordner umbenennen – alle Medien darin wandern mit */
export function renameMediaFolder(
  data: ProjectData,
  from: string,
  to: string,
): Command<ProjectData> | null {
  const clean = cleanMediaName(to, '')
  if (!clean || clean === from || mediaFolders(data.media).includes(clean)) return null
  let media: MediaRegistry = {
    ...data.media,
    folders: data.media.folders.map((f) => (f === from ? clean : f)),
  }
  for (const asset of data.media.assets.filter((a) => a.category === from)) {
    const moved = assignFile(media, { ...asset, category: clean })
    media = { ...media, assets: media.assets.map((a) => (a.id === asset.id ? moved : a)) }
  }
  return mediaSnapshot('commands.renameMediaFolder', data, media)
}

/** Leeren Ordner entfernen (Ordner mit Medien bleiben – erst Medien verschieben oder löschen) */
export function removeMediaFolder(data: ProjectData, name: string): Command<ProjectData> | null {
  if (data.media.assets.some((a) => a.category === name)) return null
  if (!data.media.folders.includes(name)) return null
  return mediaSnapshot('commands.removeMediaFolder', data, {
    ...data.media,
    folders: data.media.folders.filter((f) => f !== name),
  })
}

/** Etappe 5f: Untertitel eines Videos für eine Sprache setzen (leer = entfernen) */
export function setSubtitles(
  data: ProjectData,
  assetId: Id,
  language: Language,
  cues: SubtitleCue[],
): Command<ProjectData> | null {
  const before = data.media.assets.find((a) => a.id === assetId)
  if (!before) return null
  const subtitles = { ...(before.subtitles ?? {}) }
  if (cues.length === 0) delete subtitles[language]
  else subtitles[language] = [...cues].sort((a, b) => a.from - b.from)
  const after: MediaAsset = { ...before, subtitles }
  if (JSON.stringify(after) === JSON.stringify(before)) return null
  const replace = (state: ProjectData, asset: MediaAsset): ProjectData =>
    withAssets(
      state,
      state.media.assets.map((a) => (a.id === assetId ? asset : a)),
    )
  return {
    labelKey: 'commands.subtitles',
    apply: (state) => replace(state, after),
    revert: (state) => replace(state, before),
  }
}
