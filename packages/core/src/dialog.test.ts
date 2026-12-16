import { describe, expect, it } from 'vitest'
import { CommandHistory } from './commands'
import {
  addCharacter,
  characterKeyProblem,
  createCharacter,
  createCharacterValue,
  createPortrait,
  updateCharacter,
  validateCharacter,
} from './characters'
import { createDialogAnswer, createDialogLine, shownDialog, type DialogNodeProps } from './dialog'
import { answerDialog, followButton, startGame } from './flow'
import { createId } from './ids'
import { addNode, createNode, setNodeOutput } from './nodes'
import { createElement, createPage } from './pages'
import { addElements, addPage } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, gameEnvironment } from './variables'
import { evaluateValue } from './formula'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function setup() {
  const h = new CommandHistory<ProjectData>()
  let d = emptyProjectData(createProject({ name: 'Dialog' }))
  const run = (c: Parameters<typeof h.execute>[1] | null) => (d = h.execute(d, c!))
  run(addVariable(d, createVariable('geld', 'number', 50)))
  const anna = createCharacter('anna', 'Anna', 'de')
  const froh = { ...createPortrait('froh'), assetId: createId('asset') }
  anna.portraits = [{ ...anna.portraits[0]!, assetId: createId('asset') }, froh]
  const sym = { ...createCharacterValue('sympathie'), initial: 10 }
  anna.values = [sym]
  run(addCharacter(d, anna))
  const studio = createPage('Studio')
  const gut = createPage('Gut')
  run(addPage(d, studio))
  run(addPage(d, gut))
  return {
    run,
    anna,
    froh,
    studio,
    gut,
    get d() {
      return d
    },
  }
}

describe('Figuren & Dialoge (Etappe 6e)', () => {
  it('Figur: gültig, Werte in Formeln lesen und ändern, Kurzname umbenennen', () => {
    const s = setup()
    expect(validateCharacter(s.d.characters[0])).toEqual([])
    expect(characterKeyProblem(s.d, 'anna')).toBe('taken')
    expect(characterKeyProblem(s.d, 'geld')).toBe('taken')
    expect(characterKeyProblem(s.d, 'bob')).toBeNull()
    const btn = createElement('button', ctx, { name: 'Lob' })
    btn.props = { ...btn.props, actions: [{ type: 'change', formula: 'anna.sympathie += 5' }] }
    const txt = createElement('text', ctx, { name: 'T' })
    txt.props = { ...txt.props, text: { de: '{anna.name}: {anna.sympathie}' } }
    s.run(addElements(s.d, s.studio.id, [btn, txt]))
    let state = startGame(s.d)
    expect(evaluateValue('anna.sympathie', gameEnvironment(s.d, state.values))).toBe(10)
    state = followButton(s.d, state, s.d.pages[0]!.elements[0]!)
    expect(evaluateValue('anna.sympathie', gameEnvironment(s.d, state.values))).toBe(15)
    expect(evaluateValue('anna.name', gameEnvironment(s.d, state.values))).toBe('Anna')
    // Kurzname und Wert umbenennen schreibt Formeln um
    s.run(updateCharacter(s.d, s.anna.id, { key: 'kundin' }))
    s.run(
      updateCharacter(s.d, s.anna.id, {
        values: [{ ...s.d.characters[0]!.values[0]!, name: 'laune' }],
      }),
    )
    const el = s.d.pages[0]!.elements
    expect((el[0]!.props['actions'] as { formula: string }[])[0]!.formula).toBe('kundin.laune += 5')
    expect((el[1]!.props['text'] as { de: string }).de).toBe('{kundin.name}: {kundin.laune}')
  })

  it('Dialog-Kasten hält an, zeigt Zeilen und passende Antworten, Antwort führt weiter', () => {
    const s = setup()
    const node = createNode(s.d, 'dialog', 'Anna fragt')
    const line1 = {
      ...createDialogLine(s.anna.id),
      mood: 'froh',
      text: { de: 'Hallo! Du hast {geld} €.' },
    }
    const line2 = { ...createDialogLine(null), text: { de: 'Sie wartet.' } }
    const ja = { ...createDialogAnswer(), text: { de: 'Gerne' } }
    const teuer = {
      ...createDialogAnswer(),
      text: { de: 'Ich zahle 100' },
      condition: 'geld >= 100',
    }
    node.props = { lines: [line1, line2], answers: [ja, teuer] } satisfies DialogNodeProps
    s.run(addNode(s.d, node, { x: 0, y: 0 }))
    s.run(setNodeOutput(s.d, node.id, ja.id, { kind: 'page', pageId: s.gut.id }))
    const btn = createElement('button', ctx, { name: 'Ansprechen' })
    btn.props = { ...btn.props, target: { kind: 'node', nodeId: node.id } }
    s.run(addElements(s.d, s.studio.id, [btn]))

    let state = startGame(s.d)
    state = followButton(s.d, state, s.d.pages[0]!.elements[0]!)
    expect(state.dialog).toEqual({ nodeId: node.id })
    expect(state.pageId).toBe(s.studio.id)
    const shown = shownDialog(s.d, state.values, state.dialog!.nodeId, 'de', 'de')!
    expect(shown.lines[0]).toMatchObject({
      name: 'Anna',
      text: 'Hallo! Du hast 50 €.',
      portraitAssetId: s.froh.assetId,
    })
    expect(shown.lines[1]!.name).toBe('')
    expect(shown.answers.map((a) => a.text)).toEqual(['Gerne']) // 100 € fehlen
    state = answerDialog(s.d, state, ja.id)
    expect(state.dialog).toBeUndefined()
    expect(state.pageId).toBe(s.gut.id)
  })

  it('Dialog ohne Antworten geht über „Weiter“; ohne Verbindung bleibt man auf der Seite', () => {
    const s = setup()
    const node = createNode(s.d, 'dialog', 'Hinweis')
    s.run(addNode(s.d, node, { x: 0, y: 0 }))
    const btn = createElement('button', ctx, { name: 'B' })
    btn.props = { ...btn.props, target: { kind: 'node', nodeId: node.id } }
    s.run(addElements(s.d, s.studio.id, [btn]))
    let state = followButton(s.d, startGame(s.d), s.d.pages[0]!.elements[0]!)
    expect(state.dialog?.nodeId).toBe(node.id)
    state = answerDialog(s.d, state, null)
    expect(state.dialog).toBeUndefined()
    expect(state.pageId).toBe(s.studio.id)
  })
})
