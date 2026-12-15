import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, normalize, relative, sep } from 'node:path'
import { toProjectJson, type MediaRegistry } from '@pathwerk/core'
import { pathExists } from './project-store'

/**
 * Wo liegt welche Mediendatei gerade wirklich auf der Festplatte?
 *
 * Das Medien-Register (medien.json) beschreibt, wo eine Datei liegen SOLL – es kann rückgängig gemacht
 * und aus Sicherungen wiederhergestellt werden. Diese Datei (`medien/.orte.json`) beschreibt, wo sie
 * TATSÄCHLICH liegt. Beim Speichern werden die Dateien an ihren Soll-Platz verschoben.
 * Gelöschte Medien landen in `medien/_geloescht/` und können per Rückgängig zurückkommen.
 */

const LOCATIONS_FILE = 'medien/.orte.json'
export const IMPORT_DIR = 'medien/_import'
export const TRASH_DIR = 'medien/_geloescht'
export const ORIGINALS_DIR = 'medien/_originale'
const TEMP_DIR = 'medien/_tmp'

type Locations = Record<string, string>

// Pro Projekt immer nur ein Dateivorgang gleichzeitig
const locks = new Map<string, Promise<unknown>>()

export function withMediaLock<T>(dir: string, work: () => Promise<T>): Promise<T> {
  const previous = locks.get(dir) ?? Promise.resolve()
  const next = previous.then(work, work)
  locks.set(
    dir,
    next.catch(() => undefined),
  )
  return next
}

/** Pfade immer mit „/“ speichern, damit Projekte zwischen Windows und Mac funktionieren. */
function toPosix(path: string): string {
  return path.split(sep).join('/')
}

/** Relativen Projektpfad in einen echten Pfad umwandeln – nie außerhalb des Projektordners. */
export function resolveInside(dir: string, relativePath: string): string {
  const full = normalize(join(dir, relativePath))
  const rel = relative(dir, full)
  if (rel.startsWith('..') || isAbsolute(rel))
    throw new Error(`Pfad außerhalb des Projekts: ${relativePath}`)
  return full
}

export async function readLocations(dir: string): Promise<Locations> {
  try {
    const data = JSON.parse(await readFile(join(dir, LOCATIONS_FILE), 'utf8')) as {
      files?: Locations
    }
    return data.files && typeof data.files === 'object' ? data.files : {}
  } catch {
    return {}
  }
}

async function writeLocations(dir: string, files: Locations): Promise<void> {
  const path = join(dir, LOCATIONS_FILE)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(`${path}.tmp`, toProjectJson({ formatVersion: 1, files }), 'utf8')
  await rename(`${path}.tmp`, path)
}

async function move(dir: string, from: string, to: string): Promise<void> {
  const target = resolveInside(dir, to)
  await mkdir(dirname(target), { recursive: true })
  await rename(resolveInside(dir, from), target)
}

/** Neue Datei (nach dem Import) in die Liste eintragen. Muss innerhalb von withMediaLock laufen. */
export async function registerLocation(
  dir: string,
  id: string,
  relativePath: string,
): Promise<void> {
  const files = await readLocations(dir)
  files[id] = toPosix(relativePath)
  await writeLocations(dir, files)
}

/** Echter Pfad einer Mediendatei, oder `null`, wenn sie fehlt. */
export async function locateAsset(dir: string, id: string): Promise<string | null> {
  const rel = (await readLocations(dir))[id]
  if (!rel) return null
  const full = resolveInside(dir, rel)
  return (await pathExists(full)) ? full : null
}

export interface ReconcileResult {
  moved: number
  trashed: number
  /** Medien, deren Datei nicht gefunden wurde */
  missing: string[]
}

/** Bringt die Dateien auf der Festplatte in Einklang mit dem Medien-Register. */
export async function reconcileMedia(
  dir: string,
  registry: MediaRegistry,
): Promise<ReconcileResult> {
  const files = await readLocations(dir)
  const result: ReconcileResult = { moved: 0, trashed: 0, missing: [] }
  const wanted = new Set<string>(registry.assets.map((a) => a.id))

  // 1. Nicht mehr benötigte Dateien in den Papierkorb
  for (const [id, rel] of Object.entries(files)) {
    if (wanted.has(id) || rel.startsWith(`${TRASH_DIR}/`)) continue
    if (!(await pathExists(resolveInside(dir, rel)))) {
      delete files[id]
      continue
    }
    const target = `${TRASH_DIR}/${id}${extname(rel)}`
    await move(dir, rel, target)
    files[id] = target
    result.trashed++
  }

  // 2. Alles, was umziehen muss, erst in einen Zwischenordner (vermeidet Namenskonflikte bei Tauschaktionen)
  const toMove = []
  for (const asset of registry.assets) {
    const current = files[asset.id]
    if (!current || !(await pathExists(resolveInside(dir, current)))) {
      if (!(await pathExists(resolveInside(dir, asset.file)))) result.missing.push(asset.id)
      else files[asset.id] = asset.file
      continue
    }
    if (current === asset.file) continue
    const temp = `${TEMP_DIR}/${asset.id}${extname(current)}`
    await move(dir, current, temp)
    files[asset.id] = temp
    toMove.push(asset)
  }
  await writeLocations(dir, files)

  // 3. Vom Zwischenordner an den richtigen Platz
  for (const asset of toMove) {
    const targetPath = resolveInside(dir, asset.file)
    if (await pathExists(targetPath)) {
      // Fremde Datei am Zielort (z. B. von Hand hineinkopiert) – nicht überschreiben, sondern beiseitelegen
      const aside = `${TRASH_DIR}/fremd_${Date.now()}_${basename(asset.file)}`
      await move(dir, asset.file, aside)
    }
    await move(dir, files[asset.id]!, asset.file)
    files[asset.id] = asset.file
    result.moved++
  }
  await writeLocations(dir, files)
  return result
}
