import { describe, expect, it } from 'vitest'
import {
  addColorLibrary,
  addColorTo,
  alphaOf,
  baseColor,
  changeColorLibrary,
  createColorLibrary,
  pushRecentColor,
  removeColorFrom,
  validateColorFile,
  withAlpha,
} from './colors'
import { CommandHistory } from './commands'
import type { PageElement } from './elements'
import { FORMAT_VERSIONS } from './format'
import {
  checkFlow,
  createFlowLayout,
  followButton,
  goBack,
  layoutPositions,
  moveFlowNodes,
  setButtonTarget,
  startGame,
} from './flow'
import { createId } from './ids'
import { PAGE_MIGRATIONS, migrateFile } from './migrations'
import { addElements, addPage, updatePage } from './page-commands'
import { MAX_PAGE_HEIGHT, createElement, createPage, pageSize, validatePage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Farben', () => {
  it('trennt Farbe und Deckkraft', () => {
    expect(withAlpha('#c25a12', 0.5)).toBe('#c25a1280')
    expect(withAlpha('#C25A12cc', 1)).toBe('#c25a12')
    expect(alphaOf('#c25a1280')).toBe(0.5)
    expect(alphaOf('#c25a12')).toBe(1)
    expect(baseColor('#c25a1280')).toBe('#c25a12')
  })

  it('merkt sich die 10 zuletzt benutzten Farben ohne Doppelte', () => {
    let list: string[] = []
    for (let i = 0; i < 12; i++) list = pushRecentColor(list, `#0000${String(i).padStart(2, '0')}`)
    expect(list).toHaveLength(10)
    expect(list[0]).toBe('#000011')
    list = pushRecentColor(list, '#000005')
    expect(list[0]).toBe('#000005')
    expect(list.filter((c) => c === '#000005')).toHaveLength(1)
    expect(pushRecentColor(list, 'rot')).toEqual(list)
  })

  it('verwaltet Bibliotheken rückgängig machbar', () => {
    const h = new CommandHistory<ProjectData>()
    const lib = createColorLibrary('Auslöser')
    let d = emptyProjectData(createProject({ name: 'X' }))
    d = h.execute(d, addColorLibrary(d, lib)!)
    d = h.execute(
      d,
      changeColorLibrary(d, lib.id, (l) => addColorTo(l, '#C25A12', 'Orange'))!,
    )
    expect(d.colors.libraries[0]?.colors[0]).toMatchObject({ name: 'Orange', value: '#c25a12' })
    // doppelte Farbe wird nicht noch einmal aufgenommen → kein Befehl
    expect(changeColorLibrary(d, lib.id, (l) => addColorTo(l, '#c25a12'))).toBeNull()
    const colorId = d.colors.libraries[0]!.colors[0]!.id
    d = h.execute(
      d,
      changeColorLibrary(d, lib.id, (l) => removeColorFrom(l, colorId))!,
    )
    expect(d.colors.libraries[0]?.colors).toEqual([])
    d = h.undo(h.undo(d))
    expect(d.colors.libraries[0]?.colors).toEqual([])
    expect(validateColorFile(d.colors)).toEqual([])
  })
})

/** Kleine Geschichte: Start → (Weiter) → Studio → (Zurück) → Start; „Verloren“ ist nicht erreichbar. */
function story() {
  let d = emptyProjectData(createProject({ name: 'Geschichte' }))
  const start = createPage('Start')
  const studio = createPage('Studio')
  const lost = createPage('Verloren')
  for (const p of [start, studio, lost]) d = addPage(d, p).apply(d)
  const next = createElement('button', ctx, { name: 'Weiter' })
  const back = createElement('button', ctx, { name: 'Zurück' })
  const open = createElement('button', ctx, { name: 'Offen' })
  d = addElements(d, start.id, [next, open])!.apply(d)
  d = addElements(d, studio.id, [back])!.apply(d)
  d = setButtonTarget(d, start.id, next.id, studio.id)!.apply(d)
  d = setButtonTarget(d, studio.id, back.id, start.id)!.apply(d)
  expect(d.project.startPageId).toBe(start.id) // erste Seite wurde automatisch Startseite
  const el = (pageIndex: number, id: string) =>
    d.pages[pageIndex]!.elements.find((e) => e.id === id) as PageElement
  return { d, start, studio, lost, next, back, open, el }
}

