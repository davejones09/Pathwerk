import { constants } from 'node:fs'
import {
  access,
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  statfs,
  writeFile,
} from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import {
  COLORS_FILE,
  VARIABLES_FILE,
  CALENDAR_FILE,
  CALENDAR_MIGRATIONS,
  type Migration,
  createCalendarFile,
  validateCalendarFile,
  createVariableFile,
  validateVariableFile,
  FLOW_FILE,
  FLOW_MIGRATIONS,
  createColorFile,
  createFlowLayout,
  validateColorFile,
  validateFlowLayout,
  PAGES_FOLDER,
  NODES_FOLDER,
  RULES_FOLDER,
  validateNode,
  validateRule,
  type LogicNode,
  type Rule,
  TEMPLATES_FOLDER,
  validateTemplate,
  migrateTemplate,
  type Template,
  STYLES_FILE,
  createStyleFile,
  validateStyleFile,
  PAGE_MIGRATIONS,
  NODE_MIGRATIONS,
  OBJECTS_FOLDER,
  CHARACTERS_FOLDER,
  ACHIEVEMENTS_FILE,
  validateAchievementFile,
  createAchievementFile,
  validateCharacter,
  type Character,
  TYPES_FOLDER,
  validateGameObject,
  validateObjectType,
  type GameObject,
  type ObjectType,
  MEDIA_MIGRATIONS,
  validatePage,
  type Page,
  FORMAT_VERSIONS,
  createMediaRegistry,
  MEDIA_FILE,
  validateMediaRegistry,
  type MediaRegistry,
  type ProjectData,
  BACKUP_EXCLUDED_FOLDERS,
  backupName,
  backupsToDelete,
  migrateFile,
  PROJECT_FILE,
  PROJECT_FOLDERS,
  projectFolderName,
  sortBackups,
  toProjectJson,
  validateProject,
  type Project,
} from '@pathwerk/core'

/**
 * Alles, was Projekte auf der Festplatte betrifft: anlegen, öffnen, speichern, Sicherungen.
 * Ohne Electron – deshalb direkt mit Vitest testbar.
 */

export type ProjectErrorCode =
  | 'folder-exists'
  | 'not-a-project'
  | 'invalid'
  | 'too-new'
  | 'missing-migration'
  | 'backup-not-found'
  | 'write-failed'

export class ProjectError extends Error {
  constructor(public readonly code: ProjectErrorCode) {
    super(code)
  }
}

const BACKUP_DIR = '.backups'

async function exists(path: string): Promise<boolean> {
  try {
    await access(path, constants.F_OK)
    return true
  } catch {
    return false
  }
}

