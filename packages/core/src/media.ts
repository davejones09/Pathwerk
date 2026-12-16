import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { isId, type Id } from './ids'
import { safeFileStem } from './naming'

/**
 * Medienverwaltung (Grundregel 3): Seiten kennen nur die ID einer Mediendatei.
 * Nur dieses Register weiß, wie die Datei heißt und wo sie liegt.
 */

export type MediaKind = 'image' | 'sound' | 'music' | 'video'
export const MEDIA_KINDS: readonly MediaKind[] = ['image', 'sound', 'music', 'video']

/** Art der Quelldatei – Ton wird beim Import als Sound oder Musik eingeordnet. */
export type SourceKind = 'image' | 'audio' | 'video'

export const MEDIA_FILE = 'medien.json'
export const DEFAULT_CATEGORY = 'allgemein'

/** Größtes Seitenmaß für Bilder und Videos. */
export const MAX_IMAGE_EDGE = 2560
export const MAX_VIDEO_WIDTH = 1920
export const MAX_VIDEO_HEIGHT = 1080
export const JPEG_QUALITY = 85

export interface MediaAsset {
  id: Id
  kind: MediaKind
  /** Kategorie als sicherer Name, z. B. „portrait“ */
  category: string
  /** Name als sicherer Name, z. B. „anna_studio“ */
  name: string
  /** Dateiendung nach der Umwandlung, z. B. „jpg“ */
  ext: string
  /** Pfad relativ zum Projektordner, z. B. „medien/bilder/portrait/portrait_anna_studio_01.jpg“ */
  file: string
  /** Name der Datei beim Import (das Original bleibt unberührt) */
  originalName: string
  /** SHA-256 der Originaldatei – erkennt doppelte Importe */
  hash: string
  bytes: number
  width?: number
  height?: number
  durationMs?: number
  hasAlpha?: boolean
  /** Lizenz oder Quelle, frei eintragbar (z. B. „selbst erstellt“, „CC0“) */
  license: string
  importedAt: string
}

export interface MediaRegistry extends VersionedFile {
  assets: MediaAsset[]
  /**
   * Etappe 5a: Ordner im Medien-Reiter = Kategorien. Hier stehen zusätzlich die Ordner, die man
   * angelegt hat, auch solange sie noch leer sind.
   */
  folders: string[]
}

export function createMediaRegistry(): MediaRegistry {
  return { formatVersion: FORMAT_VERSIONS.media, assets: [], folders: [] }
}

/** Alle Ordner im Medien-Reiter: angelegte und die Kategorien vorhandener Medien, sortiert. */
export function mediaFolders(registry: MediaRegistry): string[] {
  return [...new Set([...(registry.folders ?? []), ...registry.assets.map((a) => a.category)])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'de'))
}

const KIND_FOLDERS: Record<MediaKind, string> = {
  image: 'medien/bilder',
  sound: 'medien/sounds',
  music: 'medien/musik',
  video: 'medien/videos',
}

const IMAGE_EXT = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'tif',
  'tiff',
  'avif',
  'heic',
  'heif',
]
const AUDIO_EXT = ['mp3', 'wav', 'ogg', 'oga', 'flac', 'm4a', 'aac', 'opus', 'wma', 'aif', 'aiff']
const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'avi', 'mkv', 'webm', 'wmv', 'mpg', 'mpeg', '3gp']

export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  return dot <= 0 ? '' : fileName.slice(dot + 1).toLowerCase()
}

export function stemOf(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName
  const dot = base.lastIndexOf('.')
  return dot <= 0 ? base : base.slice(0, dot)
}

/** Welche Art von Datei ist das? `null` = wird nicht unterstützt. */
export function detectSourceKind(fileName: string): SourceKind | null {
  const ext = extensionOf(fileName)
  if (IMAGE_EXT.includes(ext)) return 'image'
  if (AUDIO_EXT.includes(ext)) return 'audio'
  if (VIDEO_EXT.includes(ext)) return 'video'
  return null
}

/** Ordner einer Mediendatei. Musik hat keine Unterordner. */
export function mediaFolder(kind: MediaKind, category: string): string {
  return kind === 'music' ? KIND_FOLDERS.music : `${KIND_FOLDERS[kind]}/${category}`
}

/**
 * Dateiname nach dem Muster `kategorie_name_01.jpg`.
 * Beginnt der Name schon mit der Kategorie, wird sie nicht doppelt vorangestellt.
 */
export function buildFileName(category: string, name: string, number: number, ext: string): string {
  const prefix = name === category || name.startsWith(`${category}_`) ? name : `${category}_${name}`
  return `${prefix}_${String(number).padStart(2, '0')}.${ext}`
}

/** Vergibt Pfad und Nummer so, dass kein anderes Medium denselben Pfad hat (ohne Groß/klein-Unterschied – wegen Windows). */
export function assignFile(
  registry: MediaRegistry,
  asset: Omit<MediaAsset, 'file'> & { file?: string },
): MediaAsset {
  const taken = new Set(
    registry.assets.filter((a) => a.id !== asset.id).map((a) => a.file.toLowerCase()),
  )
  const folder = mediaFolder(asset.kind, asset.category)
  for (let n = 1; ; n++) {
    const file = `${folder}/${buildFileName(asset.category, asset.name, n, asset.ext)}`
    if (!taken.has(file.toLowerCase())) return { ...asset, file }
  }
}

