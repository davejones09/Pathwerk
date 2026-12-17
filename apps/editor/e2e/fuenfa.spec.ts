import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test'

test.describe.configure({ mode: 'serial' })

let workDir: string
let userData: string
let app: ElectronApplication
let page: Page
let projectDir: string

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-5a-'))
  userData = await mkdtemp(join(tmpdir(), 'pathwerk-userdata-'))
  app = await electron.launch({
    args: [resolve(__dirname, '..')],
    env: { ...process.env, PATHWERK_E2E_FOLDER: workDir, PATHWERK_USER_DATA: userData },
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(10_000)
  await page.waitForSelector('[data-testid="welcome-title"]')
  await page.evaluate(() =>
    localStorage.setItem(
      'pathwerk.settings',
      JSON.stringify({ state: { language: 'de', theme: 'dark' }, version: 1 }),
    ),
  )
  await page.reload()
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-name').fill('Fuenfa')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Fuenfa')
})

test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  for (const dir of [workDir, userData]) await rm(dir, { recursive: true, force: true })
})

async function commit(testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).fill(value)
  await page.getByTestId(testId).press('Enter')
}

async function renamePage(index: number, name: string): Promise<void> {
  await page.getByTestId('page-item').nth(index).dblclick()
  const input = page.getByTestId('page-item').nth(index).locator('input')
  await input.fill(name)
  await input.press('Enter')
}

test('Fälle-Kasten: je Kamera ein Ausgang, Sonst', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')

  await page.getByTestId('add-page').click()
  await renamePage(0, 'Studio')
  await page.getByTestId('add-page').click()
  await renamePage(1, 'Pleite')

  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-cases').click()
  await expect(page.getByTestId('node-case')).toHaveCount(2)
  await commit('node-case-name-0', 'Reich')
  await commit('node-case-condition-0', 'geld >= 500')
  await commit('node-case-condition-1', 'geld >= 100')
  await page.getByTestId('node-case-add').click()
  await expect(page.getByTestId('node-case')).toHaveCount(3)
  const box = page.getByTestId('flow-logic').filter({ hasText: 'Fälle 1' })
  await expect(box.getByTestId('flow-logic-output')).toHaveCount(4)
  await expect(box.getByTestId('flow-logic-output').first()).toContainText('Reich')
  await expect(box.getByTestId('flow-logic-output').nth(1)).toContainText('geld >= 100')
  await expect(box.getByTestId('flow-logic-output').last()).toContainText('Sonst')
})

test('Etappe 6a: Zufall-Kasten mit Prozent, Berechnen-Kasten', async () => {
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-random').click()
  await expect(page.getByTestId('node-random-row')).toHaveCount(2)
  await expect(page.getByTestId('node-random-sum')).toContainText('100')
  await page.getByTestId('node-random-weight-0').fill('70')
  await page.getByTestId('node-random-weight-0').press('Enter')
  await expect(page.getByTestId('node-random-sum')).toContainText('120')
  await page.getByTestId('node-random-weight-1').fill('30')
  await page.getByTestId('node-random-weight-1').press('Enter')
  await expect(page.getByTestId('node-random-sum')).toContainText('100')
  const box = page.getByTestId('flow-logic').filter({ hasText: 'Zufall 1' })
  await expect(box.getByTestId('flow-logic-output').first()).toContainText('70 %')

  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-calc').click()
  await expect(page.getByTestId('node-calc-row')).toHaveCount(1)
  await page.getByTestId('node-calc-add').click()
  await expect(page.getByTestId('node-calc-row')).toHaveCount(2)
})

test('Etappe 6b: Balken und Diagramm auf die Seite legen', async () => {
  await page.getByTestId('center-page').click()
  await page.getByTestId('add-display').click()
  await page.getByTestId('add-bar').click()
  await commit('bar-value', '50')
  const bar = page.getByTestId('board').getByTestId('game-bar')
  await expect(bar).toHaveAttribute('data-fraction', '0.500')
  await page.getByTestId('add-display').click()
  await page.getByTestId('add-chart').click()
  await expect(page.getByTestId('board').getByTestId('game-chart')).toBeVisible()
  await page.getByTestId('chart-row-add').click()
  await expect(page.getByTestId('chart-row')).toHaveCount(1)
  await commit('chart-row-formula-0', '7')
  await expect(page.getByTestId('board').getByTestId('game-chart')).toHaveAttribute(
    'data-points',
    '1',
  )
  // Etappe 6d: Bild mit Stufen
  await page.getByTestId('add-image').click()
  await page.getByTestId('add-level-image').click()
  await expect(page.getByTestId('level-image-level')).toHaveCount(2)
  await page.getByTestId('level-image-add-level').click()
  await expect(page.getByTestId('level-image-level')).toHaveCount(3)
  await expect(page.getByTestId('level-image-from-2')).toHaveValue('60')
  await page.getByTestId('center-flow').click()
})

