import { describe, expect, it } from 'vitest'
import { localized } from './i18n'
import { addElements, addPage } from './page-commands'
import { createElement, createPage } from './pages'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { startGame } from './flow'
import { renderTemplate } from './formula'
import {
  addVariable,
  applyAction,
  coerceValue,
  createVariable,
  fitValue,
  gameEnvironment,
  listProjectFormulas,
  removeVariable,
  updateVariable,
  validateVariableFile,
  variableNameProblem,
} from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function setup() {
  let d: ProjectData = emptyProjectData(createProject({ name: 'Werte' }))
  const geld = { ...createVariable('geld', 'number', 1000), min: 0, max: 99999 }
  const ruf = { ...createVariable('ruf', 'number', 10), min: 0, max: 100 }
  d = addVariable(d, geld).apply(d)
  d = addVariable(d, ruf).apply(d)
  const page = createPage('Studio')
  d = addPage(d, page).apply(d)
  const text = createElement('text', ctx, { name: 'Konto' })
  text.props = { ...text.props, text: { de: 'Konto: {geld} €', en: 'Account: {geld} €' } }
  const button = createElement('button', ctx, { name: 'Kaufen' })
  button.props = { ...button.props, label: localized('Kaufen ({geld:0})') }
  d = addElements(d, page.id, [text, button])!.apply(d)
  return { d, geld, ruf, page, text }
}

describe('Variablen', () => {
  it('Werte passend machen: Art und Grenzen', () => {
    expect(coerceValue('12,5', 'number')).toBe(12.5)
    expect(coerceValue(0, 'bool')).toBe(false)
    expect(coerceValue('Blitz', 'list')).toEqual(['Blitz'])
    expect(coerceValue(['a', 'b'], 'text')).toBe('a, b')
    expect(fitValue({ type: 'number', min: 0, max: 100 }, 140)).toBe(100)
    expect(fitValue({ type: 'number', min: 0, max: 100 }, -5)).toBe(0)
  })

  it('Namen prüfen', () => {
    const { d, geld } = setup()
    const vars = d.variables.variables
    expect(variableNameProblem('Geld', vars)).toBe('taken')
    expect(variableNameProblem('geld', vars, geld.id)).toBeNull()
    expect(variableNameProblem('2x', vars)).toBe('invalid')
    expect(variableNameProblem(' ', vars)).toBe('empty')
    expect(variableNameProblem('tag', vars, null, ['tag'])).toBe('reserved')
    expect(validateVariableFile(d.variables)).toEqual([])
  })

  it('Umbenennen ändert alle Formeln – Rückgängig stellt sie wieder her', () => {
    const { d, geld, page } = setup()
    const cmd = updateVariable(d, geld.id, { name: 'konto' })!
    expect(cmd.labelKey).toBe('commands.renameVariable')
    const after = cmd.apply(d)
    const els = after.pages.find((p) => p.id === page.id)!.elements
    expect((els[0]!.props as { text: object }).text).toEqual({
      de: 'Konto: {konto} €',
      en: 'Account: {konto} €',
    })
    expect((els[1]!.props as { label: object }).label).toEqual({ de: 'Kaufen ({konto:0})' })
    const back = cmd.revert(after)
    expect(back.pages).toEqual(d.pages)
    expect(back.variables.variables[0]!.name).toBe('geld')
  })

  it('Art ändern macht den Startwert passend, Grenzen werden sortiert', () => {
    const { d, ruf } = setup()
    const toText = updateVariable(d, ruf.id, { type: 'text' })!.apply(d)
    const v = toText.variables.variables.find((x) => x.id === ruf.id)!
    expect(v).toMatchObject({ initial: '10', min: null, max: null })
    const swapped = updateVariable(d, ruf.id, { min: 50, max: 5 })!.apply(d)
    expect(swapped.variables.variables.find((x) => x.id === ruf.id)).toMatchObject({
      min: 5,
      max: 50,
      initial: 10,
    })
    expect(updateVariable(d, ruf.id, { name: 'ruf' })).toBeNull()
  })

  it('Löschen und Liste aller Formeln', () => {
    const { d, ruf } = setup()
    expect(removeVariable(d, ruf.id)!.apply(d).variables.variables).toHaveLength(1)
    expect(listProjectFormulas(d).map((f) => f.src)).toEqual([
      'Konto: {geld} €',
      'Account: {geld} €',
      'Kaufen ({geld:0})',
    ])
  })
})

describe('Im Spiel', () => {
  it('Startwerte, Aktionen mit Grenzen, Texte mit Werten', () => {
    const { d, geld } = setup()
    const state = startGame(d)
    expect(state.values[geld.id]).toBe(1000)
    let values = applyAction(d, state.values, 'geld -= 1500')
    expect(values[geld.id]).toBe(0) // nie unter Min
    values = applyAction(d, values, 'ruf += 500')
    expect(gameEnvironment(d, values).get('ruf')).toBe(100) // nie über Max
    values = applyAction(d, values, 'geld = 1234.5')
    expect(renderTemplate('Konto: {geld:2} €', gameEnvironment(d, values), 'de')).toBe(
      'Konto: 1.234,50 €',
    )
    // Großschreibung egal
    expect(gameEnvironment(d, values).get('GELD')).toBe(1234.5)
  })
})
