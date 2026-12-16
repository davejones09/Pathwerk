import { defaultTransition, isTransition, type Transition } from './motion'
import { FORMAT_VERSION, type VersionedFile } from './format'
import { DEFAULT_LANGUAGE, isLanguage, SUPPORTED_LANGUAGES, type Language } from './i18n'
import { createId, isId, type Id } from './ids'

/** Quer- oder Hochformat – bestimmt die feste Arbeitsfläche (Grundregel 9). */
export type Orientation = 'landscape' | 'portrait'
export const ORIENTATIONS: readonly Orientation[] = ['landscape', 'portrait']

export const ARTBOARD: Record<Orientation, { width: number; height: number }> = {
  landscape: { width: 1920, height: 1080 },
  portrait: { width: 1080, height: 1920 },
}

/** Name der Hauptdatei in jedem Projektordner. */
export const PROJECT_FILE = 'projekt.json'

/** Unterordner, die jedes neue Projekt bekommt (siehe CLAUDE.md, Abschnitt 5). */
export const PROJECT_FOLDERS = [
  'seiten',
  'knoten',
  'tabellen',
  'figuren',
  'regeln',
  'medien/bilder',
  'medien/sounds',
  'medien/musik',
  'medien/videos',
  '.backups',
] as const

/** Ordner, die nie in eine Sicherung kopiert werden (zu groß bzw. die Sicherungen selbst). */
export const BACKUP_EXCLUDED_FOLDERS = ['medien', '.backups'] as const

/** Auto-Speichern: alle 2 Minuten (Entscheidung für Etappe 1). */
export const AUTOSAVE_INTERVAL_MS = 2 * 60 * 1000

/** Unter dieser Grenze warnt Pathwerk beim Speicherort (5 GB). */
export const LOW_DISK_SPACE_BYTES = 5 * 1024 ** 3

/** Inhalt von projekt.json */
/** Grundeinstellung der Eckrundung für Medien */
export const DEFAULT_MEDIA_RADIUS = 25

export interface Project extends VersionedFile {
  id: Id
  name: string
  /** Sprachen, in denen das Spiel angeboten wird. Enthält immer die Hauptsprache. */
  languages: Language[]
  /** Sprache, in der der Entwickler schreibt; Ausweichsprache im Spiel. */
  mainLanguage: Language
  orientation: Orientation
  /** Erste Seite des Spiels – wird ab Etappe 3 gesetzt. */
  startPageId: Id | null
  /** Reihenfolge der Seiten in der Seitenliste (Version 2) */
  pageOrder: Id[]
  /** Standard-Klicksound für alle Buttons (Etappe 5c) – `null` = keiner */
  clickSound: Id | null
  /** Standard-Seitenübergang (Etappe 5e) */
  transition: Transition
  /** Standard-Eckrundung neuer Bilder, Videos und Zufalls-Medien in px (Davids Wunsch: 25) */
  mediaRadius: number
  createdAt: string
  updatedAt: string
}

export interface NewProjectInput {
  name: string
  mainLanguage?: Language
  languages?: Language[]
  orientation?: Orientation
}

/** Bringt die Sprachliste in feste Reihenfolge und stellt sicher, dass die Hauptsprache dabei ist. */
export function normalizeLanguages(languages: readonly Language[], main: Language): Language[] {
  const wanted = new Set<Language>([...languages, main])
  return SUPPORTED_LANGUAGES.filter((lang) => wanted.has(lang))
}

export function createProject(input: NewProjectInput, now: Date = new Date()): Project {
  const mainLanguage = input.mainLanguage ?? DEFAULT_LANGUAGE
  const timestamp = now.toISOString()
  return {
    formatVersion: FORMAT_VERSION,
    id: createId('project'),
    name: input.name.trim(),
    languages: normalizeLanguages(input.languages ?? [mainLanguage], mainLanguage),
    mainLanguage,
    orientation: input.orientation ?? 'landscape',
    startPageId: null,
    clickSound: null,
    transition: defaultTransition(),
    mediaRadius: DEFAULT_MEDIA_RADIUS,
    pageOrder: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

/** Fehler, die in einer projekt.json stecken können – leere Liste = alles in Ordnung. */
export function validateProject(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return ['not-an-object']
  const p = data as Record<string, unknown>
  const errors: string[] = []
  if (p['formatVersion'] !== FORMAT_VERSION) errors.push('formatVersion')
  if (!isId(p['id'], 'project')) errors.push('id')
  if (typeof p['name'] !== 'string' || p['name'].trim() === '') errors.push('name')
  if (!isLanguage(p['mainLanguage'])) errors.push('mainLanguage')
  if (
    !Array.isArray(p['languages']) ||
    p['languages'].length === 0 ||
    !p['languages'].every(isLanguage) ||
    !(p['languages'] as unknown[]).includes(p['mainLanguage'])
  ) {
    errors.push('languages')
  }
  if (!ORIENTATIONS.includes(p['orientation'] as Orientation)) errors.push('orientation')
  if (p['startPageId'] !== null && !isId(p['startPageId'], 'page')) errors.push('startPageId')
  if (!Array.isArray(p['pageOrder']) || !p['pageOrder'].every((id) => isId(id, 'page'))) {
    errors.push('pageOrder')
  }
  if (p['clickSound'] !== null && !isId(p['clickSound'], 'asset')) errors.push('clickSound')
  if (!isTransition(p['transition'])) errors.push('transition')
  if (typeof p['mediaRadius'] !== 'number' || !(p['mediaRadius'] >= 0)) errors.push('mediaRadius')
  if (typeof p['createdAt'] !== 'string') errors.push('createdAt')
  if (typeof p['updatedAt'] !== 'string') errors.push('updatedAt')
  return errors
}

/** Einheitliche JSON-Schreibweise für alle Projektdateien (gut lesbar, gut für Git). */
export function toProjectJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`
}