test('Etappe 6e: Figur anlegen, Dialogbox auf der Seite, Dialog-Kasten mit Antworten', async () => {
  await page.getByTestId('bottom-tab-characters').click()
  await page.getByTestId('add-character').click()
  await commit('character-name', 'Anna')
  await commit('character-key', 'anna')
  await page.getByTestId('character-add-value').click()
  await expect(page.getByTestId('character-value')).toHaveCount(1)
  await expect(page.getByTestId('character-item')).toContainText('Anna')

  await page.getByTestId('center-page').click()
  await page.getByTestId('add-display').click()
  await page.getByTestId('add-dialog-box').click()
  await page.getByTestId('dialog-box-character').selectOption({ label: 'Anna' })
  await page.getByTestId('dialog-box-text-de').fill('Hallo!')
  await page.getByTestId('dialog-box-text-de').blur()
  await expect(page.getByTestId('board').getByTestId('game-dialog-box')).toContainText('Anna')
  await expect(page.getByTestId('board').getByTestId('game-dialog-box')).toContainText('Hallo!')
  // ✕ oben rechts entfernt die Dialogbox
  await page.getByTestId('dialog-box-close').click()
  await expect(page.getByTestId('board').getByTestId('game-dialog-box')).toHaveCount(0)

  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-dialog').click()
  await expect(page.getByTestId('dialog-line')).toHaveCount(1)
  await page.getByTestId('dialog-add-answer').click()
  await page.getByTestId('dialog-add-answer').click()
  await commit('dialog-answer-text-0', 'Gerne')
  const box = page.getByTestId('flow-logic').filter({ hasText: 'Dialog 1' })
  await expect(box.getByTestId('flow-logic-output')).toHaveCount(2)
  await expect(box.getByTestId('flow-logic-output').first()).toContainText('Gerne')
})

test('Etappe 6f: Erfolg anlegen, Tutorial-Hinweis und Erfolgsliste auf der Seite', async () => {
  await page.getByTestId('bottom-tab-achievements').click()
  await page.getByTestId('add-achievement').click()
  await commit('achievement-name', 'Erstes Shooting')
  await commit('achievement-condition', 'geld >= 100')
  await expect(page.getByTestId('achievement-item')).toContainText('Erstes Shooting')
  await expect(page.getByTestId('achievement-item')).toContainText('automatisch')

  await page.getByTestId('center-page').click()
  await page.getByTestId('add-display').click()
  await page.getByTestId('add-tutorial-hint').click()
  await page.getByTestId('hint-text-de').fill('Klick hier!')
  await page.getByTestId('hint-text-de').blur()
  await expect(page.getByTestId('board').getByTestId('game-tutorial-hint')).toContainText(
    'Klick hier!',
  )
  await page.getByTestId('add-display').click()
  await page.getByTestId('add-achievement-list').click()
  await expect(page.getByTestId('board').getByTestId('game-achievement-item')).toContainText(
    'Erstes Shooting',
  )
  await page.getByTestId('center-flow').click()
})

test('Regeln erscheinen als Kasten im Ablauf, Klick öffnet die Regel', async () => {
  await page.getByTestId('bottom-tab-rules').click()
  await page.getByTestId('add-rule').click()
  await commit('rule-name', 'Pleite-Regel')
  await page.getByTestId('rule-goto').selectOption({ label: 'Pleite' })
  const rule = page.getByTestId('flow-rule').filter({ hasText: 'Pleite-Regel' })
  await expect(rule).toBeVisible()
  await expect(rule.getByTestId('flow-rule-output')).toHaveClass(/ok/)
  await expect(page.locator('.react-flow__edge.flow-edge.rule')).toHaveCount(1)
  await page.getByTestId('bottom-tab-variables').click()
  await rule.click()
  await expect(page.getByTestId('rule-editor')).toBeVisible()
  await expect(page.getByTestId('rule-name')).toHaveValue('Pleite-Regel')
})

test('Medien-Ordner anlegen wird gespeichert', async () => {
  await page.getByTestId('bottom-tab-media').click()
  await page.getByTestId('add-media-folder').click()
  await page.getByTestId('media-folder-name').fill('Altstadt')
  await page.getByTestId('media-folder-name').press('Enter')
  await expect(page.getByTestId('media-folder')).toHaveText(/altstadt/)
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => JSON.parse(await readFile(join(projectDir, 'medien.json'), 'utf8')).folders)
    .toEqual(['altstadt'])
})
