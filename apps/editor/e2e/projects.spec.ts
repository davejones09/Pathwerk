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

// Ordner-Dialoge werden im Test übersprungen: Pathwerk nimmt direkt diesen Ordner
let workDir: string
let userData: string
let app: ElectronApplication
let page: Page

async function launch(folder: string): Promise<void> {
  app = await electron.launch({
    args: [resolve(__dirname, '..')],
    env: { ...process.env, PATHWERK_E2E_FOLDER: folder, PATHWERK_USER_DATA: userData },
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
  await page.waitForSelector('[data-testid="welcome-title"]')
}

// Die Tests bauen aufeinander auf
test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-'))
  userData = await mkdtemp(join(tmpdir(), 'pathwerk-userdata-'))
})

test.afterAll(async () => {
  // Hart beenden – sonst hält die Nachfrage „Ungespeicherte Änderungen“ nach einem Fehler den Test auf
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  await rm(workDir, { recursive: true, force: true })
  await rm(userData, { recursive: true, force: true })
})

test('Neues Projekt anlegen, bearbeiten, rückgängig machen und speichern', async () => {
  await launch(workDir)

  await page.getByTestId('new-project').click()
  const dialog = page.getByTestId('new-project-dialog')
  await expect(dialog).toBeVisible()
  // Erstes Projekt: Speicherort muss bewusst gewählt werden
  await expect(page.getByTestId('create-project')).toBeDisabled()
  await page.getByTestId('project-name').fill('Auslöser Mini')
  await page.getByTestId('choose-folder').click()
  await expect(page.getByTestId('project-location')).toHaveText(workDir)
  await expect(page.getByTestId('free-space')).toBeVisible()
  await page.getByTestId('create-project').click()

  await expect(page.getByTestId('editor')).toBeVisible()
  await expect(page.getByTestId('project-title')).toHaveText('Auslöser Mini')
  const projectDir = join(workDir, 'Ausloeser Mini')
  expect(await readdir(projectDir)).toEqual(
    expect.arrayContaining(['projekt.json', 'seiten', 'medien', '.backups']),
  )

  // Umbenennen → Rückgängig → Wiederholen (Projekteinstellungen stehen im Reiter „Projekt“)
  await page.getByTestId('project-tab').click()
  const nameField = page.getByTestId('property-name')
  await nameField.fill('Auslöser')
  await nameField.press('Enter')
  await expect(page.getByTestId('project-title')).toHaveText('Auslöser')
  await expect(page.getByTestId('save-status')).toHaveText('Ungespeicherte Änderungen')

  await page.keyboard.press('Control+z')
  await expect(page.getByTestId('project-title')).toHaveText('Auslöser Mini')
  await page.getByTestId('redo').click()
  await expect(page.getByTestId('project-title')).toHaveText('Auslöser')

  await page.getByTestId('orientation-portrait').check()
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')

  const saved = JSON.parse(await readFile(join(projectDir, 'projekt.json'), 'utf8'))
  expect(saved.name).toBe('Auslöser')
  expect(saved.orientation).toBe('portrait')

  // Sicherung des alten Stands wurde angelegt
  await page.getByTestId('show-backups').click()
  await expect(page.getByTestId('restore-backup')).toHaveCount(1)
  await page.getByTestId('restore-backup').click()
  await page.getByTestId('confirm-restore').click()
  await expect(page.getByTestId('project-title')).toHaveText('Auslöser Mini')

  // Projekt schließen → Liste „Zuletzt geöffnet“
  await page.getByTestId('close-project').click()
  await expect(page.getByTestId('recent-project')).toContainText('Auslöser Mini')
})

test('Ungespeicherte Änderungen: Nachfrage beim Schließen des Projekts', async () => {
  await page.getByTestId('recent-project').first().click()
  await page.getByTestId('project-tab').click()
  await page.getByTestId('orientation-portrait').check()
  await page.getByTestId('close-project').click()
  await expect(page.getByTestId('unsaved-dialog')).toBeVisible()
  await page.getByTestId('save-and-continue').click()
  await expect(page.getByTestId('welcome-title')).toBeVisible()
  const saved = JSON.parse(await readFile(join(workDir, 'Ausloeser Mini', 'projekt.json'), 'utf8'))
  expect(saved.orientation).toBe('portrait')
})

test('Ordner ohne Projekt wird mit verständlicher Meldung abgelehnt', async () => {
  await app.close()
  await launch(tmpdir())
  await page.getByTestId('open-project').click()
  await expect(page.getByTestId('start-error')).toContainText('kein Pathwerk-Projekt')
})
