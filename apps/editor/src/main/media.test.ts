import { createAchievementFile } from '@pathwerk/core'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createColorFile,
  createFlowLayout,
  createVariableFile,
  createCalendarFile,
  createStyleFile,
  CommandHistory,
  addAsset,
  createMediaRegistry,
  createProject,
  removeAsset,
  renameAsset,
  type ProjectData,
} from '@pathwerk/core'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { findFfmpeg, type FfmpegTools } from './converter'
import { locateAsset, reconcileMedia, withMediaLock } from './media-files'
import { importFile } from './media-import'
import { createProjectOnDisk, pathExists } from './project-store'

let base: string
let sources: string
let ffmpeg: FfmpegTools | null

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'pathwerk-media-'))
  sources = await mkdtemp(join(tmpdir(), 'pathwerk-quellen-'))
  ffmpeg = await findFfmpeg([])
  // Testbilder: ein großes Foto ohne Transparenz und ein Logo mit Transparenz
  await sharp({
    create: {
      width: 4000,
      height: 3000,
      channels: 4,
      background: { r: 200, g: 120, b: 40, alpha: 1 },
    },
  })
    .png()
    .toFile(join(sources, 'Großes Foto.png'))
  await sharp({
    create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toFile(join(sources, 'Logo.png'))
  await writeFile(join(sources, 'notiz.txt'), 'hallo')
  if (hasFfmpeg) {
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=1',
      join(sources, 'Klick.wav'),
    ])
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=2560x1440:rate=10:duration=1',
      '-f',
      'lavfi',
      '-i',
      'sine=duration=1',
      '-c:v',
      'mpeg4',
      '-shortest',
      join(sources, 'Intro Film.avi'),
    ])
  }
})

afterAll(async () => {
  await rm(base, { recursive: true, force: true })
  await rm(sources, { recursive: true, force: true })
})

const options = (known: string[] = []) => ({
  keepOriginals: false,
  knownHashes: new Set(known),
  ffmpeg,
})

describe('Medien importieren', () => {
  it('wandelt ein großes PNG ohne Transparenz in ein verkleinertes JPEG um', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Bilder' }))
    const result = await importFile(
      dir,
      { path: join(sources, 'Großes Foto.png'), kind: 'image', category: 'Portrait' },
      options(),
      () => {},
    )
    expect(result.type).toBe('done')
    if (result.type !== 'done') return
    expect(result.asset).toMatchObject({
      ext: 'jpg',
      width: 2560,
      height: 1920,
      name: 'grosses_foto',
      category: 'portrait',
      originalName: 'Großes Foto.png',
      hasAlpha: false,
    })
    const meta = await sharp((await locateAsset(dir, result.asset.id))!).metadata()
    expect(meta.format).toBe('jpeg')
    // Das Original bleibt unberührt
    expect(await pathExists(join(sources, 'Großes Foto.png'))).toBe(true)
  })

  it('lässt ein PNG mit Transparenz als PNG', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Logos' }))
    const result = await importFile(
      dir,
      { path: join(sources, 'Logo.png'), kind: 'image', category: 'icons' },
      options(),
      () => {},
    )
    expect(result.type === 'done' && result.asset.ext).toBe('png')
  })

  it('erkennt doppelte Dateien und lehnt unbekannte Arten ab', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Doppelt' }))
    const first = await importFile(
      dir,
      { path: join(sources, 'Logo.png'), kind: 'image', category: 'x' },
      options(),
      () => {},
    )
    if (first.type !== 'done') throw new Error('Import fehlgeschlagen')
    const again = await importFile(
      dir,
      { path: join(sources, 'Logo.png'), kind: 'image', category: 'x' },
      options([first.asset.hash]),
      () => {},
    )
    expect(again.type).toBe('duplicate')
    const text = await importFile(
      dir,
      { path: join(sources, 'notiz.txt'), kind: 'image', category: 'x' },
      options(),
      () => {},
    )
    expect(text).toEqual({ type: 'failed', error: 'unsupported' })
  })

  it.skipIf(!hasFfmpeg)('wandelt WAV in MP3 und AVI in MP4 (max. 1080p) um', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Ton und Film' }))
    const sound = await importFile(
      dir,
      { path: join(sources, 'Klick.wav'), kind: 'sound', category: 'ui' },
      options(),
      () => {},
    )
    expect(sound.type === 'done' && sound.asset.ext).toBe('mp3')
    const progress: number[] = []
    const video = await importFile(
      dir,
      { path: join(sources, 'Intro Film.avi'), kind: 'video', category: 'intro' },
      options(),
      (p) => progress.push(p),
    )
    expect(video.type).toBe('done')
    if (video.type !== 'done') return
    expect(video.asset).toMatchObject({ ext: 'mp4', width: 1920, height: 1080 })
    expect(progress.at(-1)).toBe(100)
    const probe = execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_name',
      '-of',
      'csv=p=0',
      (await locateAsset(dir, video.asset.id))!,
    ]).toString()
    expect(probe).toContain('h264')
    expect(probe).toContain('aac')
  })

  it.skipIf(!hasFfmpeg)(
    'Etappe 5d: schneidet ein Video zu einer neuen Datei und stabilisiert beim Import',
    async () => {
      const dir = await createProjectOnDisk(base, createProject({ name: 'Schnitt' }))
      execFileSync('ffmpeg', [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc=size=640x360:rate=10:duration=4',
        '-f',
        'lavfi',
        '-i',
        'sine=duration=4',
        '-c:v',
        'mpeg4',
        '-shortest',
        join(sources, 'Lang.avi'),
      ])
      const original = await importFile(
        dir,
        { path: join(sources, 'Lang.avi'), kind: 'video', category: 'film', stabilize: true },
        options(),
        () => {},
      )
      expect(original.type).toBe('done')
      if (original.type !== 'done') return
      const source = (await locateAsset(dir, original.asset.id))!
      const cut = await importFile(
        dir,
        {
          path: source,
          kind: 'video',
          category: 'film',
          name: 'lang_schnitt',
          cut: {
            keep: [
              { from: 0, to: 1000 },
              { from: 2500, to: 3500 },
            ],
            mute: false,
            volume: 50,
          },
        },
        options([original.asset.hash]),
        () => {},
      )
      expect(cut.type).toBe('done')
      if (cut.type !== 'done') return
      expect(cut.asset.name).toBe('lang_schnitt')
      expect(cut.asset.hash).not.toBe(original.asset.hash)
      const seconds = Number(
        execFileSync('ffprobe', [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'csv=p=0',
          (await locateAsset(dir, cut.asset.id))!,
        ]).toString(),
      )
      expect(seconds).toBeGreaterThan(1.8)
      expect(seconds).toBeLessThan(2.4)
    },
    60_000,
  )
})

