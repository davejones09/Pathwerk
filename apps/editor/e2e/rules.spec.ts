import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-regeln-'))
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
  await page.getByTestId('project-name').fill('Regeltest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Regeltest')
})

test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  for (const dir of [workDir, userData]) await rm(dir, { recursive: true, force: true })
})

async function renamePage(index: number, name: string): Promise<void> {
  await page.getByTestId('page-item').nth(index).dblclick()
  const input = page.getByTestId('page-item').nth(index).locator('input')
  await input.fill(name)
  await input.press('Enter')
}

async function commit(testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).fill(value)
  await page.getByTestId(testId).press('Enter')
}

test('Regeln: Willkommen beim Start, bei geld < 0 auf „Pleite“', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')
  await row.getByTestId('variable-initial').fill('100')
  await row.getByTestId('variable-initial').press('Enter')

  await page.getByTestId('add-page').click()
  await renamePage(0, 'Studio')
  await page.getByTestId('add-button').click()
  await commit('label-de', 'Ausgeben')
  await page.getByTestId('add-action').click()
  await commit('action-formula-0', 'geld -= 200')
  await page.getByTestId('add-page').click()
  await renamePage(1, 'Pleite')

  await page.getByTestId('bottom-tab-rules').click()
  await expect(page.getByTestId('rules-panel')).toContainText('Noch keine Regeln')

  // Regel 1: einmal beim Spielstart
  await page.getByTestId('add-rule').click()
  await page.getByTestId('rule-name').fill('Willkommen')
  await page.getByTestId('rule-name').press('Enter')
  await page.getByTestId('rule-trigger').selectOption({ label: 'Spiel startet' })
  await page.getByRole('button', { name: 'nur einmal pro Spiel' }).click()
  await page.getByTestId('rule-editor').getByTestId('add-action').click()
  await page.getByTestId('rule-editor').getByTestId('action-type-0').selectOption('message')
  await page.getByTestId('action-message-0-de').fill('Willkommen! Du hast {geld} €.')
  await page.getByTestId('action-message-0-de').press('Control+Enter')

  // Regel 2: Wert ändert sich + Bedingung + Seite
  await page.getByTestId('add-rule').click()
  await page.getByTestId('rule-name').fill('Pleite?')
  await page.getByTestId('rule-name').press('Enter')
  await expect(page.getByTestId('rule-value')).toHaveClass(/needs-target/)
  await page.getByTestId('rule-value').selectOption('geld')
  await commit('rule-condition', 'geld < 0')
  await page.getByTestId('rule-goto').selectOption({ label: 'Pleite' })
  await expect(page.getByTestId('rule-item')).toHaveCount(2)
  await expect(page.getByTestId('rule-item').nth(1)).toContainText('Wenn geld sich ändert')

  // „Pleite“ ist über die Regel erreichbar → Prüfen hat nichts zu meckern
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-ok')).toBeVisible()
  await page.keyboard.press('Escape')

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('game-message')).toContainText('Willkommen! Du hast 100 €.')
  await testWindow.getByTestId('game-message-ok').click()
  await testWindow.getByText('Ausgeben').click()
  await expect(testWindow.getByTestId('test-page-name')).toContainText('Pleite')
  // Neustart: die Einmal-Regel greift wieder (neues Spiel)
  await testWindow.getByTestId('test-restart').click()
  await expect(testWindow.getByTestId('game-message')).toContainText('Willkommen!')
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await readdir(join(projectDir, 'regeln'))
  expect(files).toHaveLength(2)
  const rules = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, 'regeln', f), 'utf8'))),
  )
  const broke = rules.find((r) => r.name === 'Pleite?')
  expect(broke).toMatchObject({
    formatVersion: 1,
    trigger: { kind: 'valueChange', name: 'geld' },
    condition: 'geld < 0',
    once: false,
    order: 1,
  })
  expect(broke.goto).toMatch(/^pag_/)
})
