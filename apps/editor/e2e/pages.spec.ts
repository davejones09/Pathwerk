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
  // Hart beenden – sonst hält die Nachfrage „Ungespeicherte Änderungen“ nach einem Fehler den Test auf
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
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
  // Bildauswahl mit Vorschaubildern: Bild tauschen über das Raster
  await page.getByTestId('image-select').click()
  await expect(page.getByTestId('image-select-option')).toHaveCount(1)
  await expect(page.getByTestId('image-select-option').locator('img')).toBeVisible()
  await page.getByTestId('image-select-none').click()
  await expect(page.getByTestId('image-select-menu')).toHaveCount(0)
  await page.keyboard.press('Control+z')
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
  // wieder einblenden über denselben Knopf
  await page.getByTestId('toggle-hidden').first().click()
  await expect(text).toBeVisible()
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
  expect(project.formatVersion).toBe(5)
  expect(project.pageOrder).toEqual([saved['id']])

  await page.getByTestId('close-project').click()
  await page.getByTestId('recent-project').first().click()
  await expect(page.getByTestId('page-item')).toHaveText(/Studio/)
  await expect(page.getByTestId('board')).toContainText('Willkommen im Studio')
  await expect(page.getByTestId('layer')).toHaveCount(2)
})

test('Buttons ausrichten, gruppieren und in der Vorschau anklicken', async () => {
  for (const label of ['Neues Spiel', 'Laden', 'Beenden']) {
    await page.getByTestId('add-button').click()
    await page.getByTestId('label-de').fill(label)
    await page.getByTestId('label-de').press('Enter')
  }
  // Die drei Buttons liegen versetzt übereinander (je 40 px)
  const layers = page.getByTestId('layer')
  await layers.nth(0).click()
  await layers.nth(1).click({ modifiers: ['Control'] })
  await layers.nth(2).click({ modifiers: ['Control'] })
  await page.getByTestId('arrange').click()
  await page.getByTestId('arrange-left').click()
  await page.getByTestId('group').click()

  // Klick auf einen Button wählt die ganze Gruppe
  await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
  await page.getByTestId('board').getByText('Beenden').click()
  await expect(page.getByTestId('selection')).toHaveCount(3)
  await page.getByTestId('anchor-start-end').click()

  // Ankerlinien zeigen den Rand, an dem die Buttons kleben; „?“ erklärt die Verankerung
  await page
    .getByTestId('layer')
    .first()
    .click({ modifiers: ['Alt'] })
  await page.getByTestId('layer').first().click()
  await expect(page.locator('.anchor-line')).toHaveCount(2)
  await page.getByTestId('element-properties').getByTestId('help').last().click()
  await expect(page.getByTestId('help-text')).toContainText(
    'Bildschirme haben unterschiedliche Formate',
  )
  await page.keyboard.press('Escape')
  await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
  await page.getByTestId('board').getByText('Beenden').click()

  const saved = await (async () => {
    await page.keyboard.press('Control+s')
    await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
    return pageFile()
  })()
  const buttons = saved.elements.filter(
    (e) => (e as unknown as { type: string }).type === 'button',
  ) as unknown as {
    frame: { x: number }
    groupId: string | null
    anchor: { horizontal: string; vertical: string }
  }[]
  expect(buttons).toHaveLength(3)
  expect(new Set(buttons.map((b) => b.frame.x)).size).toBe(1)
  expect(new Set(buttons.map((b) => b.groupId)).size).toBe(1)
  expect(buttons[0]!.groupId).toMatch(/^grp_/)
  expect(buttons.every((b) => b.anchor.horizontal === 'start' && b.anchor.vertical === 'end')).toBe(
    true,
  )

  await page.getByTestId('open-preview').click()
  await expect(page.getByTestId('preview')).toBeVisible()
  await page.getByTestId('preview').getByText('Beenden').click()
  await expect(page.getByTestId('preview-toast')).toContainText('Beenden')
  await page.getByTestId('preview-screen').selectOption('21:9')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('preview')).toBeHidden()
})

test('Zufalls-Medium: mehrere Bilder auf einmal hinzufügen', async () => {
  await page.getByTestId('add-random-media').click()
  await page.getByTestId('random-media-add').click()
  await expect(page.getByTestId('random-media-add-confirm')).toBeDisabled()
  await page.getByTestId('random-media-add-all').click()
  await expect(page.getByTestId('random-media-add-confirm')).toContainText('(1)')
  await page.getByTestId('random-media-add-confirm').click()
  await expect(page.getByTestId('random-media-add-menu')).toHaveCount(0)
  await expect(page.getByTestId('random-media-weight')).toHaveCount(1)
})
