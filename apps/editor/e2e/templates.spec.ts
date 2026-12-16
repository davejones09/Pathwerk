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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-vorlagen-'))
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
  await page.getByTestId('project-name').fill('Vorlagentest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Vorlagentest')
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

test('Vorlage: Kopien folgen der Vorlage, auf der Seite geändert nur dort, zurücksetzen', async () => {
  // Vorlage mit einem Button „Menü“
  await page.getByTestId('add-template').click()
  await expect(page.getByTestId('template-banner')).toBeVisible()
  await page.getByTestId('add-button').click()
  await commit('label-de', 'Menü')
  await commit('prop-x', '100')

  // Neue Seite bekommt die Standard-Vorlage: gesperrte Kopie mit 🔗
  await page.getByTestId('add-page').click()
  await expect(page.getByTestId('template-banner')).toHaveCount(0)
  await expect(page.getByTestId('layer')).toHaveCount(1)
  await expect(page.getByTestId('layer-template')).toHaveText('🔗')
  await page.getByTestId('layer').first().click()
  await expect(page.getByTestId('template-info')).toBeVisible()
  await expect(page.getByTestId('prop-x')).toHaveValue('100')

  // Vorlage ändern → Seite ändert sich mit
  await page.getByTestId('template-item').first().click()
  await page.getByTestId('layer').first().click()
  await commit('prop-x', '200')
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').first().click()
  await expect(page.getByTestId('prop-x')).toHaveValue('200')

  // Auf der Seite entsperren und verschieben → gilt nur hier
  await page.getByTestId('toggle-locked').first().click()
  await commit('prop-x', '300')
  await expect(page.getByTestId('layer-template')).toHaveText('✎')
  await page.getByTestId('template-item').first().click()
  await page.getByTestId('layer').first().click()
  await commit('prop-x', '50')
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').first().click()
  await expect(page.getByTestId('prop-x')).toHaveValue('300')
  await page.getByTestId('template-reset').click()
  await expect(page.getByTestId('prop-x')).toHaveValue('50')
  await expect(page.getByTestId('layer-template')).toHaveText('🔗')

  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => (await readdir(join(projectDir, 'vorlagen')).catch(() => [])).length)
    .toBe(1)
  const [pageFile] = await readdir(join(projectDir, 'seiten'))
  const saved = JSON.parse(await readFile(join(projectDir, 'seiten', pageFile!), 'utf8'))
  expect(saved.formatVersion).toBe(10)
  expect(saved.templateId).toMatch(/^tpl_/)
  expect(saved.elements[0].fromTemplate.detached).toBe(false)
})

test('Text-Stil: direkte Änderung markiert, „Stil übernehmen“ gilt für neue Texte', async () => {
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('add-text').click()
  await page.keyboard.type('Hallo')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('style-select')).not.toHaveValue('')
  await commit('font-size', '99')
  await expect(page.getByTestId('style-overrides')).toBeVisible()
  await expect(page.locator('[data-overridden="true"]')).toHaveCount(1)
  await page.getByTestId('style-update').click()
  await expect(page.getByTestId('style-overrides')).toHaveCount(0)

  await page.getByTestId('add-text').click()
  await page.keyboard.type('Zweiter')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('font-size')).toHaveValue('99')

  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const file = JSON.parse(await readFile(join(projectDir, 'stile.json'), 'utf8'))
      return file.styles.find((s: { elementType: string }) => s.elementType === 'text').values
        .fontSize
    })
    .toBe(99)
})
