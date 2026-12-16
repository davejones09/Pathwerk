import { createAchievementFile } from './achievements'
import { MEDIA_MIGRATIONS, migrateFile } from './migrations'
import { FORMAT_VERSIONS } from './format'
import { createStyleFile } from './styles'
import { createColorFile } from './colors'
import { createCalendarFile } from './calendar'
import { createVariableFile } from './variables'
import { createFlowLayout } from './flow'
import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { createId } from './ids'
import {
  assignFile,
  buildFileName,
  createMediaRegistry,
  detectSourceKind,
  mediaFolders,
  keptSegments,
  videoFilterGraph,
  cutDuration,
  planAudio,
  planImage,
  planVideo,
  validateMediaRegistry,
  type MediaAsset,
} from './media'
import { createProject } from './project'
import {
  addAsset,
  addMediaFolder,
  moveAssetsToFolder,
  removeAsset,
  removeMediaFolder,
  renameMediaFolder,
  renameAsset,
  setAssetLicense,
  type ProjectData,
} from './project-data'

function asset(over: Partial<MediaAsset> = {}): Omit<MediaAsset, 'file'> {
  return {
    id: createId('asset'),
    kind: 'image',
    category: 'portrait',
    name: 'anna',
    ext: 'jpg',
    originalName: 'Anna.PNG',
    hash: Math.random().toString(36),
    bytes: 100,
    license: '',
    importedAt: '2026-12-15T10:00:00.000Z',
    ...over,
  }
}

describe('Benennung', () => {
  it('folgt dem Muster kategorie_name_01', () => {
    expect(buildFileName('portrait', 'anna', 1, 'jpg')).toBe('portrait_anna_01.jpg')
    expect(buildFileName('akt', 'akt_studio', 12, 'jpg')).toBe('akt_studio_12.jpg')
  })

  it('zählt hoch, wenn der Name schon vergeben ist (auch bei anderer Groß-/Kleinschreibung)', () => {
    const reg = createMediaRegistry()
    const first = assignFile(reg, asset())
    reg.assets.push(first)
    expect(first.file).toBe('medien/bilder/portrait/portrait_anna_01.jpg')
    expect(assignFile(reg, asset()).file).toBe('medien/bilder/portrait/portrait_anna_02.jpg')
  })

  it('legt Musik ohne Unterordner ab', () => {
    const music = assignFile(
      createMediaRegistry(),
      asset({ kind: 'music', category: 'musik', name: 'menue', ext: 'mp3' }),
    )
    expect(music.file).toBe('medien/musik/musik_menue_01.mp3')
  })

  it('erkennt Dateiarten an der Endung', () => {
    expect(detectSourceKind('Foto.JPG')).toBe('image')
    expect(detectSourceKind('klick.wav')).toBe('audio')
    expect(detectSourceKind('intro.mov')).toBe('video')
    expect(detectSourceKind('notiz.txt')).toBeNull()
  })
})

