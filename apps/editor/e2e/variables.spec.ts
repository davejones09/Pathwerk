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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-werte-'))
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
  await page.getByTestId('project-name').fill('Wertetest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Wertetest')
})

test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  for (const dir of [workDir, userData]) await rm(dir, { recursive: true, force: true })
})

test('Variable anlegen, Grenzen und Namensprüfung', async () => {
  await page.getByTestId('bottom-tab-variables').click()
  await expect(page.getByTestId('variables-panel')).toContainText('Noch keine Variablen')
  await page.getByTestId('add-variable').click()
  const row = page.getByTestId('variable-row').first()
  await row.getByTestId('variable-name').fill('geld')
  await row.getByTestId('variable-name').press('Enter')
  await row.getByTestId('variable-initial').fill('1234.5')
  await row.getByTestId('variable-initial').press('Enter')
  await row.getByTestId('variable-min').fill('0')
  await row.getByTestId('variable-min').press('Enter')

  // Zweite Variable mit belegtem Namen → verständliche Meldung, Name bleibt wie vorher
  await page.getByTestId('add-variable').click()
  const second = page.getByTestId('variable-row').nth(1)
  await second.getByTestId('variable-name').fill('Geld')
  await second.getByTestId('variable-name').press('Enter')
  await expect(page.getByTestId('variable-error')).toContainText('schon eine andere Variable')
  await expect(second.getByTestId('variable-name')).toHaveValue('wert1')
  await second.getByTestId('remove-variable').click()
  await expect(page.getByTestId('variable-row')).toHaveCount(1)
  // Gruppen als Tabs: neue Gruppe benennen, neue Variable landet darin
  await page.getByTestId('add-variable-group').click()
  await page.getByTestId('variable-group-rename').fill('Story')
  await page.getByTestId('variable-group-rename').press('Enter')
  await expect(page.getByTestId('variable-group')).toContainText('Story (0)')
  await page.getByTestId('add-variable').click()
  await expect(page.getByTestId('variable-row')).toHaveCount(1)
  await expect(page.getByTestId('variable-group')).toContainText('Story (1)')
  await page.getByTestId('variable-tabs').getByRole('tab').first().click()
  await expect(page.getByTestId('variable-row')).toHaveCount(2)
  await page.getByTestId('variable-row').nth(1).getByTestId('remove-variable').click()
  await expect(page.getByTestId('variable-row')).toHaveCount(1)
})

test('{geld} im Text: im Editor als Vorlage, im Test-Fenster mit Wert', async () => {
  await page.getByTestId('add-page').click()
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Konto: {geld:2} €')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('board')).toContainText('Konto: {geld:2} €')

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 1.234,50 €')

  // Umbenennen passt den Text an – das Test-Fenster zeigt weiter den Wert
  const name = page.getByTestId('variable-row').first().getByTestId('variable-name')
  await name.fill('konto')
  await name.press('Enter')
  await expect(page.getByTestId('board')).toContainText('Konto: {konto:2} €')
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 1.234,50 €')

  // Ein Strg+Z nimmt das Umbenennen samt Text zurück
  await page.getByTestId('undo').click()
  await expect(page.getByTestId('board')).toContainText('Konto: {geld:2} €')
  await expect(name).toHaveValue('geld')

  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)

  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const vars = JSON.parse(await readFile(join(projectDir, 'variablen.json'), 'utf8'))
  expect(vars.formatVersion).toBe(1)
  expect(vars.variables[0]).toMatchObject({ name: 'geld', type: 'number', initial: 1234.5, min: 0 })
  const files = await readdir(join(projectDir, 'seiten'))
  expect(files).toHaveLength(1)
})

