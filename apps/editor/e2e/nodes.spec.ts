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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-knoten-'))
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
  await page.getByTestId('project-name').fill('Knotentest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Knotentest')
})

test.afterAll(async () => {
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

async function commit(testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).fill(value)
  await page.getByTestId(testId).press('Enter')
}

const logic = (name: string) => page.getByTestId('flow-logic').filter({ hasText: name })

test('Kaufen über Bedingung und „Werte ändern“', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')
  await row.getByTestId('variable-initial').fill('150')
  await row.getByTestId('variable-initial').press('Enter')

  await page.getByTestId('add-page').click()
  await renamePage(0, 'Shop')
  await page.getByTestId('add-button').click()
  await commit('label-de', 'Kaufen')
  // Vorhandenen Text per Doppelklick auf der Seite bearbeiten
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Kasse')
  await page.keyboard.press('Escape')
  await page.locator('.board').click({ position: { x: 5, y: 5 } })
  await page.getByTestId('board').getByText('Kasse', { exact: true }).dblclick()
  await expect(page.getByTestId('text-editor')).toBeVisible()
  await page.getByTestId('text-editor').fill('Kasse: {geld} €')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('board')).toContainText('Kasse: {geld} €')

  await page.getByTestId('add-page').click()
  await renamePage(1, 'Studio')
  await page.getByTestId('add-page').click()
  await renamePage(2, 'Pleite')

  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-condition').click()
  await expect(page.getByTestId('node-properties')).toContainText('Bedingung')
  await expect(page.getByTestId('node-condition')).toHaveAttribute(
    'placeholder',
    'leer = immer „Ja“',
  )
  await commit('node-condition', 'geld >= 100')
  await expect(logic('Bedingung 1')).toContainText('geld >= 100')
  await expect(logic('Bedingung 1').getByTestId('flow-logic-output')).toHaveCount(2)

  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-actions').click()
  await commit('action-formula-0', 'geld -= 100')
  await page.getByTestId('node-output-out').selectOption({ label: 'Studio' })
  await expect(logic('Werte ändern 1').getByTestId('flow-logic-output')).toHaveClass(/ok/)

  // Bedingung wieder auswählen und ihre Ausgänge verbinden
  await logic('Bedingung 1').click()
  await page.getByTestId('node-output-yes').selectOption({ label: '✎ Werte ändern 1' })
  await page.getByTestId('node-output-no').selectOption({ label: 'Pleite' })

  // Button führt in den Logik-Kasten
  await page.getByTestId('center-page').click()
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').filter({ hasText: 'Button' }).click()
  await page.getByTestId('button-target').selectOption({ label: '◆ Bedingung 1' })

  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-ok')).toBeVisible()
  await page.keyboard.press('Escape')

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-page-name')).toContainText('Shop')
  await testWindow.getByText('Kaufen').click()
  await expect(testWindow.getByTestId('test-page-name')).toContainText('Studio')
  await testWindow.getByTestId('test-back').click()
  await testWindow.getByText('Kaufen').click()
  await expect(testWindow.getByTestId('test-page-name')).toContainText('Pleite')
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
})

