import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { getElementType, type FormulaMapper } from './elements'
import { createId } from './ids'
import { createImageLevel, levelFor, type LevelImageProps } from './levels'
import { createElement } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, gameEnvironment, initialValues } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Bild mit Stufen (Etappe 6d)', () => {
  it('wählt die höchste erreichte Stufe, ohne Formel die erste mit Bildern', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'S' }))
    const q = createVariable('qualitaet', 'number', 75)
    d = h.execute(d, addVariable(d, q))
    const el = createElement('levelImage', ctx, { name: 'Foto' })
    const img = () => createId('asset')
    const levels = [
      { ...createImageLevel(1, 0), assetIds: [img()] },
      { ...createImageLevel(2, 90), assetIds: [img(), img()] },
      { ...createImageLevel(3, 40), assetIds: [img()] },
      { ...createImageLevel(4, 70), assetIds: [] }, // ohne Bilder → zählt nicht
    ]
    const p: LevelImageProps = {
      ...(el.props as unknown as LevelImageProps),
      levels,
      level: 'qualitaet',
    }
    expect(getElementType('levelImage')!.validateProps(p)).toEqual([])
    const env = (v: number) =>
      gameEnvironment(d, { ...initialValues(d.variables.variables), [q.id]: v })
    expect(levelFor(p, env(75))!.id).toBe(levels[2]!.id)
    expect(levelFor(p, env(95))!.id).toBe(levels[1]!.id)
    expect(levelFor(p, env(-5))!.id).toBe(levels[0]!.id)
    expect(levelFor({ ...p, level: '' }, env(95))!.id).toBe(levels[0]!.id)
    expect(levelFor({ ...p, levels: [] }, env(95))).toBeUndefined()
    // Alle Bilder zählen als benutzte Medien
    expect(getElementType('levelImage')!.assetIds(p as never)).toHaveLength(4)
    // Formel wird beim Umbenennen mitgeändert
    const map: FormulaMapper = (src) => src.replace('qualitaet', 'q')
    const mapped = getElementType('levelImage')!.mapFormulas!(
      p as never,
      map,
    ) as unknown as LevelImageProps
    expect(mapped.level).toBe('q')
  })
})