describe('Dateien beim Speichern einsortieren', () => {
  it('verschiebt, benennt um, legt in den Papierkorb und holt per Rückgängig zurück', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Sortieren' }))
    const imported = await importFile(
      dir,
      { path: join(sources, 'Logo.png'), kind: 'image', category: 'Icons' },
      options(),
      () => {},
    )
    if (imported.type !== 'done') throw new Error('Import fehlgeschlagen')
    const id = imported.asset.id

    const h = new CommandHistory<ProjectData>()
    let data: ProjectData = {
      project: createProject({ name: 'Sortieren' }),
      media: createMediaRegistry(),
      pages: [],
      colors: createColorFile(),
      flow: createFlowLayout(),
      variables: createVariableFile(),
      calendar: createCalendarFile(),
      nodes: [],
      rules: [],
      templates: [],
      styles: createStyleFile(),
      objectTypes: [],
      objects: [],
      characters: [],
      achievements: createAchievementFile(),
    }
    data = h.execute(data, addAsset(data, imported.asset))
    const save = () => withMediaLock(dir, () => reconcileMedia(dir, data.media))

    await save()
    expect(await pathExists(join(dir, 'medien/bilder/icons/icons_logo_01.png'))).toBe(true)
    expect(await readdir(join(dir, 'medien/_import'))).toEqual([])

    data = h.execute(data, renameAsset(data, id, { name: 'Haupt Logo', category: 'Marke' })!)
    await save()
    expect(await locateAsset(dir, id)).toBe(
      join(dir, 'medien/bilder/marke/marke_haupt_logo_01.png'),
    )

    data = h.execute(data, removeAsset(data, id)!)
    expect((await save()).trashed).toBe(1)
    expect(await locateAsset(dir, id)).toContain('_geloescht')

    data = h.undo(data)
    await save()
    expect(await pathExists(join(dir, 'medien/bilder/marke/marke_haupt_logo_01.png'))).toBe(true)
  })

  it('meldet fehlende Dateien, statt abzubrechen', async () => {
    const dir = await createProjectOnDisk(base, createProject({ name: 'Fehlt' }))
    const data = {
      project: createProject({ name: 'Fehlt' }),
      media: createMediaRegistry(),
      pages: [],
      colors: createColorFile(),
      flow: createFlowLayout(),
      variables: createVariableFile(),
      calendar: createCalendarFile(),
      nodes: [],
      rules: [],
      templates: [],
      styles: createStyleFile(),
      objectTypes: [],
      objects: [],
      characters: [],
      achievements: createAchievementFile(),
    }
    const ghost = addAsset(data, {
      id: 'ast_000000000000' as never,
      kind: 'image',
      category: 'x',
      name: 'weg',
      ext: 'jpg',
      originalName: 'weg.jpg',
      hash: 'h',
      bytes: 1,
      license: '',
      importedAt: '',
    }).apply(data)
    const result = await reconcileMedia(dir, ghost.media)
    expect(result.missing).toEqual(['ast_000000000000'])
  })
})
