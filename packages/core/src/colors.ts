import type { Command } from './commands'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { createId, isId, type Id } from './ids'
import type { ProjectData } from './project-data'

/**
 * Farben: Deckkraft direkt in der Farbe (#rrggbbaa), zuletzt benutzte Farben und Farbbibliotheken.
 * Bibliotheken eines Projekts liegen in `farben.json`; Bibliotheken „für alle Projekte“ verwaltet der Editor selbst.
 */

export const COLORS_FILE = 'farben.json'
export const RECENT_COLORS_MAX = 10

const HEX = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value)
}

/** Farbe ohne Deckkraft, z. B. „#c25a12cc“ → „#c25a12“. */
export function baseColor(color: string): string {
  return color.slice(0, 7).toLowerCase()
}

/** Deckkraft einer Farbe von 0 bis 1 („#c25a12“ = 1). */
export function alphaOf(color: string): number {
  const m = HEX.exec(color)
  if (!m || !m[2]) return 1
  return Math.round((parseInt(m[2], 16) / 255) * 100) / 100
}

/** Farbe mit Deckkraft; bei voller Deckkraft bleibt sie sechsstellig. */
export function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha))
  const base = baseColor(color)
  if (a >= 1) return base
  return `${base}${Math.round(a * 255)
    .toString(16)
    .padStart(2, '0')}`
}

/** Neue Farbe vorne in die Liste der zuletzt benutzten, ohne Doppelte, höchstens 10. */
export function pushRecentColor(
  list: readonly string[],
  color: string,
  max = RECENT_COLORS_MAX,
): string[] {
  const c = color.toLowerCase()
  if (!isHexColor(c)) return [...list]
  return [c, ...list.filter((x) => x.toLowerCase() !== c)].slice(0, max)
}

export interface ColorEntry {
  id: Id
  /** z. B. „Orange Akzent“ */
  name: string
  value: string
}

export interface ColorLibrary {
  id: Id
  name: string
  colors: ColorEntry[]
}

export interface ColorFile extends VersionedFile {
  libraries: ColorLibrary[]
}

export function createColorFile(): ColorFile {
  return { formatVersion: FORMAT_VERSIONS.colors, libraries: [] }
}

export function createColorLibrary(
  name: string,
  colors: { name: string; value: string }[] = [],
): ColorLibrary {
  return {
    id: createId('library'),
    name: name.trim(),
    colors: colors.map((c) => ({
      id: createId('color'),
      name: c.name,
      value: c.value.toLowerCase(),
    })),
  }
}

export function validateColorLibrary(lib: unknown): boolean {
  const l = lib as Partial<ColorLibrary> | null
  return (
    !!l &&
    isId(l.id, 'library') &&
    typeof l.name === 'string' &&
    Array.isArray(l.colors) &&
    l.colors.every((c) => isId(c?.id, 'color') && typeof c.name === 'string' && isHexColor(c.value))
  )
}

export function validateColorFile(data: unknown): string[] {
  const d = data as Partial<ColorFile> | null
  if (!d || typeof d !== 'object') return ['not-an-object']
  const errors: string[] = []
  if (d.formatVersion !== FORMAT_VERSIONS.colors) errors.push('formatVersion')
  if (!Array.isArray(d.libraries)) return [...errors, 'libraries']
  d.libraries.forEach((l, i) => {
    if (!validateColorLibrary(l)) errors.push(`libraries[${i}]`)
  })
  return errors
}

// ---------------------------------------------------------------------------
// Bibliotheken als reine Listen-Funktionen (für Projekt und für „alle Projekte“ nutzbar)
// ---------------------------------------------------------------------------

export function updateLibrary(
  libraries: readonly ColorLibrary[],
  id: Id,
  change: (lib: ColorLibrary) => ColorLibrary,
): ColorLibrary[] {
  return libraries.map((l) => (l.id === id ? change(l) : l))
}

export function addColorTo(lib: ColorLibrary, value: string, name = ''): ColorLibrary {
  if (lib.colors.some((c) => c.value === value.toLowerCase())) return lib
  return {
    ...lib,
    colors: [
      ...lib.colors,
      { id: createId('color'), name: name.trim(), value: value.toLowerCase() },
    ],
  }
}

export function removeColorFrom(lib: ColorLibrary, colorId: Id): ColorLibrary {
  return { ...lib, colors: lib.colors.filter((c) => c.id !== colorId) }
}

export function renameColorIn(lib: ColorLibrary, colorId: Id, name: string): ColorLibrary {
  return {
    ...lib,
    colors: lib.colors.map((c) => (c.id === colorId ? { ...c, name: name.trim() } : c)),
  }
}

// ---------------------------------------------------------------------------
// Befehle für Projekt-Bibliotheken (rückgängig machbar)
// ---------------------------------------------------------------------------

function setLibraries(
  labelKey: string,
  data: ProjectData,
  next: ColorLibrary[],
): Command<ProjectData> | null {
  const before = data.colors.libraries
  if (JSON.stringify(before) === JSON.stringify(next)) return null
  return {
    labelKey,
    apply: (state) => ({ ...state, colors: { ...state.colors, libraries: next } }),
    revert: (state) => ({ ...state, colors: { ...state.colors, libraries: before } }),
  }
}

export function addColorLibrary(
  data: ProjectData,
  library: ColorLibrary,
): Command<ProjectData> | null {
  return setLibraries('commands.addColorLibrary', data, [...data.colors.libraries, library])
}

export function removeColorLibrary(data: ProjectData, id: Id): Command<ProjectData> | null {
  return setLibraries(
    'commands.removeColorLibrary',
    data,
    data.colors.libraries.filter((l) => l.id !== id),
  )
}

/** Allgemeine Änderung an einer Projekt-Bibliothek (umbenennen, Farbe hinzu/weg …). */
export function changeColorLibrary(
  data: ProjectData,
  id: Id,
  change: (lib: ColorLibrary) => ColorLibrary,
  labelKey = 'commands.changeColorLibrary',
): Command<ProjectData> | null {
  return setLibraries(labelKey, data, updateLibrary(data.colors.libraries, id, change))
}
