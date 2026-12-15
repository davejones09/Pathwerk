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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-werte-'))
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
  await page.getByTestId('project-name').fill('Wertetest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Wertetest')
})

test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  for (const dir of [workDir, userData]) await rm(dir, { recursive: true, force: true })
})

test('Variable anlegen, Grenzen und Namensprüfung', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await expect(page.getByTestId('variables-panel')).toContainText('Noch keine Variablen')
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')
  await row.getByTestId('variable-initial').fill('1234.5')
  await row.getByTestId('variable-initial').press('Enter')
  await row.getByTestId('variable-min').fill('0')
  await row.getByTestId('variable-min').press('Enter')

  // Zweite Variable mit belegtem Namen → verständliche Meldung, Name bleibt wie vorher
  await page.getByTestId('add-variable').click()
  const second = page.getByTestId('variable-row').nth(1)
  await second.getByTestId('variable-name').fill('Geld')
  await second.getByTestId('variable-name').press('Enter')
  await expect(page.getByTestId('variable-error')).toContainText('schon eine andere Variable')
  await expect(second.getByTestId('variable-name')).toHaveValue('wert1')
  await second.getByTestId('remove-variable').click()
  await expect(page.getByTestId('variable-row')).toHaveCount(1)
})

test('{geld} im Text: im Editor als Vorlage, im Test-Fenster mit Wert', async () => {
  await page.getByTestId('add-page').click()
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Konto: {geld:2} €')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('board')).toContainText('Konto: {geld:2} €')

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 1.234,50 €')

  // Umbenennen passt den Text an – das Test-Fenster zeigt weiter den Wert
  const name = page.getByTestId('variable-row').first().getByTestId('variable-name')
  await name.fill('konto')
  await name.press('Enter')
  await expect(page.getByTestId('board')).toContainText('Konto: {konto:2} €')
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 1.234,50 €')

  // Ein Strg+Z nimmt das Umbenennen samt Text zurück
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('board')).toContainText('Konto: {geld:2} €')
  await expect(name).toHaveValue('geld')

  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const vars = JSON.parse(await readFile(join(projectDir, 'variablen.json'), 'utf8'))
  expect(vars.formatVersion).toBe(1)
  expect(vars.variables[0]).toMatchObject({ name: 'geld', type: 'number', initial: 1234.5, min: 0 })
  const files = await readdir(join(projectDir, 'seiten'))
  expect(files).toHaveLength(1)
})