describe('Spielablauf', () => {
  it('startet auf der Startseite und folgt Buttons', () => {
    const { d, start, studio, next, back, el } = story()
    let s = startGame(d)
    expect(s.pageId).toBe(start.id)
    s = followButton(d, s, el(0, next.id))
    expect(s).toEqual({
      pageId: studio.id,
      history: [start.id],
      values: { [`$visit.${start.id}`]: 1, [`$visit.${studio.id}`]: 1 },
      messages: [],
    })
    s = followButton(d, s, el(1, back.id))
    expect(s.pageId).toBe(start.id)
    s = goBack(s)
    expect(s.pageId).toBe(studio.id)
  })

  it('bleibt bei Buttons ohne Ziel stehen und kann ab jeder Seite starten', () => {
    const { d, start, studio, open, el } = story()
    const s = startGame(d)
    expect(followButton(d, s, el(0, open.id))).toBe(s)
    expect(startGame(d, studio.id).pageId).toBe(studio.id)
    expect(goBack(startGame(d)).pageId).toBe(start.id)
  })

  it('nimmt die erste Seite, wenn keine Startseite festgelegt ist', () => {
    const { d, start } = story()
    const noStart = { ...d, project: { ...d.project, startPageId: null } }
    expect(startGame(noStart).pageId).toBe(start.id)
  })
})

describe('Prüfung', () => {
  it('findet Buttons ohne Ziel und unerreichbare Seiten', () => {
    const { d, start, lost, open } = story()
    expect(checkFlow(d)).toEqual([
      { kind: 'buttonWithoutTarget', pageId: start.id, elementId: open.id },
      { kind: 'unreachablePage', pageId: lost.id },
    ])
  })
  it('meldet fehlende Startseite, gelöschte Ziele und leere Projekte', () => {
    const { d, studio, back } = story()
    const broken = {
      ...d,
      project: { ...d.project, startPageId: null },
      pages: d.pages.filter((p) => p.id !== d.pages[0]!.id),
    }
    const issues = checkFlow(broken)
    expect(issues).toContainEqual({ kind: 'noStartPage' })
    expect(issues).toContainEqual({ kind: 'targetMissing', pageId: studio.id, elementId: back.id })
    expect(checkFlow({ ...d, pages: [] })).toEqual([{ kind: 'noPages' }])
  })
})

describe('Ablauf-Ansicht', () => {
  it('verteilt Seiten ohne Position automatisch und überschneidungsfrei', () => {
    const pages = [createPage('A'), createPage('B'), createPage('C')]
    const layout = { ...createFlowLayout(), positions: { [pages[1]!.id]: { x: 300, y: 0 } } }
    const pos = layoutPositions(pages, layout)
    expect(pos[pages[1]!.id]).toEqual({ x: 300, y: 0 })
    const all = Object.values(pos).map((p) => `${p.x},${p.y}`)
    expect(new Set(all).size).toBe(3)
  })
  it('verschiebt Knoten in einem Schritt', () => {
    const { d, start } = story()
    const cmd = moveFlowNodes(d, [
      { id: start.id, position: { x: 10.4, y: 20.6 } },
      { id: 'start', position: { x: -200, y: 0 } },
    ])!
    const after = cmd.apply(d)
    expect(after.flow.positions[start.id]).toEqual({ x: 10, y: 21 })
    expect(after.flow.start).toEqual({ x: -200, y: 0 })
    expect(cmd.revert(after).flow).toEqual(d.flow)
  })
})

describe('Migration Seiten 2 → 3', () => {
  it('ergänzt bei Buttons ein leeres Ziel', () => {
    const page = createPage('Alt')
    const button = createElement('button', ctx, { name: 'B' })
    const { target: _t, ...oldProps } = button.props as Record<string, unknown>
    void _t
    const old = {
      ...page,
      formatVersion: 2,
      elements: [{ ...button, props: oldProps }, createElement('text', ctx, { name: 'T' })],
    }
    const result = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(validatePage(result.data)).toEqual([])
    expect(
      (result.data['elements'] as { props: { target?: unknown } }[])[0]!.props.target,
    ).toBeNull()
  })
  it('lehnt kaputte Ziele ab', () => {
    const page = createPage('A')
    const button = createElement('button', ctx, { name: 'B' })
    page.elements.push({
      ...button,
      props: { ...button.props, target: { kind: 'page', pageId: createId('asset') } },
    })
    expect(validatePage(page)).toEqual(['elements[0]'])
  })
})

