import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { createElement, createPage, validatePage } from './pages'
import { addElements, addPage, updateElements } from './page-commands'
import { followButton, setButtonTarget, startGame } from './flow'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { createId, type Id } from './ids'
import { MUSIC_KEY, enterPageMusic, playMusic, readMusic, stopMusic } from './music'
import { PAGE_MIGRATIONS, migrateFile } from './migrations'
import { FORMAT_VERSIONS } from './format'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }
const a = createId('asset')
const b = createId('asset')
const setting = (tracks: Id[]) => ({ tracks, shuffle: false, loop: true, fade: 500 })

describe('Musik (Etappe 5b)', () => {
  it('gleiche Playlist läuft weiter, andere beginnt neu, Stopp blendet aus', () => {
    let v = playMusic({}, setting([a]))
    expect(readMusic(v)).toMatchObject({ tracks: [a], seq: 1 })
    v = playMusic(v, setting([a]))
    expect(readMusic(v)!.seq).toBe(1)
    v = playMusic(v, setting([a]), true)
    expect(readMusic(v)!.seq).toBe(2)
    v = playMusic(v, setting([b]))
    expect(readMusic(v)).toMatchObject({ tracks: [b], seq: 3 })
    v = stopMusic(v, 2000)
    expect(readMusic(v)).toMatchObject({ tracks: [], fade: 2000, seq: 4 })
    expect(stopMusic(v, 100)).toBe(v)
  })

  it('Seiten: weiterlaufen, abspielen, anhalten', () => {
    const keep = createPage('A')
    const play = { ...createPage('B'), music: { mode: 'play' as const, ...setting([a]) } }
    const stop = { ...createPage('C'), music: { mode: 'stop' as const, ...setting([]) } }
    let v = enterPageMusic({}, play)
    expect(enterPageMusic(v, keep)).toBe(v)
    v = enterPageMusic(v, stop)
    expect(readMusic(v)!.tracks).toEqual([])
    expect(validatePage(play)).toEqual([])
  })

  it('im Spiel: Startseite und Button-Wechsel setzen die Musik, Aktion „Musik“ startet sie', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'M' }))
    const menu = { ...createPage('Menü'), music: { mode: 'play' as const, ...setting([a]) } }
    const studio = { ...createPage('Studio'), music: { mode: 'stop' as const, ...setting([]) } }
    d = h.execute(d, addPage(d, menu))
    d = h.execute(d, addPage(d, studio))
    const btn = createElement('button', ctx, { name: 'Los' })
    d = h.execute(d, addElements(d, menu.id, [btn])!)
    d = h.execute(d, setButtonTarget(d, menu.id, btn.id, studio.id)!)
    let g = startGame(d)
    expect(readMusic(g.values)!.tracks).toEqual([a])
    g = followButton(d, g, d.pages[0]!.elements[0]!)
    expect(g.pageId).toBe(studio.id)
    expect(readMusic(g.values)!.tracks).toEqual([])

    // Aktion „Musik“ am Button: Playlist b statt Seitenwechsel-Stille
    d = h.execute(
      d,
      updateElements(d, menu.id, [
        {
          id: btn.id,
          change: {
            props: {
              target: null,
              actions: [{ type: 'music', op: 'play', restart: false, ...setting([b]) }],
            },
          },
        },
      ])!,
    )
    g = followButton(d, startGame(d), d.pages[0]!.elements[0]!)
    expect(readMusic(g.values)!.tracks).toEqual([b])
    expect(g.values[MUSIC_KEY]).toBeTypeOf('string')
  })

  it('Migration 8 → 9: Musik läuft weiter', () => {
    const old = JSON.parse(JSON.stringify(createPage('Alt'))) as Record<string, unknown>
    delete old['music']
    const result = migrateFile({ ...old, formatVersion: 8 }, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(result.ok && validatePage(result.data)).toEqual([])
  })
})
