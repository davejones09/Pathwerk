import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createColorLibrary,
  createNode,
  createRule,
  emptyProjectData,
  createElement,
  createPage,
  createProject,
  toProjectJson,
  type Project,
} from '@pathwerk/core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createProjectOnDisk,
  freeDiskSpace,
  listBackups,
  listProjectJsonFiles,
  ProjectError,
  readProject,
  restoreBackup,
  saveProject,
} from './project-store'

let base: string

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'pathwerk-test-'))
})
afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

const at = (minute: number): Date => new Date(2026, 11, 15, 10, minute, 0)
const data = (project: Project) => emptyProjectData(project)

describe('Projekt anlegen und öffnen', () => {
  it('legt Ordnerstruktur und projekt.json an', async () => {
    const project = createProject({ name: 'Auslöser Mini' })
    const dir = await createProjectOnDisk(base, project)
    expect(dir).toBe(join(base, 'Ausloeser Mini'))
    const folders = await readdir(dir)
    expect(folders).toEqual(
      expect.arrayContaining(['projekt.json', 'seiten', 'medien', '.backups', 'regeln']),
    )
    const loaded = await readProject(dir)
    expect(loaded.project).toEqual(project)
    expect(loaded.media.assets).toEqual([])
    expect(loaded.migratedFrom).toBeNull()
  })

  it('überschreibt keinen vorhandenen Ordner mit Inhalt', async () => {
    await mkdir(join(base, 'Spiel'))
    await writeFile(join(base, 'Spiel', 'notiz.txt'), 'x')
    await expect(createProjectOnDisk(base, createProject({ name: 'Spiel' }))).rejects.toEqual(
      new ProjectError('folder-exists'),
    )
  })

  it('erkennt Ordner ohne Projekt und kaputte oder zu neue Dateien', async () => {
    await expect(readProject(base)).rejects.toHaveProperty('code', 'not-a-project')
    await writeFile(join(base, 'projekt.json'), '{ kaputt')
    await expect(readProject(base)).rejects.toHaveProperty('code', 'invalid')
    await writeFile(join(base, 'projekt.json'), toProjectJson({ formatVersion: 99 }))
    await expect(readProject(base)).rejects.toHaveProperty('code', 'too-new')
  })
})

describe('Speichern und Sicherungen', () => {
  it('sichert vor jedem Speichern den alten Stand', async () => {
    const project = createProject({ name: 'Spiel' })
    const dir = await createProjectOnDisk(base, project)

    await saveProject(dir, data({ ...project, name: 'Version 2' }), at(1))
    await saveProject(dir, data({ ...project, name: 'Version 3' }), at(2))

    expect((await readProject(dir)).project.name).toBe('Version 3')
    expect(await listBackups(dir)).toEqual(['2026-12-15_10-02-00', '2026-12-15_10-01-00'])
    const backup = JSON.parse(
      await readFile(join(dir, '.backups', '2026-12-15_10-02-00', 'projekt.json'), 'utf8'),
    )
    expect(backup.name).toBe('Version 2')
  })

  it('setzt beim Speichern den Zeitpunkt', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Spiel' }))
    const saved = await saveProject(dir, data((await readProject(dir)).project), at(5))
    expect(saved.updatedAt).toBe(at(5).toISOString())
  })

  it('stellt eine Sicherung wieder her und sichert vorher den aktuellen Stand', async () => {
    const project = createProject({ name: 'Spiel' })
    const dir = await createProjectOnDisk(base, project)
    await saveProject(dir, data({ ...project, name: 'Neu' }), at(1)) // Sicherung enthält „Spiel“

    const restored = await restoreBackup(dir, '2026-12-15_10-01-00', at(2))
    expect(restored.project.name).toBe('Spiel')
    // Der Stand „Neu“ liegt jetzt selbst in einer Sicherung
    expect(await listBackups(dir)).toContain('2026-12-15_10-02-00')
  })

  it('hält höchstens 20 Sicherungen vom selben Tag', async () => {
    const project = createProject({ name: 'Spiel' })
    const dir = await createProjectOnDisk(base, project)
    for (let i = 1; i <= 24; i++) await saveProject(dir, data({ ...project, name: `V${i}` }), at(i))
    expect(await listBackups(dir)).toHaveLength(20)
  })

  it('lehnt unbekannte Sicherungen ab', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Spiel' }))
    await expect(restoreBackup(dir, '../../etwas', at(1))).rejects.toHaveProperty(
      'code',
      'backup-not-found',
    )
  })

  it('sichert keine Medien', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Spiel' }))
    await writeFile(join(dir, 'medien', 'liste.json'), '{}')
    await writeFile(join(dir, 'seiten', 'pag_1.json'), '{}')
    expect(await listProjectJsonFiles(dir)).toEqual([
      'medien.json',
      'projekt.json',
      join('seiten', 'pag_1.json'),
    ])
  })
})

