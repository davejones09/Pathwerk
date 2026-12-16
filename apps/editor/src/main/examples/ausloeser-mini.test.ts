import { mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
  PROJECT_FOLDERS,
  answerDialog,
  chartData,
  historySources,
  inventoryCount,
  isUnlocked,
  setRandomSource,
  type ChartProps,
  checkFlow,
  checkMedia,
  checkObjects,
  expandRepeaters,
  gameEnvironment,
  readSetting,
  setValueByName,
  checkProjectFormulas,
  dismissMessage,
  followButton,
  startGame,
  type GameState,
  type PageElement,
} from '@pathwerk/core'
import { describe, expect, it } from 'vitest'
import { readProject, saveProject } from '../project-store'
import { buildAusloeserMini } from './ausloeser-mini'

/** Liegt im Repo unter examples/ausloeser-mini – kann auch in Pathwerk geöffnet werden. */
const DIR = resolve(__dirname, '../../../../../examples/ausloeser-mini')

// Neu erzeugen (nur bei Bedarf): PATHWERK_WRITE_EXAMPLE=1 npx vitest run ausloeser-mini
if (process.env['PATHWERK_WRITE_EXAMPLE']) {
  it('erzeugt examples/ausloeser-mini', async () => {
    await rm(DIR, { recursive: true, force: true })
    for (const folder of PROJECT_FOLDERS) await mkdir(join(DIR, folder), { recursive: true })
    await saveProject(DIR, buildAusloeserMini())
    await rm(join(DIR, '.backups'), { recursive: true, force: true })
  })
}

