import { execFileSync } from 'node:child_process'
import { access, mkdtemp, rm } from 'node:fs/promises'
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

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  )

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-medien-'))
  sources = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-quellen-'))
  userData = await mkdtemp(join(tmpdir(), 'pathwerk-userdata-'))
  await sharp({ create: { width: 1200, height: 800, channels: 4, background: '#c25a12' } })
    .png()
    .toFile(join(sources, 'Studio Foto.png'))
  await sharp({
    create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .png()
    .toFile(join(sources, 'Logo.png'))
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=duration=1',
    join(sources, 'Klick.wav'),
  ])

  app = await electron.launch({
    args: [resolve(__dirname, '..')],
    env: {
      ...process.env,
      PATHWERK_E2E_FOLDER: workDir,
      PATHWERK_USER_DATA: userData,
      PATHWERK_E2E_FILES: ['Studio Foto.png', 'Logo.png', 'Klick.wav']
        .map((f) => join(sources, f))
        .join('|'),
    },
  })
  page = await app.firstWindow()
  await page.waitForSelector('[data-testid="welcome-title"]')
  await page.evaluate(() =>
    localStorage.setItem(
      'pathwerk.settings',
      JSON.stringify({ state: { language: 'de', theme: 'dark' }, version: 1 }),
    ),
  )
  await page.reload()
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-name').fill('Medientest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Medientest')
})

test.afterAll(async () => {
  await app?.close()
  for (const dir of [workDir, sources, userData]) await rm(dir, { recursive: true, force: true })
})

test('Bilder und Sounds importieren, benennen, umwandeln und einsortieren', async () => {
  await page.getByTestId('import-media').click()
  await expect(page.getByTestId('import-dialog')).toContainText('Studio Foto.png')
  await page.getByTestId('import-category').fill('Portrait')
  await page.getByTestId('start-import').click()

  await expect(page.getByTestId('asset-card')).toHaveCount(3, { timeout: 20_000 })
  // Die Vorschau lädt wirklich (eigenes Adress-Schema für Medien)
  const img = page.getByTestId('asset-card').first().locator('img')
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  expect(await exists(join(projectDir, 'medien/bilder/portrait/portrait_studio_foto_01.jpg'))).toBe(
    true,
  )
  expect(await exists(join(projectDir, 'medien/bilder/portrait/portrait_logo_01.png'))).toBe(true)
  expect(await exists(join(projectDir, 'medien/sounds/portrait/portrait_klick_01.mp3'))).toBe(true)
})

test('Doppelte Dateien werden erkannt', async () => {
  await page.getByTestId('import-media').click()
  await page.getByTestId('start-import').click()
  await expect(page.getByTestId('job-status').filter({ hasText: 'Schon vorhanden' })).toHaveCount(
    3,
    { timeout: 20_000 },
  )
  await expect(page.getByTestId('asset-card')).toHaveCount(3)
})

test('Umbenennen verschiebt die Datei, Löschen lässt sich rückgängig machen', async () => {
  await page.getByTestId('asset-card').first().click()
  const name = page.getByTestId('asset-name')
  await name.fill('Anna Hochzeit')
  await name.press('Enter')
  await expect(page.getByTestId('asset-file')).toHaveText(
    'medien/bilder/portrait/portrait_anna_hochzeit_01.jpg',
  )
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  expect(
    await exists(join(projectDir, 'medien/bilder/portrait/portrait_anna_hochzeit_01.jpg')),
  ).toBe(true)
  expect(await exists(join(projectDir, 'medien/bilder/portrait/portrait_studio_foto_01.jpg'))).toBe(
    false,
  )

  await page.getByTestId('delete-asset').click()
  await page.getByTestId('confirm-delete-asset').click()
  await expect(page.getByTestId('asset-card')).toHaveCount(2)
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  expect(
    await exists(join(projectDir, 'medien/bilder/portrait/portrait_anna_hochzeit_01.jpg')),
  ).toBe(false)

  await page.getByTestId('undo').click()
  await expect(page.getByTestId('asset-card')).toHaveCount(3)
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  expect(
    await exists(join(projectDir, 'medien/bilder/portrait/portrait_anna_hochzeit_01.jpg')),
  ).toBe(true)
})
