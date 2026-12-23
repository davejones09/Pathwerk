import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'

/** Nur fertige JSON-Dateien – Speichern schreibt erst `.json.tmp` und benennt dann um */
const jsonFiles = async (dir: string): Promise<string[]> =>
  (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith('.json'))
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
// Aktuelles Seitenformat (steigt mit neuen Funktionen)
const FORMAT_PAGE = 23

let workDir: string
let userData: string
let app: ElectronApplication
let page: Page
let projectDir: string

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-ablauf-'))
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
  await page.getByTestId('project-name').fill('Ablauftest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Ablauftest')
})

test.afterAll(async () => {
  // Hart beenden – sonst hält die Nachfrage „Ungespeicherte Änderungen“ nach einem Fehler den Test auf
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

test('Seiten erscheinen im Ablauf, Buttons werden zu Ankern', async () => {
  await page.getByTestId('add-page').click()
  await renamePage(0, 'Start')
  await page.getByTestId('add-button').click()
  await page.getByTestId('label-de').fill('Ins Studio')
  await page.getByTestId('label-de').press('Enter')
  await page.getByTestId('add-page').click()
  await renamePage(1, 'Studio')

  await page.getByTestId('center-split').click()
  await expect(page.getByTestId('flow-editor')).toBeVisible()
  await expect(page.getByTestId('canvas')).toBeVisible()
  await expect(page.getByTestId('flow-node')).toHaveCount(2)
  await expect(page.getByTestId('flow-start')).toBeVisible()
  // Erste Seite ist automatisch Startseite; der Button hat noch kein Ziel → rot
  await expect(page.getByTestId('flow-node').first()).toContainText('Start')
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/open/)
  // Anker heißen wie der Button (Name), die Beschriftung für den Spieler steht klein dahinter
  await expect(page.getByTestId('flow-anchor')).toContainText('Button„Ins Studio“')

  // Prüfen meldet den Button ohne Ziel
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-dialog')).toContainText('Ins Studio')
  await expect(page.getByTestId('check-dialog')).toContainText('nicht erreichbar')
  await page.getByTestId('check-issue').first().click()
  await expect(page.getByTestId('check-dialog')).toBeHidden()
  await expect(page.getByTestId('button-target')).toBeVisible()
})

test('Button mit der Maus verbinden, rückgängig, per Auswahl verbinden', async () => {
  const handle = page.getByTestId('flow-anchor').locator('.react-flow__handle')
  const target = page.getByTestId('flow-node').nth(1)
  const from = (await handle.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  // Mitten auf der Zielseite loslassen – man muss den Eingang nicht genau treffen
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 })
  await page.mouse.up()
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/ok/)
  await expect(page.locator('.react-flow__edge')).toHaveCount(2)

  // Verbindung anklicken und mit Entf löschen
  await page.locator('.react-flow__edge:not(.start)').first().click({ force: true })
  await page.keyboard.press('Delete')
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/open/)
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/ok/)
  // … oder über den ✕-Knopf an der ausgewählten Linie
  await page.locator('.react-flow__edge:not(.start)').first().click({ force: true })
  await page.getByTestId('edge-delete').click()
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/open/)
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/ok/)

  await page.getByTestId('undo').click()
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/open/)

  // Dasselbe über das Feld „Ziel“ im Button
  await page.getByTestId('center-page').click()
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').first().click()
  const options = await page.getByTestId('button-target').locator('option').allTextContents()
  expect(options).toContain('Studio')
  await page.getByTestId('button-target').selectOption({ label: 'Studio' })
  await page.getByTestId('center-flow').click()
  await expect(page.getByTestId('flow-anchor')).toHaveClass(/ok/)

  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-ok')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const project = JSON.parse(await readFile(join(projectDir, 'projekt.json'), 'utf8'))
  expect(project.startPageId).toMatch(/^pag_/)
  const flow = JSON.parse(await readFile(join(projectDir, 'ablauf.json'), 'utf8'))
  expect(flow.formatVersion).toBe(2)
  const files = await jsonFiles(join(projectDir, 'seiten'))
  const pages = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, 'seiten', f), 'utf8'))),
  )
  const start = pages.find((p) => p.name === 'Start')
  const studio = pages.find((p) => p.name === 'Studio')
  expect(start.formatVersion).toBe(FORMAT_PAGE)
  expect(start.elements[0].props.target).toEqual({ kind: 'page', pageId: studio.id })
})