describe('Umwandlungs-Regeln', () => {
  it('macht aus PNG ohne Transparenz ein JPEG', () => {
    expect(
      planImage({
        format: 'png',
        width: 800,
        height: 600,
        hasTransparency: false,
        animated: false,
      }),
    ).toEqual({ action: 'convert', ext: 'jpg', resize: null })
  })
  it('lässt PNG mit Transparenz als PNG', () => {
    expect(
      planImage({ format: 'png', width: 800, height: 600, hasTransparency: true, animated: false }),
    ).toEqual({ action: 'copy', ext: 'png', resize: null })
  })
  it('verkleinert große Bilder auf höchstens 2560 px', () => {
    expect(
      planImage({
        format: 'jpeg',
        width: 6000,
        height: 4000,
        hasTransparency: false,
        animated: false,
      }),
    ).toEqual({ action: 'convert', ext: 'jpg', resize: { width: 2560, height: 1707 } })
  })
  it('kopiert kleine JPEGs unverändert', () => {
    expect(
      planImage({
        format: 'jpeg',
        width: 1920,
        height: 1080,
        hasTransparency: false,
        animated: false,
      }).action,
    ).toBe('copy')
  })
  it('wandelt Videos in MP4 mit H.264 um und verkleinert auf 1080p', () => {
    expect(
      planVideo({
        container: 'mov,mp4,m4a',
        videoCodec: 'h264',
        audioCodec: 'aac',
        width: 1280,
        height: 720,
      }),
    ).toEqual({ action: 'copy', resize: null })
    expect(
      planVideo({
        container: 'matroska,webm',
        videoCodec: 'vp9',
        audioCodec: 'opus',
        width: 3840,
        height: 2160,
      }),
    ).toEqual({ action: 'convert', resize: { width: 1920, height: 1080 } })
    expect(
      planVideo({
        container: 'mov,mp4',
        videoCodec: 'h264',
        audioCodec: 'aac',
        width: 1081,
        height: 1921,
      }).resize,
    ).toEqual({ width: 608, height: 1080 })
  })
  it('wandelt Ton in MP3 um', () => {
    expect(planAudio('mp3')).toBe('copy')
    expect(planAudio('pcm_s16le')).toBe('convert')
  })
})