/** Erst in eine Hilfsdatei schreiben, dann umbenennen – so bleibt bei Absturz keine halbe Datei zurück. */
async function writeFileSafely(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.tmp`
  await writeFile(temp, content, 'utf8')
  await rename(temp, path)
}

/** Ordner, in dem das Projekt angelegt würde (für die Vorschau im Dialog). */
export function projectDirFor(parentDir: string, name: string): string {
  return join(parentDir, projectFolderName(name))
}

export async function createProjectOnDisk(parentDir: string, project: Project): Promise<string> {
  const dir = projectDirFor(parentDir, project.name)
  if (await exists(dir)) {
    const content = await readdir(dir)
    if (content.length > 0) throw new ProjectError('folder-exists')
  }
  for (const folder of PROJECT_FOLDERS) await mkdir(join(dir, folder), { recursive: true })
  await writeFileSafely(join(dir, MEDIA_FILE), toProjectJson(createMediaRegistry()))
  await writeFileSafely(join(dir, PROJECT_FILE), toProjectJson(project))
  return dir
}

export interface LoadedProject extends ProjectData {
  project: Project
  /** Version, von der automatisch umgewandelt wurde – `null`, wenn nichts zu tun war. */
  migratedFrom: number | null
}

export async function readProject(dir: string): Promise<LoadedProject> {
  const file = join(dir, PROJECT_FILE)
  if (!(await exists(file))) throw new ProjectError('not-a-project')
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    throw new ProjectError('invalid')
  }
  const result = migrateFile(raw)
  if (!result.ok) {
    throw new ProjectError(result.reason === 'invalid' ? 'invalid' : result.reason)
  }
  if (validateProject(result.data).length > 0) throw new ProjectError('invalid')
  const project = result.data as unknown as Project
  return {
    project,
    media: await readMedia(dir),
    pages: await readPages(dir, project.pageOrder),
    colors: await readOptionalFile(
      dir,
      COLORS_FILE,
      FORMAT_VERSIONS.colors,
      validateColorFile,
      createColorFile,
    ),
    flow: await readOptionalFile(
      dir,
      FLOW_FILE,
      FORMAT_VERSIONS.flow,
      validateFlowLayout,
      createFlowLayout,
      FLOW_MIGRATIONS,
    ),
    variables: await readOptionalFile(
      dir,
      VARIABLES_FILE,
      FORMAT_VERSIONS.variables,
      validateVariableFile,
      createVariableFile,
    ),
    calendar: await readOptionalFile(
      dir,
      CALENDAR_FILE,
      FORMAT_VERSIONS.calendar,
      validateCalendarFile,
      createCalendarFile,
      CALENDAR_MIGRATIONS,
    ),
    nodes: await readFolder<LogicNode>(
      dir,
      NODES_FOLDER,
      FORMAT_VERSIONS.node,
      validateNode,
      undefined,
      NODE_MIGRATIONS,
    ),
    rules: (await readFolder<Rule>(dir, RULES_FOLDER, FORMAT_VERSIONS.rule, validateRule))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((rule) => {
        const copy = { ...rule }
        delete copy.order
        return copy
      }),
    templates: (
      await readFolder<Template & { order?: number }>(
        dir,
        TEMPLATES_FOLDER,
        FORMAT_VERSIONS.template,
        validateTemplate,
        migrateTemplate,
      )
    )
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((template) => {
        const copy = { ...template }
        delete copy.order
        return copy
      }),
    styles: await readOptionalFile(
      dir,
      STYLES_FILE,
      FORMAT_VERSIONS.styles,
      validateStyleFile,
      createStyleFile,
    ),
    objectTypes: ordered(
      await readFolder<ObjectType & { order?: number }>(
        dir,
        TYPES_FOLDER,
        FORMAT_VERSIONS.objectType,
        validateObjectType,
      ),
    ),
    objects: ordered(
      await readFolder<GameObject & { order?: number }>(
        dir,
        OBJECTS_FOLDER,
        FORMAT_VERSIONS.object,
        validateGameObject,
      ),
    ),
    achievements: await readOptionalFile(
      dir,
      ACHIEVEMENTS_FILE,
      FORMAT_VERSIONS.achievements,
      validateAchievementFile,
      createAchievementFile,
    ),
    characters: ordered(
      await readFolder<Character & { order?: number }>(
        dir,
        CHARACTERS_FOLDER,
        FORMAT_VERSIONS.character,
        validateCharacter,
      ),
    ),
    migratedFrom: result.migratedFrom,
  }
}

/** Datei, die ältere Projekte noch nicht haben (z. B. farben.json, ablauf.json): fehlt sie, gilt der leere Anfangszustand. */
async function readOptionalFile<T>(
  dir: string,
  name: string,
  version: number,
  validate: (data: unknown) => string[],
  create: () => T,
  migrations: readonly Migration[] = [],
): Promise<T> {
  const file = join(dir, name)
  if (!(await exists(file))) return create()
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    throw new ProjectError('invalid')
  }
  const result = migrateFile(raw, migrations, version)
  if (!result.ok) throw new ProjectError(result.reason === 'invalid' ? 'invalid' : result.reason)
  if (validate(result.data).length > 0) throw new ProjectError('invalid')
  return result.data as unknown as T
}

/** Alle Seiten lesen, in der gespeicherten Reihenfolge. Seiten ohne Platz in der Liste kommen ans Ende. */
async function readPages(dir: string, order: readonly string[]): Promise<Page[]> {
  const folder = join(dir, PAGES_FOLDER)
  if (!(await exists(folder))) return []
  const pages: Page[] = []
  for (const name of (await readdir(folder)).filter((n) => n.endsWith('.json')).sort()) {
    let raw: unknown
    try {
      raw = JSON.parse(await readFile(join(folder, name), 'utf8'))
    } catch {
      throw new ProjectError('invalid')
    }
    const result = migrateFile(raw, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    if (!result.ok) throw new ProjectError(result.reason === 'invalid' ? 'invalid' : result.reason)
    if (validatePage(result.data).length > 0) throw new ProjectError('invalid')
    pages.push(result.data as unknown as Page)
  }
  const rank = (p: Page): number => {
    const i = order.indexOf(p.id)
    return i === -1 ? Number.MAX_SAFE_INTEGER : i
  }
  return pages.sort((a, b) => rank(a) - rank(b))
}

/** Jede Seite als eigene Datei; Dateien gelöschter Seiten werden entfernt (sie liegen ja in der Sicherung). */
async function writePages(dir: string, pages: readonly Page[]): Promise<void> {
  const folder = join(dir, PAGES_FOLDER)
  await mkdir(folder, { recursive: true })
  const wanted = new Set(pages.map((p) => `${p.id}.json`))
  for (const page of pages)
    await writeFileSafely(join(folder, `${page.id}.json`), toProjectJson(page))
  for (const name of await readdir(folder)) {
    if (name.endsWith('.json') && !wanted.has(name)) await rm(join(folder, name), { force: true })
  }
}

/** Nach `order` aus der Datei sortieren und das Feld wieder entfernen */
function ordered<T extends { order?: number }>(items: T[]): Omit<T, 'order'>[] {
  return items
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((item) => {
      const copy = { ...item }
      delete copy.order
      return copy
    })
}

/** Ordner mit einer JSON-Datei je Eintrag lesen (knoten/, regeln/ …). Fehlt der Ordner, ist die Liste leer. */
async function readFolder<T>(
  dir: string,
  folderName: string,
  version: number,
  validate: (data: unknown) => string[],
  /** Zusätzliche Umstellung nach dem Lesen (Vorlagen: Element-Migrationen wie bei Seiten) */
  upgrade?: (data: Record<string, unknown>) => Record<string, unknown>,
  migrations: readonly Migration[] = [],
): Promise<T[]> {
  const folder = join(dir, folderName)
  if (!(await exists(folder))) return []
  const items: T[] = []
  for (const name of (await readdir(folder)).filter((n) => n.endsWith('.json')).sort()) {
    let raw: unknown
    try {
      raw = JSON.parse(await readFile(join(folder, name), 'utf8'))
    } catch {
      throw new ProjectError('invalid')
    }
    const result = migrateFile(raw, migrations, version)
    if (!result.ok) throw new ProjectError(result.reason === 'invalid' ? 'invalid' : result.reason)
    const data = upgrade ? upgrade(result.data) : result.data
    if (validate(data).length > 0) throw new ProjectError('invalid')
    items.push(data as unknown as T)
  }
  return items
}

/** Jeder Eintrag als eigene Datei; gelöschte verschwinden (die Sicherung hat sie noch). */
async function writeFolder(
  dir: string,
  folderName: string,
  items: readonly { id: string }[],
): Promise<void> {
  const folder = join(dir, folderName)
  if (items.length === 0 && !(await exists(folder))) return
  await mkdir(folder, { recursive: true })
  const wanted = new Set(items.map((n) => `${n.id}.json`))
  for (const item of items)
    await writeFileSafely(join(folder, `${item.id}.json`), toProjectJson(item))
  for (const name of await readdir(folder)) {
    if (name.endsWith('.json') && !wanted.has(name)) await rm(join(folder, name), { force: true })
  }
}

/** medien.json lesen. Fehlt sie (Projekte aus Etappe 1a), ist das Register einfach leer. */
async function readMedia(dir: string): Promise<MediaRegistry> {
  const file = join(dir, MEDIA_FILE)
  if (!(await exists(file))) return createMediaRegistry()
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    throw new ProjectError('invalid')
  }
  const result = migrateFile(raw, MEDIA_MIGRATIONS, FORMAT_VERSIONS.media)
  if (!result.ok) throw new ProjectError(result.reason === 'invalid' ? 'invalid' : result.reason)
  if (validateMediaRegistry(result.data).length > 0) throw new ProjectError('invalid')
  return result.data as unknown as MediaRegistry
}

/** Alle JSON-Dateien des Projekts (ohne Medien und ohne Sicherungen), relativ zum Projektordner. */
export async function listProjectJsonFiles(dir: string): Promise<string[]> {
  const result: string[] = []
  async function walk(current: string): Promise<void> {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      const rel = relative(dir, full)
      if (entry.isDirectory()) {
        if ((BACKUP_EXCLUDED_FOLDERS as readonly string[]).includes(rel)) continue
        await walk(full)
      } else if (entry.isFile() && entry.name.endsWith('.json')) {
        result.push(rel)
      }
    }
  }
  await walk(dir)
  return result.sort()
}

/** Legt eine Sicherung des aktuellen Stands an. Gibt den Namen zurück (oder `null`, wenn es nichts zu sichern gab). */
export async function createBackup(dir: string, now: Date = new Date()): Promise<string | null> {
  const files = await listProjectJsonFiles(dir)
  if (files.length === 0) return null
  let name = backupName(now)
  for (let i = 2; await exists(join(dir, BACKUP_DIR, name)); i++) name = `${backupName(now)}_${i}`
  const target = join(dir, BACKUP_DIR, name)
  for (const file of files) {
    await mkdir(dirname(join(target, file)), { recursive: true })
    await copyFile(join(dir, file), join(target, file))
  }
  return name
}

export async function listBackups(dir: string): Promise<string[]> {
  const folder = join(dir, BACKUP_DIR)
  if (!(await exists(folder))) return []
  const entries = await readdir(folder, { withFileTypes: true })
  return sortBackups(entries.filter((e) => e.isDirectory()).map((e) => e.name))
}

export async function pruneBackups(dir: string, now: Date = new Date()): Promise<void> {
  for (const name of backupsToDelete(await listBackups(dir), now)) {
    await rm(join(dir, BACKUP_DIR, name), { recursive: true, force: true })
  }
}

/**
 * Speichert das Projekt. Vorher wird der alte Stand gesichert.
 * `beforeWrite` bringt die Mediendateien an ihren Platz (siehe media-files.ts).
 */
export async function saveProject(
  dir: string,
  data: ProjectData,
  now: Date = new Date(),
  beforeWrite?: (media: MediaRegistry) => Promise<void>,
): Promise<Project> {
  const saved: Project = {
    ...data.project,
    pageOrder: data.pages.map((p) => p.id),
    updatedAt: now.toISOString(),
  }
  if (
    validateProject(saved).length > 0 ||
    validateMediaRegistry(data.media).length > 0 ||
    data.pages.some((p) => validatePage(p).length > 0) ||
    validateColorFile(data.colors).length > 0 ||
    validateFlowLayout(data.flow).length > 0 ||
    validateVariableFile(data.variables).length > 0 ||
    validateCalendarFile(data.calendar).length > 0 ||
    data.nodes.some((n) => validateNode(n).length > 0) ||
    data.rules.some((r) => validateRule(r).length > 0) ||
    data.templates.some((t) => validateTemplate(t).length > 0) ||
    validateStyleFile(data.styles).length > 0 ||
    data.objectTypes.some((t) => validateObjectType(t).length > 0) ||
    data.objects.some((o) => validateGameObject(o).length > 0)
  ) {
    throw new ProjectError('invalid')
  }
  try {
    await createBackup(dir, now)
    if (beforeWrite) await beforeWrite(data.media)
    await writeFileSafely(join(dir, MEDIA_FILE), toProjectJson(data.media))
    await writePages(dir, data.pages)
    await writeFileSafely(join(dir, COLORS_FILE), toProjectJson(data.colors))
    await writeFileSafely(join(dir, FLOW_FILE), toProjectJson(data.flow))
    await writeFileSafely(join(dir, VARIABLES_FILE), toProjectJson(data.variables))
    await writeFileSafely(join(dir, CALENDAR_FILE), toProjectJson(data.calendar))
    await writeFolder(dir, NODES_FOLDER, data.nodes)
    // Regeln laufen der Reihe nach – die Position steht deshalb in jeder Datei (`order`)
    await writeFolder(
      dir,
      RULES_FOLDER,
      data.rules.map((r, order) => ({ ...r, order })),
    )
    await writeFolder(
      dir,
      TEMPLATES_FOLDER,
      data.templates.map((t, order) => ({ ...t, order, pageFormat: FORMAT_VERSIONS.page })),
    )
    await writeFileSafely(join(dir, STYLES_FILE), toProjectJson(data.styles))
    // Personen, Orte & Objekte – Reihenfolge der Listen steht in jeder Datei (`order`)
    await writeFolder(
      dir,
      TYPES_FOLDER,
      data.objectTypes.map((t, order) => ({ ...t, order })),
    )
    await writeFolder(
      dir,
      OBJECTS_FOLDER,
      data.objects.map((o, order) => ({ ...o, order })),
    )
    // Etappe 6f: Erfolge
    await writeFileSafely(
      join(dir, ACHIEVEMENTS_FILE),
      toProjectJson(data.achievements ?? createAchievementFile()),
    )
    // Etappe 6e: Figuren
    await writeFolder(
      dir,
      CHARACTERS_FOLDER,
      (data.characters ?? []).map((c, order) => ({ ...c, order })),
    )
    await writeFileSafely(join(dir, PROJECT_FILE), toProjectJson(saved))
    await pruneBackups(dir, now)
  } catch (error) {
    if (error instanceof ProjectError) throw error
    throw new ProjectError('write-failed')
  }
  return saved
}

/**
 * Stellt eine Sicherung wieder her. Der aktuelle Stand wird vorher selbst gesichert,
 * damit auch das Wiederherstellen rückgängig gemacht werden kann.
 */
export async function restoreBackup(
  dir: string,
  name: string,
  now: Date = new Date(),
): Promise<LoadedProject> {
  const source = join(dir, BACKUP_DIR, name)
  if (!(await listBackups(dir)).includes(name) || !(await exists(source))) {
    throw new ProjectError('backup-not-found')
  }
  await createBackup(dir, now)
  const backupFiles = await listProjectJsonFiles(source)
  for (const file of await listProjectJsonFiles(dir)) {
    if (!backupFiles.includes(file)) await rm(join(dir, file), { force: true })
  }
  for (const file of backupFiles) {
    await mkdir(dirname(join(dir, file)), { recursive: true })
    await copyFile(join(source, file), join(dir, file))
  }
  return readProject(dir)
}

/** Freier Speicherplatz des Laufwerks (in Bytes). Geht nach oben, bis ein Ordner existiert. */
export async function freeDiskSpace(path: string): Promise<number | null> {
  let current = path
  for (;;) {
    if (await exists(current)) {
      try {
        const info = await statfs(current)
        return Number(info.bavail) * Number(info.bsize)
      } catch {
        return null
      }
    }
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

export { exists as pathExists }