test('Kapitel: Tab anlegen, Seite verschieben, Platzhalter, Prüfen-Warnung, Rahmen, Suche', async () => {
  await page.getByTestId('center-split').click()
  await expect(page.getByTestId('chapter-tab')).toHaveCount(1)
  await page.getByTestId('chapter-add').click()
  await expect(page.getByTestId('chapter-tab')).toHaveCount(2)
  await expect(page.getByTestId('chapter-tab').nth(1)).toHaveClass(/active/)
  await expect(page.getByTestId('flow-node')).toHaveCount(0)
  // Studio ins Kapitel 2 legen (Seiten-Eigenschaften)
  await page.getByTestId('chapter-tab').first().click()
  await page.getByTestId('page-item').nth(1).click()
  await page.getByTestId('chapter-select').selectOption({ index: 1 })
  await expect(page.getByTestId('chapter-tab').nth(1)).toHaveClass(/active/)
  await expect(page.getByTestId('flow-node')).toHaveCount(1)
  await expect(page.getByTestId('flow-node')).toContainText('Studio')
  // Im Kapitel 1 zeigt ein Platzhalter, wohin der Button führt
  await page.getByTestId('chapter-tab').first().click()
  await expect(page.getByTestId('flow-xref')).toContainText('Studio')
  // Prüfen warnt, bis das Ziel „kapitelübergreifend“ ist
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-chapter-issue')).toHaveCount(1)
  await page.getByTestId('check-dialog').getByRole('button', { name: 'Schließen' }).click()
  await page.getByTestId('flow-xref').click()
  await expect(page.getByTestId('chapter-tab').nth(1)).toHaveClass(/active/)
  await page.getByTestId('cross-chapter').check()
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-ok')).toBeVisible()
  await page.keyboard.press('Escape')
  // Rahmen
  await page.getByTestId('add-frame').click()
  await expect(page.getByTestId('flow-frame')).toHaveCount(1)
  // Suche findet „Start“ im anderen Kapitel
  await page.getByTestId('flow-search').fill('Sta')
  await page.getByTestId('flow-search-hit').filter({ hasText: 'Start' }).click()
  await expect(page.getByTestId('chapter-tab').first()).toHaveClass(/active/)
  await expect(page.getByTestId('flow-frame')).toHaveCount(0)

  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const flow = JSON.parse(await readFile(join(projectDir, 'ablauf.json'), 'utf8'))
      return [flow.formatVersion, flow.tabs.length, flow.frames.length, flow.crossChapter.length]
    })
    .toEqual([2, 2, 1, 1])
  await page.getByTestId('center-page').click()
})

test('▶ Testen im eigenen Fenster, Änderungen kommen live an', async () => {
  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-window')).toBeVisible()
  await expect(testWindow.getByTestId('test-page-name')).toHaveText('Start')
  await testWindow.getByText('Ins Studio').click()
  await expect(testWindow.getByTestId('test-page-name')).toHaveText('Studio')
  await testWindow.getByTestId('test-back').click()
  await expect(testWindow.getByTestId('test-page-name')).toHaveText('Start')

  // Im Editor umbenennen → im Test-Fenster sofort sichtbar
  await page.getByTestId('center-page').click()
  await renamePage(0, 'Empfang')
  await expect(testWindow.getByTestId('test-page-name')).toHaveText('Empfang')

  // Das Fenster schließt sich beim Klick – dass Playwright danach meckert, ist erwartet
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
})

