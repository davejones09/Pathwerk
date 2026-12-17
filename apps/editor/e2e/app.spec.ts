import { resolve } from 'node:path'
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test'

let app: ElectronApplication
let page: Page

/** Pathwerk-Intro beim Start: erscheint und lässt sich per Klick überspringen */
async function skipIntro(): Promise<void> {
  const intro = page.getByTestId('pathwerk-intro')
  if (await intro.count()) {
    await intro.click().catch(() => undefined)
    await expect(intro).toHaveCount(0)
  }
}

test.beforeAll(async () => {
  app = await electron.launch({ args: [resolve(__dirname, '..')] })
  page = await app.firstWindow()
  await page.waitForSelector('[data-testid="welcome-title"]')
  await expect(page.getByTestId('pathwerk-intro')).toHaveCount(1)
  await skipIntro()
  // Mit sauberen Einstellungen starten
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForSelector('[data-testid="welcome-title"]')
  await skipIntro()
})

test.afterAll(async () => {
  await app.close()
})

test('Pathwerk startet im dunklen Design', async () => {
  expect(await page.title()).toBe('Pathwerk')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(background).toBe('rgb(22, 23, 26)')
})

test('Design lässt sich umschalten und bleibt gespeichert', async () => {
  await page.getByTestId('theme-light').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByTestId('theme-dark').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  // Versionsstand klein unten, z. B. „Pathwerk 0.5.0 · c4e9abf · 16.12.2026, 17:20“
  await expect(page.getByTestId('version-label')).toContainText(/Pathwerk \d+\.\d+\.\d+/)
})

test('Sprache lässt sich zwischen Deutsch, Englisch und Spanisch umschalten', async () => {
  const title = page.getByTestId('welcome-title')
  const select = page.getByTestId('language-select')
  await select.selectOption('de')
  await expect(title).toHaveText('Willkommen bei Pathwerk')
  await select.selectOption('en')
  await expect(title).toHaveText('Welcome to Pathwerk')
  await select.selectOption('es')
  await expect(title).toHaveText('Bienvenido a Pathwerk')
  await page.reload()
  await expect(page.getByTestId('welcome-title')).toHaveText('Bienvenido a Pathwerk')
  await page.getByTestId('language-select').selectOption('de')
})