describe('Testspiel „Auslöser Mini“ wird automatisch durchgespielt', () => {
  async function load() {
    const data = await readProject(DIR)
    const lang = { language: 'de' as const, fallbackLanguage: 'de' as const }
    const page = (s: GameState) => data.pages.find((p) => p.id === s.pageId)!
    const press = (s: GameState, name: string): GameState => {
      const el = page(s).elements.find((e) => e.name === name) as PageElement | undefined
      if (!el) throw new Error(`Button „${name}“ fehlt auf Seite „${page(s).name}“`)
      let next = followButton(data, s, el, lang)
      // Meldungen wie ein Spieler mit OK bestätigen – gemerkt für die Prüfung
      const seen = [...next.messages]
      while (next.messages.length > 0) next = dismissMessage(next)
      return Object.assign(next, { seen })
    }
    const value = (s: GameState, name: string) =>
      s.values[data.variables.variables.find((v) => v.name === name)!.id]
    return { data, lang, page, press, value }
  }

  it('ist sauber: Prüfen findet nur nichts', async () => {
    const { data } = await load()
    expect(checkFlow(data)).toEqual([])
    expect(checkProjectFormulas(data, 'de')).toEqual([])
    expect(checkMedia(data)).toEqual([])
    expect(checkObjects(data)).toEqual([])
  })

  it('Kamera kaufen, Shootings, Miete alle 7 Tage, Versicherung am Monatsersten', async () => {
    const { data, lang, page, press, value } = await load()
    let s = startGame(data, undefined, lang)
    expect(page(s).name).toBe('Titel')
    s = press(s, 'Neues Spiel')
    expect(page(s).name).toBe('Studio')
    expect(value(s, 'geld')).toBe(300)

    // Ohne Kamera kein Shooting – nur der Hinweis
    s = press(s, 'Shooting')
    expect((s as GameState & { seen: string[] }).seen[0]).toContain('Ohne Kamera')
    expect(page(s).name).toBe('Studio')

    s = press(s, 'Zum Shop')
    s = press(s, 'Kaufen')
    expect(page(s).name).toBe('Studio') // „Zurück“-Kasten
    expect(value(s, 'geld')).toBe(50)
    expect(value(s, 'kamera')).toBe(true)

    // Ein Arbeitstag: vier Shootings (Morgen → Mittag → Abend → Nacht → nächster Morgen)
    for (let i = 0; i < 4; i++) s = press(s, 'Shooting')
    expect(value(s, 'ruf')).toBe(40)
    expect(value(s, 'geld')).toBe(50 + 80 + 90 + 100 + 110)
    expect(s.values['$day']).toBe(1) // nächster Morgen

    // Bis Tag 7 schlafen → Miete 300 €
    const before = value(s, 'geld') as number
    for (let tag = 2; tag < 6; tag++) s = press(s, 'Schlafen') // Tag 2 → Tag 6
    expect(value(s, 'geld')).toBe(before)
    s = press(s, 'Schlafen')
    expect((s as GameState & { seen: string[] }).seen.join(' ')).toContain('Studiomiete')
    expect(value(s, 'geld')).toBe(before - 300)
    expect(page(s).name).toBe('Studio')

    // Bis zum 1. Februar: Versicherung 40 € (und weitere Mieten)
    let insurance = false
    while (!insurance && (s.values['$day'] as number) < 40) {
      s = press(s, 'Shooting') // verdient genug, um nicht pleite zu gehen
      s = press(s, 'Schlafen')
      insurance = ((s as GameState & { seen: string[] }).seen ?? []).some((m) =>
        m.includes('Versicherung'),
      )
    }
    expect(insurance).toBe(true)
  })

  it('Pleite: zu wenig verdient → Miete → Regel schickt auf „Pleite“ → Hauptmenü', async () => {
    const { data, lang, page, press, value } = await load()
    let s = startGame(data, undefined, lang)
    s = press(s, 'Neues Spiel')
    s = press(s, 'Zum Shop')
    s = press(s, 'Kaufen')
    for (let day = 1; day < 7; day++) s = press(s, 'Schlafen')
    expect(value(s, 'geld')).toBe(50 - 300)
    expect(page(s).name).toBe('Pleite')
    s = press(s, 'Zum Hauptmenü')
    expect(page(s).name).toBe('Titel')
    // Neues Spiel setzt alles zurück
    s = press(s, 'Neues Spiel')
    expect(value(s, 'geld')).toBe(300)
    expect(value(s, 'kamera')).toBe(false)
  })

  it('Einstellungsmenü: Regler und Schalter ändern die Einstellungen des Spielers', async () => {
    const { data, lang, page, press } = await load()
    let s = startGame(data, undefined, lang)
    s = press(s, 'Einstellungen')
    expect(page(s).name).toBe('Einstellungen')
    const slider = page(s).elements.find((e) => e.name === 'Musik')!
    const toggle = page(s).elements.find((e) => e.name === 'Untertitel')!
    expect(readSetting(s.values, 'lautstaerke_musik', data)).toBe(80)
    s = setValueByName(data, s, (slider.props as { target: string }).target, 35, lang)
    s = setValueByName(data, s, (toggle.props as { target: string }).target, false, lang)
    expect(readSetting(s.values, 'lautstaerke_musik', data)).toBe(35)
    expect(readSetting(s.values, 'untertitel', data)).toBe(false)
    s = press(s, 'Fertig')
    expect(page(s).name).toBe('Titel')
  })

  it('Kameraladen: „Profi kaufen“ läuft über den eigenen Eintrag im Kasten „Kamera kaufen“', async () => {
    const { data, lang, page, press, value } = await load()
    let s = startGame(data, undefined, lang)
    s = press(s, 'Neues Spiel')
    const geld = data.variables.variables.find((v) => v.name === 'geld')!.id
    s = { ...s, values: { ...s.values, [geld]: 1000 } }
    s = press(s, 'Zum Shop')
    s = press(s, 'Profi kaufen')
    expect(page(s).name).toBe('Studio')
    expect(value(s, 'geld')).toBe(100)
    expect(value(s, 'profi')).toBe(true)
    expect(value(s, 'kamera')).toBe(true)
    s = press(s, 'Shooting')
    expect(value(s, 'geld')).toBe(100 + 80 + 50)
  })

  it('Kameraladen: Wiederholer zeigt alle Kameras, ein Kasten kauft die angeklickte', async () => {
    const { data, lang, page, press, value } = await load()
    let s = startGame(data, undefined, lang)
    s = press(s, 'Neues Spiel')
    s = press(s, 'Kameraladen')
    expect(page(s).name).toBe('Kameraladen')
    const buttons = () =>
      expandRepeaters(data, s.values, page(s))
        .map((r) => r.element)
        .filter((e) => e.name === 'Kamera kaufen')
    // Sortiert nach Preis, alle drei noch nicht gekauft
    const keys = () => buttons().map((b) => data.objects.find((o) => o.id === b.context)!.key)
    expect(keys()).toEqual(['kompakt', 'spiegelreflex', 'vollformat'])
    // Vollformat ist zu teuer → nur der Hinweis mit Name und Preis
    let next = followButton(data, s, buttons()[2]!, lang)
    expect(next.messages[0]).toBe('Vollformat kostet 1.500 € – du hast nur 300 €.')
    // Kompaktkamera kaufen
    next = followButton(data, s, buttons()[0]!, lang)
    expect(next.messages[0]).toBe('Kompaktkamera gekauft! Restguthaben 150 €.')
    while (next.messages.length > 0) next = dismissMessage(next)
    s = next
    expect(value(s, 'geld')).toBe(150)
    expect(value(s, 'kamera')).toBe(true)
    expect(gameEnvironment(data, s.values).get('kompakt.besitzt')).toBe(true)
    expect(keys()).toEqual(['spiegelreflex', 'vollformat'])
    s = press(s, 'Zurück ins Studio')
    expect(page(s).name).toBe('Studio')
  })

  it('Etappe 6: Erfolg, Dialog mit Anna, Inventar, Zufall und Verlauf', async () => {
    const { data, lang, page, press, value } = await load()
    const env = (st: GameState) => gameEnvironment(data, st.values)
    let s = startGame(data, undefined, lang)
    s = press(s, 'Neues Spiel')
    const erfolg = data.achievements.achievements.find((a) => a.key === 'erstes_shooting')!
    expect(isUnlocked(s.values, erfolg.id)).toBe(false)
    // Ohne Kamera: Anna fragt, „Gerne!“ ist ausgeblendet
    s = press(s, 'Anna ansprechen')
    expect(s.dialog).toBeDefined()
    s = answerDialog(data, s, 'anein', lang)
    expect(s.dialog).toBeUndefined()
    expect(page(s).name).toBe('Studio')
    // Kamera kaufen, erstes Shooting → Erfolg freigeschaltet
    s = press(s, 'Zum Shop')
    s = press(s, 'Kaufen')
    s = press(s, 'Shooting')
    expect(isUnlocked(s.values, erfolg.id)).toBe(true)
    expect(env(s).get('erfolge_punkte')).toBe(10)
    // Annas Auftrag: Geld, Sympathie, Akku im Inventar
    const vorher = value(s, 'geld') as number
    s = press(s, 'Anna ansprechen')
    s = answerDialog(data, s, 'ajaa', lang)
    while (s.messages.length > 0) s = dismissMessage(s)
    expect(value(s, 'geld')).toBe(vorher + 50)
    expect(env(s).get('anna.sympathie')).toBe(15)
    const akku = data.objects.find((o) => o.key === 'akku')!
    expect(inventoryCount(s.values, akku.id)).toBe(1)
    // Straßenfotos: 70 % klappt, 30 % Panne
    try {
      setRandomSource(() => 0.1)
      const g = value(s, 'geld') as number
      s = press(s, 'Straßenfotos')
      expect(value(s, 'geld')).toBe(g + 20)
      setRandomSource(() => 0.9)
      const t = press(s, 'Straßenfotos') as GameState & { seen: string[] }
      expect(t.seen).toEqual(['Mist – die Speicherkarte ist voll.'])
      expect(value(t, 'geld')).toBe(g + 20)
    } finally {
      setRandomSource()
    }
    // Kontostand-Verlauf wird mitgeschrieben
    expect(historySources(data)).toContainEqual({ mode: 'day', name: 'geld' })
    const chart = page(s).elements.find((e) => e.name === 'Kontostand')!
    const punkte = chartData(data, s.values, chart.props as unknown as ChartProps, 'de')
    expect(punkte.length).toBeGreaterThan(0)
    expect(punkte.at(-1)!.value).toBe(value(s, 'geld'))
  })
})