describe('Medien-Befehle', () => {
  const start: ProjectData = {
    project: createProject({ name: 'X' }),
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

  it('Ordner (Etappe 5a): anlegen, Medien hineinziehen, umbenennen, leere entfernen', () => {
    const h = new CommandHistory<ProjectData>()
    const a = asset({ category: 'portrait' })
    const b = asset({ category: 'portrait', name: 'ben' })
    let d = h.execute(start, addAsset(start, a))
    d = h.execute(d, addAsset(d, b))
    d = h.execute(d, addMediaFolder(d, 'Hochzeit')!)
    expect(mediaFolders(d.media)).toEqual(['hochzeit', 'portrait'])
    expect(addMediaFolder(d, 'portrait')).toBeNull()
    d = h.execute(d, moveAssetsToFolder(d, [a.id, b.id], 'hochzeit')!)
    expect(d.media.assets.map((x) => x.file)).toEqual([
      'medien/bilder/hochzeit/hochzeit_anna_01.jpg',
      'medien/bilder/hochzeit/hochzeit_ben_01.jpg',
    ])
    expect(removeMediaFolder(d, 'hochzeit')).toBeNull()
    d = h.execute(d, renameMediaFolder(d, 'hochzeit', 'Feier')!)
    expect(mediaFolders(d.media)).toEqual(['feier'])
    expect(d.media.assets[0]!.file).toBe('medien/bilder/feier/feier_anna_01.jpg')
    d = h.undo(d)
    d = h.undo(d)
    expect(d.media.assets[0]!.category).toBe('portrait')
    expect(validateMediaRegistry(d.media)).toEqual([])
  })

  it('importieren, umbenennen, verschieben, löschen – alles rückgängig machbar', () => {
    const h = new CommandHistory<ProjectData>()
    const a = asset()
    let d = h.execute(start, addAsset(start, a))
    expect(d.media.assets[0]?.file).toBe('medien/bilder/portrait/portrait_anna_01.jpg')

    d = h.execute(d, renameAsset(d, a.id, { name: 'Anna Ölbild', category: 'Kunst' })!)
    expect(d.media.assets[0]?.file).toBe('medien/bilder/kunst/kunst_anna_oelbild_01.jpg')
    expect(h.undoLabelKey).toBe('commands.moveAsset')

    d = h.execute(d, setAssetLicense(d, a.id, ' CC0 ')!)
    expect(d.media.assets[0]?.license).toBe('CC0')

    d = h.execute(d, removeAsset(d, a.id)!)
    expect(d.media.assets).toEqual([])

    d = h.undo(h.undo(h.undo(d)))
    expect(d.media.assets[0]?.file).toBe('medien/bilder/portrait/portrait_anna_01.jpg')
    d = h.undo(d)
    expect(d.media.assets).toEqual([])
  })

  it('macht aus einem Sound Musik (anderer Ordner), aber nie aus einem Bild', () => {
    const sound = asset({ kind: 'sound', category: 'menue', name: 'thema', ext: 'mp3' })
    const d = addAsset(start, sound).apply(start)
    const music = renameAsset(d, sound.id, { kind: 'music' })!.apply(d)
    expect(music.media.assets[0]?.file).toBe('medien/musik/menue_thema_01.mp3')
    const image = asset()
    const d2 = addAsset(start, image).apply(start)
    expect(renameAsset(d2, image.id, { kind: 'music' })).toBeNull()
  })

  it('liefert keinen Befehl, wenn sich nichts ändert', () => {
    const a = asset()
    const d = addAsset(start, a).apply(start)
    expect(renameAsset(d, a.id, { name: 'anna' })).toBeNull()
    expect(removeAsset(d, createId('asset'))).toBeNull()
  })
})

describe('validateMediaRegistry', () => {
  it('Migration 1 → 2 ergänzt die Ordnerliste', () => {
    const result = migrateFile(
      { formatVersion: 1, assets: [] },
      MEDIA_MIGRATIONS,
      FORMAT_VERSIONS.media,
    )
    expect(result.ok && validateMediaRegistry(result.data)).toEqual([])
  })

  it('akzeptiert gültige Register und lehnt gefährliche Pfade ab', () => {
    const reg = createMediaRegistry()
    reg.assets.push(assignFile(reg, asset()))
    expect(validateMediaRegistry(reg)).toEqual([])
    const bad = { ...reg, assets: [{ ...reg.assets[0], file: 'medien/../../etc/passwd' }] }
    expect(validateMediaRegistry(bad)).toEqual(['assets[0]'])
  })
})

describe('Video schneiden (Etappe 5d)', () => {
  it('Anfang/Ende kürzen und Stücke herausschneiden', () => {
    const keep = keptSegments(60_000, 2_000, 50_000, [
      { from: 10_000, to: 20_000 },
      { from: 15_000, to: 25_000 },
      { from: 49_950, to: 70_000 },
    ])
    expect(keep).toEqual([
      { from: 2_000, to: 10_000 },
      { from: 25_000, to: 49_950 },
    ])
    expect(cutDuration({ keep, mute: false, volume: 100 })).toBe(32_950)
  })

  it('Filter mit Schnitt, Ton-Lautstärke, Stabilisieren und Skalieren', () => {
    const { graph, audio } = videoFilterGraph({
      cut: {
        keep: [
          { from: 0, to: 1000 },
          { from: 2000, to: 3500 },
        ],
        mute: false,
        volume: 50,
      },
      hasAudio: true,
      stabilize: true,
      scale: 'scale=1280:720',
    })
    expect(audio).toBe(true)
    expect(graph).toContain('[0:v]trim=start=2.000:end=3.500,setpts=PTS-STARTPTS[v1]')
    expect(graph).toContain('[v0][a0][v1][a1]concat=n=2:v=1:a=1[vc][ac]')
    expect(graph).toContain('[vc]deshake,scale=1280:720[vout]')
    expect(graph).toContain('[ac]volume=0.50[aout]')
    const muted = videoFilterGraph({
      cut: { keep: [{ from: 0, to: 1000 }], mute: true, volume: 100 },
      hasAudio: true,
      stabilize: false,
      scale: 'scale=640:360',
    })
    expect(muted.audio).toBe(false)
    expect(muted.graph).toBe(
      '[0:v]trim=start=0.000:end=1.000,setpts=PTS-STARTPTS[v0];[v0]concat=n=1:v=1:a=0[vc];[vc]scale=640:360[vout]',
    )
  })
})