test('Kaufen-Button: Bedingung, Aktionen, Meldung, gesperrt mit Hinweis', async () => {
  await page.getByTestId('add-button').click()
  await page.getByTestId('label-de').fill('Kamera kaufen')
  await page.getByTestId('label-de').press('Enter')

  // Bedingung mit Vorschlag: „ge“ + Enter → „geld“
  const cond = page.getByTestId('enabled-if')
  await cond.click()
  await cond.pressSequentially('ge')
  await expect(page.getByTestId('formula-suggestions')).toContainText('geld')
  await cond.press('Enter')
  await expect(cond).toHaveValue('geld')
  await cond.pressSequentially(' >= 800')
  await cond.press('Enter')

  // Tippfehler wird sofort erklärt
  await page.getByTestId('visible-if').fill('gled > 0')
  await expect(page.getByTestId('formula-problem')).toContainText('Meintest du „geld“?')
  await page.getByTestId('visible-if').fill('')
  await page.getByTestId('visible-if').press('Enter')

  await page.getByTestId('disabled-hint-de').fill('Zu wenig Geld – nur {geld:0} €')
  await page.getByTestId('disabled-hint-de').press('Enter')
  // Weitere Bedingung mit eigenem Hinweis (stimmt hier immer)
  await page.getByTestId('add-more-condition').click()
  await expect(page.getByTestId('more-condition')).toHaveCount(1)
  await page.getByTestId('more-condition-0').fill('geld >= 0')
  await page.getByTestId('more-condition-0').press('Enter')
  await page.getByTestId('more-condition-hint-0-de').fill('Schulden!')
  await page.getByTestId('more-condition-hint-0-de').press('Enter')
  await page.getByTestId('add-action').click()
  await page.getByTestId('action-formula-0').fill('geld -= 800')
  await page.getByTestId('action-formula-0').press('Enter')
  await page.getByTestId('add-action').click()
  await page.getByTestId('action-type-1').selectOption('message')
  await page.getByTestId('action-message-1-de').fill('Gekauft! Rest: {geld:2} €')
  await page.getByTestId('action-message-1-de').press('Control+Enter')
  await expect(page.getByTestId('action-item')).toHaveCount(2)

  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await testWindow.getByText('Kamera kaufen').click()
  await expect(testWindow.getByTestId('game-message')).toContainText('Gekauft! Rest: 434,50 €')
  await testWindow.getByTestId('game-message-ok').click()
  await expect(testWindow.getByTestId('game-message')).toBeHidden()
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 434,50 €')

  // Jetzt zu wenig Geld: Button ist als gesperrt markiert (aria-disabled), ein Klick zeigt den Hinweis.
  // force: Playwright klickt gesperrte Knöpfe sonst gar nicht.
  await expect(testWindow.getByRole('button', { name: 'Kamera kaufen' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await testWindow.getByText('Kamera kaufen').click({ force: true })
  await expect(testWindow.getByTestId('game-message')).toContainText('Zu wenig Geld – nur 435 €')
  await testWindow.getByTestId('game-message-ok').click()
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 434,50 €')

  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-status')).toContainText('Gespeichert um')
  const files = await readdir(join(projectDir, 'seiten'))
  const saved = JSON.parse(await readFile(join(projectDir, 'seiten', files[0]!), 'utf8'))
  expect(saved.formatVersion).toBe(23)
  const button = saved.elements.find((e: { type: string }) => e.type === 'button')
  expect(button.props.moreConditions).toHaveLength(1)
  expect(button.props.moreConditions[0]).toMatchObject({
    condition: 'geld >= 0',
    hint: { de: 'Schulden!' },
  })
  expect(button.props).toMatchObject({
    enabledIf: 'geld >= 800',
    whenDisabled: 'grey',
    actions: [
      { type: 'change', formula: 'geld -= 800' },
      { type: 'message', text: { de: 'Gekauft! Rest: {geld:2} €' } },
    ],
  })
})

test('Eingabefeld: Spieler tippt einen Wert, der in der Variable landet', async () => {
  await page.getByTestId('add-control').click()
  await page.getByTestId('add-input').click()
  await page.getByTestId('control-target').selectOption('geld')
  await page.getByTestId('input-placeholder-de').fill('Kontostand eingeben')
  await page.getByTestId('input-placeholder-de').press('Enter')
  await expect(page.getByTestId('board').getByTestId('game-input')).toHaveAttribute(
    'placeholder',
    'Kontostand eingeben',
  )
  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  const field = testWindow.getByTestId('game-input')
  await field.fill('2500')
  await field.press('Enter')
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 2.500')
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
})

test('Erscheinen per Klick: Text taucht erst nach einem Klick auf den Bildschirm auf', async () => {
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Nachricht von Anna')
  await page.keyboard.press('Escape')
  await page.getByTestId('animation-trigger').selectOption('click')
  await expect(page.getByTestId('animation-step')).toBeVisible()
  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await expect(testWindow.getByTestId('test-window')).toBeVisible()
  await expect(testWindow.getByText('Nachricht von Anna')).toHaveCount(0)
  await testWindow.getByTestId('page-click-more').click({ position: { x: 5, y: 5 } })
  await expect(testWindow.getByText('Nachricht von Anna')).toBeVisible()
  await expect(testWindow.getByTestId('page-click-more')).toHaveCount(0)
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
})

test('Text-Button: Wort im Text wird klickbar und löst Aktionen aus', async () => {
  await page.getByTestId('add-text').click()
  await page.getByTestId('text-editor').fill('Geh ins Studio')
  await page.keyboard.press('Escape')
  await page.getByTestId('text-link-phrase').fill('Studio')
  await page.getByTestId('text-link-add').click()
  await expect(page.getByTestId('text-link')).toHaveCount(1)
  await expect(page.getByTestId('board').getByTestId('game-text-link')).toHaveText('Studio')
  await page.getByTestId('text-link').getByTestId('add-action').click()
  await page.getByTestId('action-formula-0').fill('geld += 1')
  await page.getByTestId('action-formula-0').press('Enter')
  const [testWindow] = await Promise.all([
    app.waitForEvent('window'),
    page.getByTestId('test-start').click(),
  ])
  await testWindow.getByTestId('game-text-link').click()
  await expect(testWindow.getByTestId('test-window')).toContainText('Konto: 1.235,50')
  await testWindow
    .getByTestId('test-close')
    .click({ noWaitAfter: true })
    .catch(() => undefined)
  await expect.poll(() => app.windows().length).toBe(1)
})