describe('freeDiskSpace', () => {
  it('liefert eine Zahl, auch für noch nicht vorhandene Unterordner', async () => {
    const free = await freeDiskSpace(join(base, 'gibt', 'es', 'nicht'))
    expect(typeof free).toBe('number')
    expect(free).toBeGreaterThan(0)
  })
})

describe('Projekte aus Etappe 1a', () => {
  it('öffnen auch ohne medien.json', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Alt' }))
    await rm(join(dir, 'medien.json'))
    expect((await readProject(dir)).media.assets).toEqual([])
  })
})

describe('Seiten speichern', () => {
  it('schreibt eine Datei pro Seite, merkt sich die Reihenfolge und räumt gelöschte auf', async () => {
    const project = createProject({ name: 'Seiten' })
    const dir = await createProjectOnDisk(base, project)
    const a = createPage('Start')
    const b = createPage('Studio')
    b.elements.push(
      createElement('text', { language: 'de', orientation: 'landscape' }, { name: 'Titel' }),
    )
    await saveProject(dir, { ...emptyProjectData(project), pages: [b, a] }, at(1))

    const loaded = await readProject(dir)
    expect(loaded.pages.map((p) => p.name)).toEqual(['Studio', 'Start'])
    expect(loaded.pages[0]?.elements[0]?.name).toBe('Titel')
    expect(loaded.project.pageOrder).toEqual([b.id, a.id])

    await saveProject(dir, { ...loaded, pages: [a] }, at(2))
    expect(await readdir(join(dir, 'seiten'))).toEqual([`${a.id}.json`])
  })

  it('öffnet Projekte im alten Format (Version 1) und stellt sie um', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Version 1' }))
    const raw = JSON.parse(await readFile(join(dir, 'projekt.json'), 'utf8'))
    delete raw.pageOrder
    raw.formatVersion = 1
    await writeFile(join(dir, 'projekt.json'), toProjectJson(raw))
    const loaded = await readProject(dir)
    expect(loaded.migratedFrom).toBe(1)
    expect(loaded.project.pageOrder).toEqual([])
  })
})

describe('Farben und Ablauf', () => {
  it('werden gespeichert und wieder gelesen; fehlen sie (ältere Projekte), sind sie leer', async () => {
    const project = createProject({ name: 'Ablauf' })
    const dir = await createProjectOnDisk(base, project)
    expect((await readProject(dir)).flow.positions).toEqual({})
    const page = createPage('Start')
    const data = {
      ...emptyProjectData(project),
      pages: [page],
      flow: { ...emptyProjectData(project).flow, positions: { [page.id]: { x: 400, y: 80 } } },
      colors: {
        formatVersion: 1,
        libraries: [createColorLibrary('Auslöser', [{ name: 'Orange', value: '#c25a12' }])],
      },
    }
    await saveProject(dir, data, at(1))
    const loaded = await readProject(dir)
    expect(loaded.flow.positions[page.id]).toEqual({ x: 400, y: 80 })
    expect(loaded.colors.libraries[0]?.colors[0]?.value).toBe('#c25a12')
  })
})

describe('Logik-Kästen und Regeln', () => {
  it('eine Datei je Kasten bzw. Regel; Regeln behalten ihre Reihenfolge', async () => {
    const project = createProject({ name: 'Regeln' })
    const dir = await createProjectOnDisk(base, project)
    const base0 = emptyProjectData(project)
    const rules = ['C', 'A', 'B'].map((n) => createRule(n))
    const node = createNode(base0, 'condition', 'Genug Geld?')
    await saveProject(dir, { ...base0, rules, nodes: [node] }, at(1))
    expect(await readdir(join(dir, 'regeln'))).toHaveLength(3)
    const loaded = await readProject(dir)
    expect(loaded.rules.map((r) => r.name)).toEqual(['C', 'A', 'B'])
    expect(loaded.rules[0]).not.toHaveProperty('order')
    expect(loaded.nodes.map((n) => n.name)).toEqual(['Genug Geld?'])
    await saveProject(dir, { ...loaded, rules: [rules[2]!] }, at(2))
    expect(await readdir(join(dir, 'regeln'))).toEqual([`${rules[2]!.id}.json`])
  })
})