test('Springer: Absprung → neuer Landepunkt, Linie nur bei Auswahl', async () => {
  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-jump').click()
  await expect(page.getByTestId('jump-landing')).toHaveClass(/needs-target/)
  await page.getByTestId('jump-landing').selectOption({ label: '+ Neuen Landepunkt anlegen' })
  await expect(page.getByTestId('flow-logic').filter({ hasText: 'Landepunkt 1' })).toHaveCount(2)
  // Absprung ist ausgewählt → gestrichelte Linie zum Landepunkt sichtbar
  await expect(page.locator('.react-flow__edge.jump')).toHaveCount(1)
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 300 } })
  await expect(page.locator('.react-flow__edge.jump')).toHaveCount(0)

  // Landepunkt auswählen, umbenennen und weiterleiten
  await page.locator('[data-testid="flow-logic"][data-type="landing"]').click()
  await expect(page.getByTestId('node-properties')).toContainText('1 Absprung führt hierher')
  await commit('node-name', 'Feierabend')
  await page.getByTestId('node-output-out').selectOption({ label: 'Shop' })
  await expect(page.locator('.react-flow__edge.jump')).toHaveCount(1)
  // Der Absprung heißt jetzt wie sein Landepunkt – auch in der Ziel-Auswahl
  await expect(logic('Feierabend')).toHaveCount(2)
  const options = await page.getByTestId('node-output-out').locator('option').allTextContents()
  expect(options).toContain('↗ Absprung: Feierabend')

  // Löschen + Rückgängig
  await page.getByTestId('remove-node').click()
  await expect(page.locator('[data-testid="flow-logic"][data-type="landing"]')).toHaveCount(0)
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-dialog')).toContainText('keinen Landepunkt')
  await page.keyboard.press('Escape')
  await page.getByTestId('undo').click()
  await expect(page.locator('[data-testid="flow-logic"][data-type="landing"]')).toHaveCount(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await readdir(join(projectDir, 'knoten'))
  expect(files).toHaveLength(4)
  const nodes = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, 'knoten', f), 'utf8'))),
  )
  const cond = nodes.find((n) => n.type === 'condition')
  expect(cond).toMatchObject({ formatVersion: 3, props: { condition: 'geld >= 100' } })
  expect(cond.next.yes.kind).toBe('node')
  const jump = nodes.find((n) => n.type === 'jump')
  const landing = nodes.find((n) => n.type === 'landing')
  expect(jump.props.landingId).toBe(landing.id)
  expect(landing.name).toBe('Feierabend')
  const pages = await readdir(join(projectDir, 'seiten'))
  for (const f of pages) {
    const saved = JSON.parse(await readFile(join(projectDir, 'seiten', f), 'utf8'))
    expect(saved.formatVersion).toBe(23)
  }
})

test('„Werte ändern“ mit mehreren Einträgen: je Eintrag eigener Eingang und Ausgang', async () => {
  await page.getByTestId('center-flow').click()
  await logic('Werte ändern 1').click()
  await page.getByTestId('node-entry-add').click()
  await commit('node-entry-name-1', 'Profi-Kamera')
  await expect(logic('Werte ändern 1').getByTestId('flow-logic-output')).toHaveCount(2)
  await expect(logic('Werte ändern 1').getByTestId('flow-logic-input')).toHaveCount(2)
  await expect(logic('Werte ändern 1')).toContainText('Profi-Kamera')
  // In Ziel-Auswahlen steht jeder Eintrag einzeln
  await page.getByTestId('center-page').click()
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').filter({ hasText: 'Button' }).click()
  await page.getByTestId('button-target').selectOption({ label: '✎ Werte ändern 1 › Profi-Kamera' })
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await readdir(join(projectDir, 'knoten'))
  const nodes = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, 'knoten', f), 'utf8'))),
  )
  const values = nodes.find((n) => n.type === 'actions')
  expect(values.props.entries.map((e: { name: string }) => e.name)).toEqual([
    'Eintrag 1',
    'Profi-Kamera',
  ])
})

test('Prüfstein: Kasten „Warten“ und „Beim Betreten“ / „Beim Wiederkommen“ an der Seite', async () => {
  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-wait').click()
  await commit('node-wait-seconds', '1.5')
  await page.getByTestId('center-page').click()
  await page.getByTestId('page-item').first().click()
  await page.keyboard.press('Escape')
  await page.getByTestId('page-on-enter').selectOption({ label: '⏳ Warten 1' })
  await commit('page-revisit-step', '3')
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await readdir(join(projectDir, 'knoten'))
  const nodes = await Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, 'knoten', f), 'utf8'))),
  )
  const wait = nodes.find((n) => n.type === 'wait')
  expect(wait.props.seconds).toBe('1.5')
  const pages = await Promise.all(
    (await readdir(join(projectDir, 'seiten')))
      .filter((f) => f.endsWith('.json'))
      .map(async (f) => JSON.parse(await readFile(join(projectDir, 'seiten', f), 'utf8'))),
  )
  expect(pages.some((p) => p.onEnter?.nodeId === wait.id && p.revisitStep === 3)).toBe(true)
})
