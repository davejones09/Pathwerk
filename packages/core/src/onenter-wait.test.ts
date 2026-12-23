import { describe, expect, it } from 'vitest'
import { continueWait, enterTarget, pageDeadEnd, setValueByName, startGame } from './flow'
import { createCharacter, createCharacterValue } from './characters'
import { gameEnvironment } from './variables'
import { createNode, type LogicNode } from './nodes'
import { createElement, createPage } from './pages'
import { emptyProjectData } from './project-defaults'
import { createProject } from './project'

function setup() {
  const data = emptyProjectData(createProject({ name: 'Test' }))
  const a = createPage('A')
  const b = createPage('B')
  const wait: LogicNode = createNode(data, 'wait', 'Warten')
  ;(wait.props as { seconds: string }).seconds = '1.5'
  wait.next['out'] = { kind: 'page', pageId: b.id }
  a.onEnter = { kind: 'node', nodeId: wait.id }
  return { data: { ...data, pages: [a, b], nodes: [wait] }, a, b, wait }
}

describe('Beim Betreten + Warten (Prüfstein)', () => {
  it('Startseite startet ihren Kasten, Warten hält an und geht danach weiter', () => {
    const { data, a, b, wait } = setup()
    const s = startGame(data, a.id)
    expect(s.pageId).toBe(a.id)
    expect(s.wait).toMatchObject({ nodeId: wait.id, ms: 1500 })
    const next = continueWait(data, s)
    expect(next.pageId).toBe(b.id)
    expect(next.wait).toBeUndefined()
  })

  it('Seitenwechsel beendet ein laufendes Warten', () => {
    const { data, a, b } = setup()
    const s = startGame(data, a.id)
    const moved = enterTarget(data, s, { kind: 'page', pageId: b.id })
    expect(moved.wait).toBeUndefined()
  })
})

describe('Sackgasse erkennen (Prüfstein)', () => {
  it('Seite ohne klickbares Element ist eine Sackgasse, mit Button nicht', () => {
    const { data, b } = setup()
    const s = { pageId: b.id, history: [], values: {}, messages: [] }
    expect(pageDeadEnd(data, s)).toBe(true)
    const btn = createElement(
      'button',
      { language: 'de', orientation: 'landscape' },
      { name: 'Weiter' },
    )
    b.elements.push(btn)
    expect(pageDeadEnd(data, s)).toBe(false)
    b.elements[0] = { ...btn, visibleIf: 'falsch' }
    expect(pageDeadEnd(data, s)).toBe(true)
  })
})

describe('Regler/Schalter/Eingabefeld auf Figuren-Werte (Prüfstein)', () => {
  it('setValueByName schreibt anna.sympathie und Figuren-Namen mit {…}', () => {
    const { data, a } = setup()
    const anna = createCharacter('anna', '{spielername}s Freundin', 'de')
    anna.values.push(createCharacterValue('sympathie'))
    const d = { ...data, characters: [anna] }
    const s = setValueByName(d, startGame(d, a.id), 'anna.sympathie', 7)
    expect(gameEnvironment(d, s.values).get('anna.sympathie')).toBe(7)
  })
})
