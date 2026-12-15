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
import sharp from 'sharp'

test.describe.configure({ mode: 'serial' })

let workDir: string
let sources: string
let userData: string
let app: ElectronApplication
let page: Page
let projectDir: string

async function launch(): Promise<void> {
  app = await electron.launch({
    args: [resolve(__dirname, '..')],
    env: {
      ...process.env,
      PATHWERK_E2E_FOLDER: workDir,
      PATHWERK_USER_DATA: userData,
      PATHWERK_E2E_FILES: join(sources, 'Studio.png'),
    },
  })
  page = await app.firstWindow()
  page.setDefaultTimeout(10_000)
  await page.waitForSelector('[data-testid="welcome-title"]')
}

async function pageFile(): Promise<
  Record<string, unknown> & { elements: { name: string; frame: { x: number; y: number } }[] }
> {
  const files = await readdir(join(projectDir, 'seiten'))
  return JSON.parse(await readFile(join(projectDir, 'seiten', files[0]!), 'utf8'))
}

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-seiten-'))
  sources = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-quellen-'))
  userData = await mkdtemp(join(tmpdir(), 'pathwerk-userdata-'))
  await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#335577' } })
    .png()
    .toFile(join(sources, 'Studio.png'))
  await launch()
  await page.evaluate(() =>
    localStorage.setItem(
      'pathwerk.settings',
      JSON.stringify({ state: { language: 'de', theme: 'dark' }, version: 1 }),
    ),
  )
  await page.reload()
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-name').fill('Seitentest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Seitentest')
})

test.afterAll(async () => {
  await app?.close()
  for (const dir of [workDir, sources, userData]) await rm(dir, { recursive: true, force: true })
})

test('Seite anlegen, Text schreiben, Bild einfügen', async () => {
  await page.getByTestId('add-page').click()
  await expect(page.getByTestId('page-item')).toHaveCount(1)

  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Willkommen im Studio')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('board')).toContainText('Willkommen im Studio')
  await expect(page.getByTestId('layer')).toHaveCount(1)

  await page.getByTestId('import-media').click()
  await page.getByTestId('start-import').click()
  await expect(page.getByTestId('asset-card')).toHaveCount(1)
  await page.getByTestId('add-image').click()
  await page.getByTestId('image-picker').getByRole('button').first().click()
  await expect(page.getByTestId('layer')).toHaveCount(2)
  // Bild wird im Seitenverhältnis eingefügt (1600 × 900 → max. 60 % der Fläche)
  await expect(page.getByTestId('prop-width')).toHaveValue('1152')
  // Bild ganz nach hinten (Strg+Umschalt+[) – der Text liegt dann vorne
  await page.keyboard.press('Control+Shift+BracketLeft')
  await expect(page.getByTestId('layer').first()).toContainText('Text')
  await expect(page.getByTestId('asset-card').first()).toBeVisible()
})

test('Mit der Maus verschieben und rückgängig machen', async () => {
  await page.getByTestId('layer').filter({ hasText: 'Text' }).click()
  const x = Number(await page.getByTestId('prop-x').inputValue())
  const box = (await page.getByTestId('selection').boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + 20, { steps: 5 })
  await page.mouse.move(box.x + 100, box.y + 20, { steps: 5 })
  await page.mouse.up()
  await expect(page.getByTestId('prop-x')).not.toHaveValue(String(x))

  await page.keyboard.press('Control+z')
  await expect(page.getByTestId('prop-x')).toHaveValue(String(x))

  // Pfeiltaste: 10 px mit Umschalt
  await page.keyboard.press('Shift+ArrowRight')
  await expect(page.getByTestId('prop-x')).toHaveValue(String(x + 10))
})

test('Verdoppeln, Löschen, Ebenen ausblenden', async () => {
  await page.keyboard.press('Control+d')
  await expect(page.getByTestId('layer')).toHaveCount(3)
  await page.keyboard.press('Delete')
  await expect(page.getByTestId('layer')).toHaveCount(2)
  const text = page.getByTestId('board').getByText('Willkommen im Studio')
  await page.getByTestId('toggle-hidden').first().click()
  await expect(text).toBeHidden()
  await page.keyboard.press('Control+z')
  await expect(text).toBeVisible()
})

test('Speichern, Seite umbenennen, wieder öffnen', async () => {
  await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
  await page.getByTestId('page-name').fill('Studio')
  await page.getByTestId('page-name').press('Enter')
  await expect(page.getByTestId('page-item')).toContainText('Studio')
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')

  const saved = await pageFile()
  expect(saved['name']).toBe('Studio')
  expect(saved.elements.map((e) => e.name)).toEqual(['studio', 'Text'])
  const project = JSON.parse(await readFile(join(projectDir, 'projekt.json'), 'utf8'))
  expect(project.formatVersion).toBe(2)
  expect(project.pageOrder).toEqual([saved['id']])

  await page.getByTestId('close-project').click()
  await page.getByTestId('recent-project').first().click()
  await expect(page.getByTestId('page-item')).toHaveText(/Studio/)
  await expect(page.getByTestId('board')).toContainText('Willkommen im Studio')
  await expect(page.getByTestId('layer')).toHaveCount(2)
})