describe('Startseite automatisch', () => {
  it('die erste Seite wird Startseite, Rückgängig nimmt das zurück', () => {
    let d = emptyProjectData(createProject({ name: 'T' }))
    const first = createPage('Eins')
    const cmd1 = addPage(d, first)
    d = cmd1.apply(d)
    expect(d.project.startPageId).toBe(first.id)
    const cmd2 = addPage(d, createPage('Zwei'))
    d = cmd2.apply(d)
    expect(d.project.startPageId).toBe(first.id)
    d = cmd1.revert(cmd2.revert(d))
    expect(d.project.startPageId).toBeNull()
    expect(d.pages).toHaveLength(0)
  })
})

describe('Lange Seiten und mitwachsende Texte', () => {
  it('Migration 3 → 4: Seitenhöhe leer, Texte wachsen mit', () => {
    const page = createPage('Alt')
    const text = createElement('text', ctx, { name: 'T' })
    const { autoHeight: _a, ...oldProps } = text.props as Record<string, unknown>
    void _a
    const { height: _h, ...oldPage } = page
    void _h
    const old = { ...oldPage, formatVersion: 3, elements: [{ ...text, props: oldProps }] }
    const result = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(validatePage(result.data)).toEqual([])
    expect(result.data['height']).toBeNull()
    expect(
      (result.data['elements'] as { props: { autoHeight?: unknown } }[])[0]!.props.autoHeight,
    ).toBe(true)
  })

  it('pageSize: nie kürzer als ein Bildschirm, ungültige Höhen werden abgelehnt', () => {
    expect(pageSize(createPage('A'), 'landscape')).toEqual({ width: 1920, height: 1080 })
    expect(pageSize({ height: 3000 }, 'landscape')).toEqual({ width: 1920, height: 3000 })
    expect(pageSize({ height: 500 }, 'portrait')).toEqual({ width: 1080, height: 1920 })
    expect(validatePage({ ...createPage('A'), height: MAX_PAGE_HEIGHT + 1 })).toEqual(['height'])
  })

  it('Seitenhöhe ändern ist ein Befehl', () => {
    let d = emptyProjectData(createProject({ name: 'T' }))
    const page = createPage('Lang')
    d = addPage(d, page).apply(d)
    const cmd = updatePage(d, page.id, { height: 3240 })!
    const after = cmd.apply(d)
    expect(after.pages[0]!.height).toBe(3240)
    expect(cmd.revert(after).pages[0]!.height).toBeNull()
  })

  it('amend hängt eine Folge-Änderung an den letzten Schritt an', () => {
    const history = new CommandHistory<number>()
    const add = (n: number) => ({
      labelKey: `+${n}`,
      apply: (s: number) => s + n,
      revert: (s: number) => s - n,
    })
    let s = history.execute(0, add(1))
    s = history.amend(s, add(10))
    expect(s).toBe(11)
    expect(history.undoLabelKey).toBe('+1')
    s = history.undo(s)
    expect(s).toBe(0)
    expect(history.canUndo).toBe(false)
    s = history.redo(s)
    expect(s).toBe(11)
    // Ohne vorherigen Schritt wird die Änderung ein eigener Schritt
    const empty = new CommandHistory<number>()
    expect(empty.amend(5, add(2))).toBe(7)
    expect(empty.canUndo).toBe(true)
  })
})

describe('Migration Seiten 4 → 5', () => {
  it('ergänzt Sichtbar-wenn und Button-Bedingung/Aktionen', () => {
    const page = createPage('Alt')
    const button = createElement('button', ctx, { name: 'B' })
    const {
      enabledIf: _e,
      whenDisabled: _w,
      disabledHint: _h,
      actions: _a,
      ...oldProps
    } = button.props as Record<string, unknown>
    void [_e, _w, _h, _a]
    const { visibleIf: _v, ...oldButton } = button
    void _v
    const old = { ...page, formatVersion: 4, elements: [{ ...oldButton, props: oldProps }] }
    const result = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(validatePage(result.data)).toEqual([])
    const el = (result.data['elements'] as Record<string, unknown>[])[0]!
    expect(el['visibleIf']).toBe('')
    expect(el['props']).toMatchObject({ enabledIf: '', whenDisabled: 'grey', actions: [] })
  })
})
