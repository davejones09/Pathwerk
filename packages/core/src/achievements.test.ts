import { describe, expect, it } from 'vitest'
import {
  achievementKeyProblem,
  addAchievement,
  createAchievement,
  createAchievementFile,
  dismissHint,
  hintDismissed,
  isUnlocked,
  readAchievementQueue,
  unlockAchievement,
  updateAchievement,
  validateAchievementFile,
} from './achievements'
import { CommandHistory } from './commands'
import { followButton, startGame } from './flow'
import { evaluateValue } from './formula'
import { getElementType } from './elements'
import { createElement, createPage } from './pages'
import { addElements, addPage } from './page-commands'
import { createProject } from './project'
import { emptyProjectData } from './project-defaults'
import type { ProjectData } from './project-data'
import { addVariable, createVariable, gameEnvironment, updateVariable } from './variables'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

function setup() {
  const h = new CommandHistory<ProjectData>()
  let d = emptyProjectData(createProject({ name: 'Erfolge' }))
  const run = (c: Parameters<typeof h.execute>[1] | null) => (d = h.execute(d, c!))
  const geld = createVariable('geld', 'number', 0)
  run(addVariable(d, geld))
  const erstes = createAchievement('erstes', 'Erstes Shooting', 'de')
  const reich = {
    ...createAchievement('reich', 'Reich', 'de'),
    condition: 'geld >= 100',
    points: 50,
  }
  run(addAchievement(d, erstes))
  run(addAchievement(d, reich))
  const page = createPage('Studio')
  run(addPage(d, page))
  const shoot = createElement('button', ctx, { name: 'Shooting' })
  shoot.props = {
    ...shoot.props,
    actions: [
      { type: 'achievement', achievementId: erstes.id },
      { type: 'change', formula: 'geld += 60' },
    ],
  }
  run(addElements(d, page.id, [shoot]))
  return {
    run,
    geld,
    erstes,
    reich,
    get d() {
      return d
    },
  }
}

describe('Erfolge & Tutorial-Hinweise (Etappe 6f)', () => {
  it('per Aktion und automatisch per Bedingung, je nur einmal, mit Einblendung', () => {
    const s = setup()
    expect(validateAchievementFile(s.d.achievements)).toEqual([])
    expect(achievementKeyProblem(s.d.achievements, 'reich')).toBe('taken')
    let state = startGame(s.d)
    const btn = s.d.pages[0]!.elements[0]!
    state = followButton(s.d, state, btn)
    expect(isUnlocked(state.values, s.erstes.id)).toBe(true)
    expect(isUnlocked(state.values, s.reich.id)).toBe(false)
    state = followButton(s.d, state, btn) // 120 € → „Reich“
    expect(isUnlocked(state.values, s.reich.id)).toBe(true)
    expect(readAchievementQueue(state.values).map((c) => c.id)).toEqual([s.erstes.id, s.reich.id])
    const env = gameEnvironment(s.d, state.values)
    expect(evaluateValue('erfolg.reich', env)).toBe(true)
    expect(evaluateValue('erfolge_punkte', env)).toBe(60)
    expect(evaluateValue('erfolge_anzahl', env)).toBe(2)
    // Zweimal freischalten ändert nichts
    expect(unlockAchievement(state.values, s.erstes.id)).toBe(state.values)
  })

  it('Umbenennen von Variablen ändert die Bedingung; Rückgängig-fähige Befehle', () => {
    const s = setup()
    s.run(updateVariable(s.d, s.geld.id, { name: 'konto' }))
    expect(s.d.achievements.achievements[1]!.condition).toBe('konto >= 100')
    s.run(updateAchievement(s.d, s.erstes.id, { points: 5, hidden: true }))
    expect(s.d.achievements.achievements[0]).toMatchObject({ points: 5, hidden: true })
    expect(validateAchievementFile(createAchievementFile())).toEqual([])
  })

  it('Tutorial-Hinweis: gültig, einmal wegklicken merkt sich das Spiel', () => {
    const hint = createElement('tutorialHint', ctx, { name: 'Tipp' })
    expect(getElementType('tutorialHint')!.validateProps(hint.props)).toEqual([])
    expect(
      getElementType('achievementList')!.validateProps(
        createElement('achievementList', ctx, { name: 'L' }).props,
      ),
    ).toEqual([])
    const v = dismissHint({}, hint.id)
    expect(hintDismissed(v, hint.id)).toBe(true)
    expect(hintDismissed({}, hint.id)).toBe(false)
  })
})
