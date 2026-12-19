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
  workDir = await mkdtemp(join(tmpdir(), 'pathwerk-e2e-objekte-'))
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
  await page.getByTestId('project-name').fill('Objekttest')
  await page.getByTestId('choose-folder').click()
  await page.getByTestId('create-project').click()
  await expect(page.getByTestId('editor')).toBeVisible()
  projectDir = join(workDir, 'Objekttest')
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

async function readFolder(name: string): Promise<Record<string, unknown>[] | null> {
  const files = await readdir(join(projectDir, name)).catch(() => null)
  if (!files) return null
  return Promise.all(
    files.map(async (f) => JSON.parse(await readFile(join(projectDir, name, f), 'utf8'))),
  )
}

test('Reiter „Objekte“: Art mit Feldern, Objekt mit Kurzname und Werten', async () => {
  await page.getByTestId('bottom-tab-objects').click()
  await page.getByTestId('add-type').click()
  await commit('type-name', 'Kamera')
  await page.getByTestId('add-field').click()
  await commit('field-name-0', 'preis')
  await page.getByTestId('add-field').click()
  await commit('field-name-1', 'besitzt')
  await page.getByTestId('field-kind-1').selectOption('bool')
  await page.getByTestId('field-mode-1').selectOption('state')
  await page.getByTestId('add-object').click()
  await commit('object-name', 'Profi-Kamera')
  await commit('object-key', 'profikamera')
  await commit('object-value-0', '900')
  await page.getByTestId('object-description').fill('Für Profis')
  await page.getByTestId('object-description').blur()
  await page.getByTestId('add-folder').click()
  await expect(page.getByTestId('object-folder')).toHaveCount(1)
  // Ungültiger Kurzname wird abgelehnt
  await commit('object-key', 'a.b')
  await expect(page.getByTestId('object-editor')).toContainText('geht nicht als Kurzname')
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const types = await readFolder('arten')
      const objects = await readFolder('objekte')
      if (!types?.length || !objects?.length) return null
      const t = types[0] as { name: string; fields: { name: string; mode: string }[] }
      const o = objects[0] as {
        key: string
        values: Record<string, number>
        description: { de: string }
      }
      return [
        t.name,
        t.fields.map((f) => `${f.name}:${f.mode}`),
        o.key,
        Object.values(o.values),
        o.description.de,
      ]
    })
    .toEqual(['Kamera', ['preis:fixed', 'besitzt:state'], 'profikamera', [900], 'Für Profis'])
})

test('Etappe 6c: Tabellenansicht bearbeitet Werte aller Objekte', async () => {
  await page.getByTestId('objects-table').click()
  await expect(page.getByTestId('objects-table-row')).toHaveCount(1)
  await commit('objects-table-0-preis', '1200')
  await page.getByTestId('object-item').first().click()
  await expect(page.getByTestId('object-value-0')).toHaveValue('1200')
})

test('„Gilt für“ an Element, Seite und Logik-Kasten', async () => {
  await page.getByTestId('add-page').click()
  await page.getByTestId('add-text').click()
  await page.getByTestId('element-context').selectOption({ label: 'Profi-Kamera (profikamera)' })
  await page.getByTestId('center-flow').click()
  await page.getByTestId('add-node').click()
  await page.getByTestId('add-node-actions').click()
  await page.getByTestId('node-context').selectOption({ label: 'Profi-Kamera (profikamera)' })
  await page.getByTestId('center-page').click()
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const pages = await readFolder('seiten')
      const nodes = await readFolder('knoten')
      if (!pages?.length || !nodes?.length) return null
      const objects = (await readFolder('objekte'))!
      const id = objects[0]!['id']
      const el = (pages[0]!['elements'] as { context: string }[])[0]!
      return [el.context === id, nodes[0]!['context'] === id, nodes[0]!['formatVersion']]
    })
    .toEqual([true, true, 3])
})

test('Bild aus Objekt: Hauptbild oder zufällig aus einem Ordner', async () => {
  await page.getByTestId('add-image').click()
  await page.getByTestId('add-object-image').click()
  await expect(page.getByTestId('image-source')).toHaveValue('main')
  await page.getByTestId('image-source').selectOption('folder')
  await commit('image-folder', 'Shooting')
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const pages = await readFolder('seiten')
      const img = (
        pages?.[0]?.['elements'] as { type: string; props: { fromObject: unknown } }[] | undefined
      )?.find((e) => e.type === 'image')
      return img?.props.fromObject ?? null
    })
    .toEqual({ folder: 'Shooting' })
})

test('Wiederholer: Liste aus allen Objekten einer Art', async () => {
  // zweite Kamera, damit die Liste zwei Zellen hat
  await page.getByTestId('bottom-tab-objects').click()
  await page.getByTestId('add-object').click()
  await commit('object-key', 'einsteiger')
  await page.getByTestId('add-repeater').click()
  await expect(page.getByTestId('repeater-type')).toHaveValue(/art_/)
  await expect(page.getByTestId('repeater-count')).toContainText('2 Objekte')
  await commit('repeater-columns', '2')
  await page.getByTestId('repeater-filter').fill('preis > 100')
  await page.getByTestId('repeater-filter').press('Enter')
  await expect(page.getByTestId('repeater-count')).toContainText('1 Objekt')
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => {
      const pages = await readFolder('seiten')
      const r = (
        pages?.[0]?.['elements'] as { type: string; props: Record<string, unknown> }[] | undefined
      )?.find((e) => e.type === 'repeater')
      return r ? [r.props['columns'], r.props['filter']] : null
    })
    .toEqual([2, 'preis > 100'])
})

test('Reiter „Objekte“: zwischen Arten wechseln (Davids Meldung 19.12.2026)', async () => {
  await page.getByTestId('bottom-tab-objects').click()
  await page.getByTestId('add-type').click()
  await commit('type-name', 'Zubehoer')
  const items = page.getByTestId('type-item')
  await items.first().click()
  await expect(items.first()).toHaveClass(/active/)
  await items.last().click()
  await expect(items.last()).toHaveClass(/active/)
  await expect(items.first()).not.toHaveClass(/active/)
})
