import { describe, expect, it } from 'vitest'
import './index'
import { CommandHistory } from './commands'
import { createButtonCondition, type ButtonProps, type PageElement } from './elements'
import { followButton, isButtonEnabled, startGame, type GameState } from './flow'
import { FORMAT_VERSIONS } from './format'
import { PAGE_MIGRATIONS, migrateFile } from './migrations'
import { addElements, addPage } from './page-commands'
import { createElement, createPage, validatePage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, gameEnvironment, updateVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Mehrere Klick-Bedingungen am Button', () => {
  function setup() {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'B' }))
    const p = createPage('Laden')
    d = h.execute(d, addPage(d, p))
    const geld = createVariable('geld', 'number', 100)
    const ruf = createVariable('ruf', 'number', 0)
    d = h.execute(d, addVariable(d, geld))
    d = h.execute(d, addVariable(d, ruf))
    const btn = createElement('button', ctx, {
      name: 'Kaufen',
    }) as unknown as PageElement<ButtonProps>
    btn.props = {
      ...btn.props,
      enabledIf: 'geld >= 50',
      disabledHint: { de: 'Zu wenig Geld' },
      moreConditions: [
        { ...createButtonCondition(), condition: 'ruf >= 10', hint: { de: 'Ruf zu niedrig' } },
      ],
      actions: [{ type: 'change', formula: 'geld -= 50' }],
    }
    d = h.execute(d, addElements(d, p.id, [btn as unknown as PageElement])!)
    return { h, d, geld, ruf }
  }

  it('erste nicht erfüllte Bedingung bestimmt den Hinweis', () => {
    const { d, ruf, geld } = setup()
    const btn = d.pages[0]!.elements[0]!
    expect(validatePage(d.pages[0]!)).toEqual([])
    let s = startGame(d)
    // Geld reicht, Ruf nicht → Hinweis der zweiten Bedingung
    expect(isButtonEnabled(btn, gameEnvironment(d, s.values))).toBe(false)
    s = followButton(d, s, btn)
    expect(s.messages).toEqual(['Ruf zu niedrig'])
    // Beides fehlt → Hinweis der ersten
    let t: GameState = { ...s, messages: [], values: { ...s.values, [geld.id]: 0 } }
    t = followButton(d, t, btn)
    expect(t.messages).toEqual(['Zu wenig Geld'])
    // Beides stimmt → Aktion läuft
    let u: GameState = { ...s, messages: [], values: { ...s.values, [ruf.id]: 20 } }
    u = followButton(d, u, btn)
    expect(u.messages).toEqual([])
    expect(u.values[geld.id]).toBe(50)
  })

  it('Umbenennen ändert weitere Bedingungen, alte Seiten bekommen eine leere Liste', () => {
    const { h, d: d0, ruf } = setup()
    const d = h.execute(d0, updateVariable(d0, ruf.id, { name: 'ansehen' })!)
    const p = d.pages[0]!.elements[0]!.props as unknown as ButtonProps
    expect(p.moreConditions[0]!.condition).toBe('ansehen >= 10')

    const old = JSON.parse(JSON.stringify(d.pages[0])) as Record<string, unknown> & {
      elements: { props: Record<string, unknown> }[]
    }
    delete old.elements[0]!.props['moreConditions']
    old['formatVersion'] = 19
    const r = migrateFile(old, PAGE_MIGRATIONS, FORMAT_VERSIONS.page)
    if (!r.ok) throw new Error('Migration fehlgeschlagen')
    expect(validatePage(r.data)).toEqual([])
    const m = (r.data as unknown as { elements: { props: ButtonProps }[] }).elements[0]!
    expect(m.props.moreConditions).toEqual([])
  })
})
