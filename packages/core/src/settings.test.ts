import { describe, expect, it } from 'vitest'
import './controls'
import { CommandHistory } from './commands'
import { createElement, createPage, validatePage } from './pages'
import { addElements, addPage } from './page-commands'
import { setValueByName, startGame } from './flow'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import {
  addVariable,
  applyAction,
  createVariable,
  gameEnvironment,
  updateVariable,
} from './variables'
import { readSetting, volumeOf } from './settings'
import { parseSubtitles, subtitleAt } from './media'
import { addRule, createRule, updateRule } from './rules'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

describe('Einstellungen, Regler, Schalter, Untertitel (Etappe 5f)', () => {
  it('Einstellungen lesen und mit Aktionen ändern (deutsch und englisch, mit Grenzen)', () => {
    const d = emptyProjectData(createProject({ name: 'E' }))
    let v = {}
    expect(gameEnvironment(d, v).get('lautstaerke_musik')).toBe(80)
    v = applyAction(d, v, 'volume_music = 140')
    expect(readSetting(v, 'lautstaerke_musik')).toBe(100)
    v = applyAction(d, v, 'lautstaerke_gesamt = 50')
    expect(volumeOf(v, 'musik')).toBe(0.5)
    v = applyAction(d, v, 'untertitel = falsch')
    expect(gameEnvironment(d, v).get('subtitles')).toBe(false)
    // Sprache nur, wenn das Spiel sie anbietet
    v = applyAction(d, v, 'sprache = "fr"')
    expect(readSetting(v, 'sprache', d)).toBe('de')
  })

  it('Regler/Schalter setzen Werte und lösen Regeln aus; Umbenennen ändert das Ziel', () => {
    const h = new CommandHistory<ProjectData>()
    let d = emptyProjectData(createProject({ name: 'R' }))
    const page = createPage('Optionen')
    d = h.execute(d, addPage(d, page))
    const v = createVariable('schwierigkeit', 'number', 1)
    d = h.execute(d, addVariable(d, v))
    const slider = createElement('slider', ctx, { name: 'Regler' })
    const toggle = createElement('toggle', ctx, { name: 'Schalter' })
    d = h.execute(
      d,
      addElements(d, page.id, [
        { ...slider, props: { ...slider.props, target: 'schwierigkeit' } },
        { ...toggle, props: { ...toggle.props, target: 'untertitel' } },
      ])!,
    )
    const rule = createRule('Meldung')
    d = h.execute(d, addRule(d, rule))
    d = h.execute(
      d,
      updateRule(d, rule.id, {
        trigger: { kind: 'valueChange', name: 'schwierigkeit' },
        actions: [{ type: 'message', text: { de: 'Neu: {schwierigkeit}' } }],
      })!,
    )
    let g = startGame(d)
    g = setValueByName(d, g, 'schwierigkeit', 3)
    expect(g.values[v.id]).toBe(3)
    expect(g.messages).toEqual(['Neu: 3'])
    g = setValueByName(d, g, 'untertitel', false)
    expect(readSetting(g.values, 'untertitel')).toBe(false)
    expect(validatePage(d.pages[0]!)).toEqual([])
    d = h.execute(d, updateVariable(d, v.id, { name: 'level' })!)
    expect(d.pages[0]!.elements[0]!.props['target']).toBe('level')
  })

  it('SRT und VTT lesen', () => {
    const srt =
      '1\n00:00:01,000 --> 00:00:02,500\nHallo <i>Welt</i>\n\n2\n00:00:03,000 --> 00:00:04,000\nZweite\nZeile\n'
    const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000 align:center\nVTT\n'
    expect(parseSubtitles(srt)).toEqual([
      { from: 1000, to: 2500, text: 'Hallo Welt' },
      { from: 3000, to: 4000, text: 'Zweite\nZeile' },
    ])
    expect(parseSubtitles(vtt)).toEqual([{ from: 1000, to: 2000, text: 'VTT' }])
    expect(subtitleAt(parseSubtitles(srt), 3500)).toBe('Zweite\nZeile')
    expect(subtitleAt(parseSubtitles(srt), 2700)).toBeNull()
  })
})
