import { createAchievementFile } from './achievements'
import { createStyleFile } from './styles'
import { createColorFile } from './colors'
import { createCalendarFile } from './calendar'
import { createVariableFile } from './variables'
import { createFlowLayout } from './flow'
import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import { BUILTIN_FONTS, fontStack, getElementType } from './elements'
import { createId } from './ids'
import { createMediaRegistry } from './media'
import { migrateFile } from './migrations'
import {
  addElements,
  addPage,
  deleteElements,
  deletePage,
  movePage,
  reorderIds,
  setElementOrder,
  updateElements,
  updatePage,
} from './page-commands'
import {
  createElement,
  createPage,
  pageAssetIds,
  pagesUsingAsset,
  uniqueName,
  validatePage,
} from './pages'
import { createProject, validateProject } from './project'
import type { ProjectData } from './project-data'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }
const empty = (): ProjectData => ({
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
})

describe('Seiten und Elemente anlegen', () => {
  it('erzeugt gültige Seiten mit Text und Bild', () => {
    const page = createPage('  Studio ', 'Stadt')
    const text = createElement('text', ctx, { name: 'Titel' })
    const image = createElement('image', ctx, {
      name: 'Foto',
      center: { x: 100, y: 100 },
      size: { width: 200, height: 100 },
    })
    page.elements.push(text, image)
    expect(page.name).toBe('Studio')
    expect(text.frame).toEqual({ x: 510, y: 460, width: 900, height: 160, rotation: 0 })
    expect(image.frame).toEqual({ x: 0, y: 50, width: 200, height: 100, rotation: 0 })
    expect(validatePage(page)).toEqual([])
  })

  it('findet Fehler in Elementen', () => {
    const page = createPage('A')
    const text = createElement('text', ctx, { name: 'T' })
    page.elements.push({ ...text, props: { ...text.props, color: 'rot' } })
    page.elements.push({ ...text, id: createId('element'), type: 'gibtsnicht' })
    expect(validatePage(page)).toEqual(['elements[0]', 'elements[1]'])
  })

  it('kennt die Medien einer Seite', () => {
    const page = createPage('A')
    const asset = createId('asset')
    const image = createElement('image', ctx, { name: 'Bild' })
    page.elements.push({ ...image, props: { ...image.props, assetId: asset } })
    expect(pageAssetIds(page)).toEqual([asset])
    expect(pagesUsingAsset([page, createPage('B')], asset).map((p) => p.name)).toEqual(['A'])
  })

  it('vergibt freie Namen', () => {
    expect(uniqueName('Seite', ['Seite', 'Seite 2'])).toBe('Seite 3')
    expect(uniqueName('Text', [])).toBe('Text')
  })

  it('liefert Schriften mit Ausweichschrift', () => {
    expect(BUILTIN_FONTS).toHaveLength(12)
    expect(fontStack('Lora')).toBe("'Lora', serif")
    expect(getElementType('image')?.labelKey).toBe('elements.image')
  })
})

describe('Seiten-Befehle', () => {
  it('anlegen, umbenennen, verschieben, löschen – alles rückgängig machbar', () => {
    const h = new CommandHistory<ProjectData>()
    const a = createPage('A')
    const b = createPage('B')
    let d = empty()
    d = h.execute(d, addPage(d, a))
    d = h.execute(d, addPage(d, b))
    d = h.execute(d, updatePage(d, b.id, { name: 'Studio', background: { color: '#000000' } })!)
    expect(d.pages[1]).toMatchObject({
      name: 'Studio',
      background: { color: '#000000', assetId: null },
    })
    d = h.execute(d, movePage(d, b.id, 0, 'Stadt')!)
    expect(d.pages.map((p) => [p.name, p.folder])).toEqual([
      ['Studio', 'Stadt'],
      ['A', ''],
    ])
    d = h.execute(d, deletePage(d, a.id)!)
    expect(d.pages).toHaveLength(1)
    for (let i = 0; i < 3; i++) d = h.undo(d)
    expect(d.pages.map((p) => p.name)).toEqual(['A', 'B'])
  })

  it('liefert keinen Befehl, wenn sich nichts ändert', () => {
    const a = createPage('A')
    const d = addPage(empty(), a).apply(empty())
    expect(updatePage(d, a.id, { name: 'A' })).toBeNull()
    expect(movePage(d, a.id, 0)).toBeNull()
  })
})

describe('Element-Befehle', () => {
  function setup() {
    const page = createPage('A')
    let d = empty()
    d = addPage(d, page).apply(d)
    const t1 = createElement('text', ctx, { name: 'T1' })
    const t2 = createElement('text', ctx, { name: 'T2' })
    const t3 = createElement('image', ctx, { name: 'B' })
    d = addElements(d, page.id, [t1, t2, t3])!.apply(d)
    return { d, page, t1, t2, t3 }
  }

  it('verschiebt mehrere Elemente in einem Schritt', () => {
    const { d, page, t1, t2 } = setup()
    const h = new CommandHistory<ProjectData>()
    let s = h.execute(
      d,
      updateElements(d, page.id, [
        { id: t1.id, change: { frame: { x: 10 } } },
        { id: t2.id, change: { frame: { y: 20 }, props: { text: { de: 'Hallo' } } } },
      ])!,
    )
    expect(s.pages[0]!.elements[0]!.frame.x).toBe(10)
    expect(s.pages[0]!.elements[1]!.props['text']).toEqual({ de: 'Hallo' })
    expect(s.pages[0]!.elements[1]!.props['fontSize']).toBe(64)
    s = h.undo(s)
    expect(s).toEqual(d)
  })

  it('begrenzt die Deckkraft und ignoriert Änderungen ohne Wirkung', () => {
    const { d, page, t1 } = setup()
    const s = updateElements(d, page.id, [{ id: t1.id, change: { opacity: 3 } }])
    expect(s).toBeNull() // Deckkraft war schon 1
  })

  it('löscht und stellt an der alten Stelle wieder her', () => {
    const { d, page, t2 } = setup()
    const cmd = deleteElements(d, page.id, [t2.id])!
    const after = cmd.apply(d)
    expect(after.pages[0]!.elements.map((e) => e.name)).toEqual(['T1', 'B'])
    expect(cmd.revert(after).pages[0]!.elements.map((e) => e.name)).toEqual(['T1', 'T2', 'B'])
  })

  it('ordnet Ebenen um', () => {
    const ids = ['a', 'b', 'c', 'd'] as never[]
    expect(reorderIds(ids, ['b' as never], 'front')).toEqual(['a', 'c', 'd', 'b'])
    expect(reorderIds(ids, ['c' as never], 'back')).toEqual(['c', 'a', 'b', 'd'])
    expect(reorderIds(ids, ['a' as never, 'b' as never], 'forward')).toEqual(['c', 'a', 'b', 'd'])
    expect(reorderIds(ids, ['d' as never], 'backward')).toEqual(['a', 'b', 'd', 'c'])
    const { d, page, t1, t2, t3 } = setup()
    const s = setElementOrder(d, page.id, [t3.id, t1.id, t2.id])!.apply(d)
    expect(s.pages[0]!.elements.map((e) => e.name)).toEqual(['B', 'T1', 'T2'])
  })
})

describe('Migration projekt.json 1 → 2', () => {
  it('ergänzt die Seitenreihenfolge', () => {
    const { pageOrder: _unused, ...old } = { ...createProject({ name: 'Alt' }), formatVersion: 1 }
    void _unused
    const result = migrateFile(old)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.migratedFrom).toBe(1)
    expect(result.data['pageOrder']).toEqual([])
    expect(validateProject(result.data)).toEqual([])
  })
})
