import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, mkdir, stat } from 'node:fs/promises'
import { basename, extname, join, relative } from 'node:path'
import {
  cleanMediaName,
  createId,
  detectSourceKind,
  stemOf,
  type MediaAsset,
  type MediaKind,
} from '@pathwerk/core'
import {
  ConvertFailure,
  convertAudio,
  convertImage,
  convertVideo,
  type ConvertResult,
  type FfmpegTools,
} from './converter'
import { IMPORT_DIR, ORIGINALS_DIR, registerLocation, withMediaLock } from './media-files'

export type ImportErrorCode = 'unsupported' | 'ffmpeg-missing' | 'convert-failed' | 'read-failed'

export interface ImportItem {
  path: string
  kind: MediaKind
  category: string
}

export type ImportOutcome =
  | { type: 'done'; asset: Omit<MediaAsset, 'file'>; converted: boolean }
  | { type: 'duplicate'; hash: string }
  | { type: 'failed'; error: ImportErrorCode; detail?: string }

export async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

/**
 * Importiert eine Datei: prüft auf Doppelte, wandelt um und legt das Ergebnis vorläufig in
 * `medien/_import/` ab. Beim nächsten Speichern zieht es an seinen richtigen Platz.
 * Die Originaldatei wird nie verändert.
 */
export async function importFile(
  dir: string,
  item: ImportItem,
  options: { keepOriginals: boolean; knownHashes: ReadonlySet<string>; ffmpeg: FfmpegTools | null },
  onProgress: (percent: number) => void,
): Promise<ImportOutcome> {
  const source = detectSourceKind(item.path)
  const fits =
    (source === 'image' && item.kind === 'image') ||
    (source === 'audio' && (item.kind === 'sound' || item.kind === 'music')) ||
    (source === 'video' && item.kind === 'video')
  if (!fits) return { type: 'failed', error: 'unsupported' }

  let hash: string
  try {
    hash = await hashFile(item.path)
  } catch {
    return { type: 'failed', error: 'read-failed' }
  }
  if (options.knownHashes.has(hash)) return { type: 'duplicate', hash }

  const id = createId('asset')
  const stagingBase = join(dir, IMPORT_DIR, id)
  let result: ConvertResult & { dest: string }
  try {
    if (item.kind === 'image') result = await convertImage(item.path, stagingBase)
    else if (item.kind === 'video')
      result = await convertVideo(options.ffmpeg, item.path, stagingBase, onProgress)
    else result = await convertAudio(options.ffmpeg, item.path, stagingBase, onProgress)
  } catch (error) {
    if (error instanceof ConvertFailure)
      return { type: 'failed', error: error.code, detail: error.message }
    return { type: 'failed', error: 'convert-failed', detail: String(error) }
  }

  if (options.keepOriginals) {
    const target = join(dir, ORIGINALS_DIR, `${id}${extname(item.path).toLowerCase()}`)
    await mkdir(join(dir, ORIGINALS_DIR), { recursive: true })
    await copyFile(item.path, target)
  }

  await withMediaLock(dir, () => registerLocation(dir, id, relative(dir, result.dest)))
  const bytes = (await stat(result.dest)).size

  const asset: Omit<MediaAsset, 'file'> = {
    id,
    kind: item.kind,
    category: cleanMediaName(item.category),
    name: cleanMediaName(stemOf(basename(item.path)), 'datei'),
    ext: result.ext,
    originalName: basename(item.path),
    hash,
    bytes,
    license: '',
    importedAt: new Date().toISOString(),
    ...(result.width !== undefined ? { width: result.width } : {}),
    ...(result.height !== undefined ? { height: result.height } : {}),
    ...(result.durationMs !== undefined ? { durationMs: result.durationMs } : {}),
    ...(result.hasAlpha !== undefined ? { hasAlpha: result.hasAlpha } : {}),
  }
  onProgress(100)
  return { type: 'done', asset, converted: result.converted }
}
