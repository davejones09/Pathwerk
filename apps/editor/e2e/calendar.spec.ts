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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-kalender-'))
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
  await page.getByTestId('project-name').fill('Kalendertest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Kalendertest')
})

test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  for (const dir of [workDir, userData]) await rm(dir, { recursive: true, force: true })
})

test('Spielzeit einschalten und Startdatum setzen', async () => {
  await page.getByTestId('project-tab').click()
  await page.getByTestId('calendar-enabled').check()
  // Ein vollständiges Datum gilt sofort – ohne Enter oder Verlassen des Felds
  await page.getByTestId('calendar-start-date').fill('2026-12-14')
  await expect(page.getByTestId('calendar-preview')).toContainText('Mo., 14.12.2026 · Morgen')
})

test('Miete jeden Montag, Schlafen-Button, eine Woche durchspielen', async () => {
  // Variable geld
  await page.getByTestId('bottom-tab-variables').click()
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')
  await row.getByTestId('variable-initial').fill('1000')
  await row.getByTestId('variable-initial').press('Enter')

  // Ereignis „Miete“ jeden Montag
  await page.getByTestId('bottom-tab-calendar').click()
  await page.getByTestId('add-event').click()
  await page.getByTestId('event-name').fill('Miete')
  await page.getByTestId('event-name').press('Enter')
  await expect(page.getByTestId('event-item')).toContainText('Jeden Montag')
  await page.getByTestId('event-editor').getByTestId('add-action').click()
  const ev = page.getByTestId('event-editor')
  await ev.getByTestId('action-formula-0').fill('geld -= 300')
  await ev.getByTestId('action-formula-0').press('Enter')
  await ev.getByTestId('add-action').click()
  await ev.getByTestId('action-type-1').selectOption('message')
  await ev.getByTestId('action-message-1-de').fill('Miete bezahlt am {wochentag}. Rest: {geld} €')
  await ev.getByTestId('action-message-1-de').press('Control+Enter')

  // Seite mit Text und Schlafen-Button
  await page.getByTestId('add-page').click()
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Tag {tag}: {wochentag} – {geld} €')
  await page.keyboard.press('Escape')
  await page.getByTestId('add-button').click()
  await page.getByTestId('label-de').fill('Schlafen')
  await page.getByTestId('label-de').press('Enter')
  const logic = page.getByTestId('button-logic')
  await logic.getByTestId('add-action').click()
  await logic.getByTestId('action-type-0').selectOption('time')
  await expect(logic.getByTestId('time-mode-0')).toHaveValue('nextDay')

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-clock')).toHaveText('Mo., 14.12.2026 · Morgen')
  await expect(testWindow.getByTestId('test-window')).toContainText('Tag 1: Montag – 1.000 €')
  for (let i = 0; i < 6; i++) await testWindow.getByText('Schlafen').click()
  await expect(testWindow.getByTestId('test-window')).toContainText('Tag 7: Sonntag – 1.000 €')
  await expect(testWindow.getByTestId('game-message')).toBeHidden()
  await testWindow.getByText('Schlafen').click()
  await expect(testWindow.getByTestId('game-message')).toContainText(
    'Miete bezahlt am Montag. Rest: 700 €',
  )
  await testWindow.getByTestId('game-message-ok').click()
  await expect(testWindow.getByTestId('test-clock')).toHaveText('Mo., 21.12.2026 · Morgen')
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const cal = JSON.parse(await readFile(join(projectDir, 'kalender.json'), 'utf8'))
  expect(cal.settings).toMatchObject({ enabled: true, unit: 'dayparts', calendar: 'real' })
  expect(cal.settings.startDate).toEqual({ year: 2026, month: 12, day: 14 })
  expect(cal.events[0]).toMatchObject({
    name: 'Miete',
    when: { kind: 'weekly', weekdays: [0] },
  })
})

test('Variable darf nicht wie ein Kalender-Wert heißen', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await page.getByTestId('add-variable').click()
  const second = page.getByTestId('variable-row').nth(1)
  await second.getByTestId('variable-name').fill('wochentag')
  await second.getByTestId('variable-name').press('Enter')
  await expect(page.getByTestId('variable-error')).toContainText('benutzt Pathwerk selbst')
})

test('Datumsformat frei wählbar, Ereignis löschen per beschriftetem Knopf', async () => {
  await page.getByTestId('project-tab').click()
  await page.getByTestId('date-format').fill('T. MMMM JJJJ')
  await expect(page.getByTestId('date-format-preview')).toHaveText('14. Dezember 2026')
  await page.getByTestId('date-format').press('Enter')
  await expect(page.getByTestId('calendar-preview')).toContainText('Mo., 14. Dezember 2026')
  await page.getByTestId('date-format-preset').selectOption('WWWW, T. MMMM JJJJ')
  // Wochentag steht schon im Format → nicht doppelt
  await expect(page.getByTestId('calendar-preview')).toContainText(
    'Spielstart: Montag, 14. Dezember 2026 · Morgen',
  )

  await page.getByTestId('bottom-tab-calendar').click()
  await expect(page.getByTestId('remove-event')).toHaveText(/Ereignis löschen/)
  await page.getByTestId('remove-event').click()
  await expect(page.getByTestId('event-item')).toHaveCount(0)
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('event-item')).toHaveCount(1)
})

test('Button mit Aktion, aber ohne Ziel: kein roter Rahmen', async () => {
  await page.getByTestId('layer').first().click()
  const target = page.getByTestId('button-target')
  await expect(target).not.toHaveClass(/needs-target/)
  await expect(target.locator('option').first()).toHaveText('– auf der Seite bleiben –')
})

test('Text mit Hintergrund bekommt Innenabstand', async () => {
  await page.getByTestId('add-text').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('text-background').check()
  await expect(page.getByTestId('text-padding')).toHaveValue('24')
})