test('Farben: Deckkraft nur für den Hintergrund, zuletzt benutzt, Bibliothek', async () => {
  await page.getByTestId('center-page').click()
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').first().click()
  const alpha = page.getByTestId('element-properties').getByTestId('color-alpha').first()
  await alpha.fill('50')
  await alpha.press('Enter')
  await expect(page.getByTestId('recent-colors').first()).toBeVisible()

  // Bibliothek anlegen (nur dieses Projekt) und die aktuelle Farbe hineinlegen
  await page.getByTestId('project-tab').click()
  await page.getByTestId('new-library-name').fill('Studio-Farben')
  await page.getByTestId('create-library').click()
  await expect(page.getByTestId('library-card')).toHaveCount(1)
  await page.getByRole('tab', { name: 'Eigenschaften' }).click()
  await page.getByTestId('element-properties').getByTestId('open-color-libraries').first().click()
  await expect(page.getByTestId('color-library-popover')).toContainText('Studio-Farben')
  await page.getByTestId('add-current-color').first().click()
  await page.keyboard.press('Escape')

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await jsonFiles(join(projectDir, 'seiten'))
  const pages = await Promise.all(
    files.map(async (f) => readFile(join(projectDir, 'seiten', f), 'utf8')),
  )
  // 50 % Deckkraft = Alpha 80 (hex) am Ende der Farbe
  expect(pages.join('')).toMatch(/"#[0-9a-f]{6}80"/)
  const colors = JSON.parse(await readFile(join(projectDir, 'farben.json'), 'utf8'))
  expect(colors.libraries[0].name).toBe('Studio-Farben')
  expect(colors.libraries[0].colors).toHaveLength(1)
  expect(colors.libraries[0].colors[0].value).toMatch(/^#[0-9a-f]{6}80$/)
})

test('Klick neben das „?“ öffnet keine Erklärung, Klick aufs „?“ schon', async () => {
  await page.getByTestId('center-page').click()
  await page.getByTestId('layer').first().click()
  const field = page.getByTestId('element-properties').locator('label.field').first()
  const box = (await field.boundingBox())!
  await page.mouse.click(box.x + box.width - 10, box.y + 8)
  await expect(page.getByTestId('help-text')).toBeHidden()
  await field.getByTestId('help').click()
  await expect(page.getByTestId('help-text')).toBeVisible()
  await page.keyboard.press('Escape')
})

test('Text wächst mit, ein Strg+Z nimmt Text und Höhe zurück', async () => {
  await page.getByTestId('center-page').click()
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Zeile 1\nZeile 2\nZeile 3\nZeile 4\nZeile 5\nZeile 6')
  await page.keyboard.press('Escape')
  const selection = page.getByTestId('selection')
  const zoom = await page.evaluate(() => {
    const t = (document.querySelector('.stage') as HTMLElement).style.transform
    return Number(/scale\(([\d.]+)\)/.exec(t)![1])
  })
  // 6 Zeilen × 64 px × 1,25 = 480 px statt der anfänglichen 160 px
  await expect
    .poll(async () => ((await selection.boundingBox())!.height / zoom) | 0)
    .toBeGreaterThan(470)
  // Bei mitwachsenden Texten gibt es nur Griffe links und rechts
  await expect(page.locator('.selection .handle.s')).toHaveCount(0)
  await expect(page.locator('.selection .handle.e')).toHaveCount(1)
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('board')).not.toContainText('Zeile 6')
  await page.getByTestId('redo').click()
  await expect(page.getByTestId('board')).toContainText('Zeile 6')
})

test('Lange Seite: im Editor ganz sichtbar, im Test wird gescrollt', async () => {
  await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
  await expect(page.getByTestId('page-height')).toHaveValue('1080')
  await page.getByTestId('page-height-add').click()
  await page.getByTestId('page-height-add').click()
  await expect(page.getByTestId('page-height')).toHaveValue('3240')
  await expect(page.getByTestId('board')).toHaveCSS('height', '3240px')
  await expect(page.locator('.screen-folds')).toHaveCount(1)

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  const scroller = testWindow.getByTestId('game-scroll')
  await expect(scroller).toBeVisible()
  const { scroll, client } = await scroller.evaluate((el) => ({
    scroll: el.scrollHeight,
    client: el.clientHeight,
  }))
  expect(scroll).toBeGreaterThan(client * 2.5)
  // Das Fenster schließt sich beim Klick – dass Playwright danach meckert, ist erwartet
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await jsonFiles(join(projectDir, 'seiten'))
  const pages = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, 'seiten', f), 'utf8'))),
  )
  const start = pages.find((p) => p.name === 'Empfang')
  expect(start.formatVersion).toBe(FORMAT_PAGE)
  expect(start.height).toBe(3240)
  const text = start.elements.find((e: { type: string }) => e.type === 'text')
  expect(text.props.autoHeight).toBe(true)
  expect(text.frame.height).toBeGreaterThan(470)
})

test('Lange Seite im Editor: Bildlaufleiste und Bild↓ schieben die Seite', async () => {
  await page.getByTestId('fit').click()
  const panY = (): Promise<number> =>
    page.evaluate(() => {
      const t = (document.querySelector('.stage') as HTMLElement).style.transform
      return Number(/translate\([^,]+,\s*(-?[\d.]+)px\)/.exec(t)![1])
    })
  await expect(page.getByTestId('canvas-scrollbar')).toBeVisible()
  const before = await panY()
  const thumb = (await page.getByTestId('canvas-scrollbar-thumb').boundingBox())!
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + 10)
  await page.mouse.down()
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + 200, { steps: 5 })
  await page.mouse.up()
  const afterDrag = await panY()
  expect(afterDrag).toBeLessThan(before - 100)
  await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('PageDown')
  expect(await panY()).toBeLessThan(afterDrag)
})
