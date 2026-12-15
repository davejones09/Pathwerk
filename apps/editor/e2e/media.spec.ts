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
  // Hart beenden – sonst hält die Nachfrage „Ungespeicherte Änderungen“ nach einem Fehler den Test auf
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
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

test('Videos spielen im Editor nie mit Ton – nur in der Vorschau', async () => {
  // Kurzes Video mit Ton erzeugen und importieren
  const film = join(sources, 'Film mit Ton.mp4')
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc=size=640x360:rate=10:duration=4',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=4',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-shortest',
    film,
  ])
  await app.evaluate((_electron, path) => {
    process.env['PATHWERK_E2E_FILES'] = path
  }, film)
  await page.getByTestId('import-media').click()
  await page.getByTestId('start-import').click()
  await expect(page.getByTestId('asset-card')).toHaveCount(4, { timeout: 20_000 })

  await page.getByTestId('add-page').click()
  await page.getByTestId('add-video').click()
  await page.getByTestId('video-picker').getByRole('button').first().click()
  await expect(page.locator('[data-testid="board"] video')).toHaveCount(1)
  await page.waitForTimeout(1500)

  const silent = () =>
    page.evaluate(() => [...document.querySelectorAll('video')].every((v) => v.paused && v.muted))
  expect(await silent()).toBe(true)

  await page.getByTestId('open-preview').click()
  const previewVideo = page.getByTestId('preview').locator('video')
  await expect
    .poll(() => previewVideo.evaluate((v: HTMLVideoElement) => !v.paused && !v.muted))
    .toBe(true)
  // In der Zeitleiste springen: das Video muss an die gewünschte Stelle gehen
  const jumped = await previewVideo.evaluate(
    (v: HTMLVideoElement) =>
      new Promise<number>((resolve) => {
        v.addEventListener('seeked', () => resolve(v.currentTime), { once: true })
        v.currentTime = 3
      }),
  )
  expect(jumped).toBeGreaterThan(2.5)
  // Kein Herunterladen im Spiel: Abspiel-Leiste ohne Download, kein Rechtsklick-Menü
  expect(await previewVideo.getAttribute('controlslist')).toContain('nodownload')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('preview')).toBeHidden()
  expect(await silent()).toBe(true)
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
})
