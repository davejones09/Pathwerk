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

let workDir: string
let userData: string
let app: ElectronApplication
let page: Page
let projectDir: string

test.beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-musik-'))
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
  await page.getByTestId('project-name').fill('Musiktest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Musiktest')
})

test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.exit(0)).catch(() => undefined)
  await app?.close().catch(() => undefined)
  for (const dir of [workDir, userData]) await rm(dir, { recursive: true, force: true })
})

async function commit(testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).fill(value)
  await page.getByTestId(testId).press('Enter')
}

async function renamePage(index: number, name: string): Promise<void> {
  await page.getByTestId('page-item').nth(index).dblclick()
  const input = page.getByTestId('page-item').nth(index).locator('input')
  await input.fill(name)
  await input.press('Enter')
}

test('Seiten-Musik und Aktion „Musik“ einstellen und speichern', async () => {
  await page.getByTestId('add-page').click()
  await renamePage(0, 'Menü')
  // Seiten-Eigenschaften: Musik anhalten
  await page.locator('.board').click({ position: { x: 5, y: 5 } })
  const section = page.getByTestId('page-music')
  await expect(section.getByRole('button', { name: 'Weiterlaufen lassen' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await section.getByRole('button', { name: 'Abspielen' }).click()
  await expect(page.getByTestId('page-music-add')).toBeVisible()
  await section.getByRole('button', { name: 'Anhalten' }).click()
  await commit('page-music-fade', '2')

  // Button mit Aktion „Musik“
  await page.getByTestId('add-button').click()
  await page.getByTestId('add-action').click()
  await page.getByTestId('action-type-0').selectOption({ label: 'Musik' })
  await expect(page.getByTestId('action-music-0')).toBeVisible()

  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const [file] = await jsonFiles(join(projectDir, 'seiten'))
      if (!file) return null
      const saved = JSON.parse(await readFile(join(projectDir, 'seiten', file!), 'utf8'))
      return [
        saved.formatVersion,
        saved.music.mode,
        saved.music.fade,
        saved.elements[0]?.props.actions[0]?.type,
      ]
    })
    .toEqual([23, 'stop', 2000, 'music'])
})

test('Klicksound: Standard im Projekt, „keiner“ am Button, Aktion „Sound“', async () => {
  await page.getByTestId('project-tab').click()
  await expect(page.getByTestId('project-click-sound')).toBeVisible()
  await expect(page.getByTestId('project-media-radius')).toHaveValue('25')
  await page.getByRole('tab', { name: 'Eigenschaften' }).click()
  await page.getByTestId('page-item').first().click()
  await page.getByTestId('layer').first().click()
  await page.getByTestId('button-click-sound').click()
  await page
    .getByTestId('button-click-sound-popover')
    .getByRole('button', { name: /^– ?kein/ })
    .click()
  await page.getByTestId('add-action').click()
  await page.getByTestId('action-type-1').selectOption({ label: 'Sound abspielen' })
  await expect(page.getByTestId('action-sound-1')).toBeVisible()
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const [file] = await jsonFiles(join(projectDir, 'seiten'))
      if (!file) return null
      const saved = JSON.parse(await readFile(join(projectDir, 'seiten', file), 'utf8'))
      return [saved.elements[0].props.clickSound, saved.elements[0].props.actions[1]?.type]
    })
    .toEqual(['none', 'sound'])
  const project = JSON.parse(await readFile(join(projectDir, 'projekt.json'), 'utf8'))
  expect(project.formatVersion).toBe(5)
  expect(project.clickSound).toBeNull()

  // Etappe 5g: Prüfen meldet die Aktionen ohne Datei
  await page.getByTestId('check').click()
  await expect(page.getByTestId('check-media-issue').first()).toContainText('noch keine Datei')
  await page.getByTestId('check-dialog').getByRole('button', { name: 'Schließen' }).click()
  await expect(page.getByTestId('check-dialog')).toBeHidden()
})

test('Etappe 5d: Zufalls-Medium mit Effekten, Kasten „Video abspielen“', async () => {
  await page.getByTestId('add-random-media').click()
  await expect(page.getByTestId('random-media-add')).toBeVisible()
  await commit('effect-shake', '40')
  await commit('effect-quality', '100 - 20')
  await commit('effect-noise', '30')
  await page.getByTestId('effect-noise-invert').check()
  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-video').click()
  await expect(page.getByTestId('node-video')).toBeVisible()
  await page.getByTestId('center-page').click()
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const [file] = await jsonFiles(join(projectDir, 'seiten'))
      if (!file) return null
      const saved = JSON.parse(await readFile(join(projectDir, 'seiten', file), 'utf8'))
      const random = saved.elements.find((e: { type: string }) => e.type === 'randomMedia')
      return [
        saved.formatVersion,
        random?.props.shake,
        random?.props.quality,
        random?.props.noise,
        random?.props.noiseInvert,
        random?.props.borderRadius,
      ]
    })
    .toEqual([23, '40', '100 - 20', '30', true, 25])
  await expect
    .poll(async () => {
      const [node] = await jsonFiles(join(projectDir, 'knoten'))
      if (!node) return null
      return JSON.parse(await readFile(join(projectDir, 'knoten', node), 'utf8')).type
    })
    .toBe('video')
})

test('Etappe 5e: Animation am Element, Übergang am Button und im Projekt', async () => {
  await page.getByTestId('add-button').click()
  await expect(page.getByTestId('button-transition')).toBeVisible()
  await expect(page.getByTestId('animation-kind')).toHaveValue('none')
  await page.getByTestId('animation-kind').selectOption('slideUp')
  await commit('animation-delay', '0.5')
  await page.getByTestId('button-transition').selectOption('black')
  await page.getByTestId('project-tab').click()
  await page.getByTestId('project-transition').selectOption('slideLeft')
  await page.getByRole('tab', { name: 'Eigenschaften' }).click()
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const [file] = await jsonFiles(join(projectDir, 'seiten'))
      if (!file) return null
      const saved = JSON.parse(await readFile(join(projectDir, 'seiten', file), 'utf8'))
      const b = saved.elements.at(-1)
      return [b.animation.kind, b.animation.delay, b.props.transition]
    })
    .toEqual(['slideUp', 500, 'black'])
  // projekt.json wird beim Speichern eigens geschrieben – auch darauf warten (sonst selten zu früh gelesen)
  await expect
    .poll(async () => {
      const project = JSON.parse(await readFile(join(projectDir, 'projekt.json'), 'utf8'))
      return project.transition.kind
    })
    .toBe('slideLeft')
})

test('Etappe 5f: Schieberegler für die Musik-Lautstärke, Schalter für eine Variable', async () => {
  await page.getByTestId('add-control').click()
  await page.getByTestId('add-slider').click()
  await page.getByTestId('control-target').selectOption('lautstaerke_musik')
  await page.getByTestId('add-control').click()
  await page.getByTestId('add-toggle').click()
  await page.getByTestId('control-target').selectOption('untertitel')
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const [file] = await jsonFiles(join(projectDir, 'seiten'))
      if (!file) return null
      const saved = JSON.parse(await readFile(join(projectDir, 'seiten', file), 'utf8'))
      return saved.elements
        .filter((e: { type: string }) => e.type === 'slider' || e.type === 'toggle')
        .map((e: { type: string; props: { target: string } }) => `${e.type}:${e.props.target}`)
    })
    .toEqual(['slider:lautstaerke_musik', 'toggle:untertitel'])
})