/** Kategorie- oder Namenseingabe in sichere Form bringen („Größe 2“ → „groesse_2“). */
export function cleanMediaName(text: string, fallback = DEFAULT_CATEGORY): string {
  return safeFileStem(text, fallback)
}

/** Alle Kategorien einer Medienart (für Vorschläge im Import-Dialog). */
export function categoriesOf(registry: MediaRegistry, kind?: MediaKind): string[] {
  const set = new Set(
    registry.assets.filter((a) => !kind || a.kind === kind).map((a) => a.category),
  )
  return [...set].sort()
}

export function findByHash(registry: MediaRegistry, hash: string): MediaAsset | undefined {
  return registry.assets.find((a) => a.hash === hash)
}

export function validateMediaRegistry(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return ['not-an-object']
  const r = data as Record<string, unknown>
  const errors: string[] = []
  if (r['formatVersion'] !== FORMAT_VERSIONS.media) errors.push('formatVersion')
  if (!Array.isArray(r['folders']) || !r['folders'].every((f) => typeof f === 'string'))
    errors.push('folders')
  if (!Array.isArray(r['assets'])) return [...errors, 'assets']
  const ids = new Set<string>()
  r['assets'].forEach((a: unknown, i) => {
    const asset = a as Partial<MediaAsset> | null
    if (
      !asset ||
      !isId(asset.id, 'asset') ||
      ids.has(asset.id) ||
      !MEDIA_KINDS.includes(asset.kind as MediaKind) ||
      typeof asset.file !== 'string' ||
      !asset.file.startsWith('medien/') ||
      asset.file.includes('..') ||
      typeof asset.hash !== 'string'
    ) {
      errors.push(`assets[${i}]`)
    } else {
      ids.add(asset.id)
    }
  })
  return errors
}

// ---------------------------------------------------------------------------
// Umwandlungs-Regeln (ohne Dateizugriff – die eigentliche Arbeit macht der Editor)
// ---------------------------------------------------------------------------

export interface ImageInfo {
  format: string
  width: number
  height: number
  /** Gibt es wirklich durchsichtige Pixel? */
  hasTransparency: boolean
  animated: boolean
}

export interface ImagePlan {
  action: 'copy' | 'convert'
  ext: 'jpg' | 'png' | 'webp' | 'gif'
  /** Neue Größe, falls verkleinert wird */
  resize: { width: number; height: number } | null
}

function fitInside(width: number, height: number, maxW: number, maxH: number) {
  const scale = Math.min(1, maxW / width, maxH / height)
  return { width: Math.round(width * scale), height: Math.round(height * scale), scaled: scale < 1 }
}

/**
 * Bilder ohne Transparenz → JPEG (85 %), höchstens 2560 px.
 * Mit Transparenz → PNG (WebP mit Transparenz bleibt WebP). Animierte GIFs bleiben unverändert.
 */
export function planImage(info: ImageInfo): ImagePlan {
  if (info.animated && info.format === 'gif') return { action: 'copy', ext: 'gif', resize: null }
  const fit = fitInside(info.width, info.height, MAX_IMAGE_EDGE, MAX_IMAGE_EDGE)
  const resize = fit.scaled ? { width: fit.width, height: fit.height } : null
  const ext = info.hasTransparency ? (info.format === 'webp' ? 'webp' : 'png') : 'jpg'
  const sameFormat = (info.format === 'jpeg' && ext === 'jpg') || info.format === ext
  return { action: sameFormat && !resize ? 'copy' : 'convert', ext, resize }
}

export interface VideoInfo {
  container: string
  videoCodec: string | null
  audioCodec: string | null
  width: number
  height: number
}

export interface VideoPlan {
  action: 'copy' | 'convert'
  resize: { width: number; height: number } | null
}

/** Videos → MP4 mit H.264 + AAC, höchstens 1920 × 1080. Passt schon alles, wird nur kopiert. */
export function planVideo(info: VideoInfo): VideoPlan {
  const fit = fitInside(info.width, info.height, MAX_VIDEO_WIDTH, MAX_VIDEO_HEIGHT)
  // H.264 braucht gerade Seitenlängen
  const even = (n: number): number => Math.max(2, n - (n % 2))
  const resize = fit.scaled ? { width: even(fit.width), height: even(fit.height) } : null
  const fits =
    info.container.split(',').includes('mp4') &&
    info.videoCodec === 'h264' &&
    (info.audioCodec === null || info.audioCodec === 'aac') &&
    !resize
  return { action: fits ? 'copy' : 'convert', resize }
}

/** Ton → MP3. MP3-Dateien werden nur kopiert. */
export function planAudio(codec: string | null): 'copy' | 'convert' {
  return codec === 'mp3' ? 'copy' : 'convert'
}
