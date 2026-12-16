import { mkdtemp, rm } from 'node:fs/promises'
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

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-debug-'))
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
  await page.getByTestId('project-name').fill('Debugtest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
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

test('Verwendung, kaputte Formeln in „Prüfen“, Debug-Leiste mit Live-Werten', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')
  await row.getByTestId('variable-initial').fill('100')
  await row.getByTestId('variable-initial').press('Enter')
  await expect(row.getByTestId('variable-usage')).toHaveText('nicht benutzt')

  await page.getByTestId('add-page').click()
  await renamePage(0, 'Shop')
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Konto: {geld} € {gled}')
  await page.keyboard.press('Escape')
  await page.getByTestId('add-button').click()
  await commit('label-de', 'Bezahlen')
  await page.getByTestId('add-action').click()
  await commit('action-formula-0', 'geld -= 10')

  // Verwendung: 1× gelesen (Text), 1× geändert (Button)
  await expect(row.getByTestId('variable-usage')).toHaveText('1× gelesen · 1× geändert')
  await row.getByTestId('variable-usage').click()
  await expect(page.getByTestId('usage-item')).toHaveCount(2)
  await expect(page.getByTestId('usage-popover')).toContainText('Shop › Button („Bezahlen“)')
  // Klick springt zum Text
  await page.getByTestId('usage-item').filter({ hasText: 'liest' }).click()
  await expect(page.getByTestId('usage-popover')).toBeHidden()
  await expect(page.getByTestId('layer').filter({ hasText: 'Text' }).first()).toHaveClass(
    /selected/,
  )

  // Prüfen findet den Tippfehler
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-formula-issue')).toContainText('Meintest du „geld“?')
  await page.getByTestId('check-formula-issue').click()
  await expect(page.getByTestId('check-dialog')).toBeHidden()

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 100 €')
  await testWindow.getByTestId('test-debug').click()
  await expect(testWindow.getByTestId('debug-panel')).toBeVisible()
  await testWindow.getByTestId('debug-value-geld').fill('500')
  await testWindow.getByTestId('debug-value-geld').press('Enter')
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 500 €')
  await testWindow.getByText('Bezahlen').click()
  await expect(testWindow.getByTestId('debug-value-geld')).toHaveValue('490')
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
  // Debug ändert das Projekt nicht
  await expect(row.getByTestId('variable-initial')).toHaveValue('100')
})
