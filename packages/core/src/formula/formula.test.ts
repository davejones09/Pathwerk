import { describe, expect, it } from 'vitest'
import {
  checkFormula,
  completionsAt,
  computeAssignment,
  evaluate,
  evaluateCondition,
  formatValue,
  FormulaError,
  formulaUsage,
  isValidName,
  mapEnvironment,
  parseFormula,
  renameInFormula,
  renameInTemplate,
  renderTemplate,
  type Value,
} from './index'

const env = mapEnvironment({
  geld: 1500,
  preis: 499.5,
  ruf: 42,
  tag: 14,
  name: 'Lena',
  'kamera.foto': 3,
  premium: true,
  inventar: ['Stativ', 'Blitz'],
})

const calc = (src: string): Value => evaluate(parseFormula(src), env)

function error(fn: () => unknown): FormulaError {
  try {
    fn()
  } catch (e) {
    if (e instanceof FormulaError) return e
    throw e
  }
  throw new Error('kein Fehler')
}

describe('Formeln rechnen', () => {
  it('Grundrechenarten mit Punkt vor Strich, Klammern, Potenz', () => {
    expect(calc('1 + 2 * 3')).toBe(7)
    expect(calc('(1 + 2) * 3')).toBe(9)
    expect(calc('2 ^ 3 ^ 2')).toBe(512)
    expect(calc('-2 ^ 2')).toBe(-4)
    expect(calc('10 / 4')).toBe(2.5)
    expect(calc('-3 % 7')).toBe(4)
    expect(calc('kamera.foto + ruf * 2')).toBe(87)
  })

  it('Vergleiche und Logik auf Deutsch und Englisch', () => {
    expect(calc('geld >= preis')).toBe(true)
    expect(calc('geld >= preis und ruf > 50')).toBe(false)
    expect(calc('geld >= preis and ruf > 40')).toBe(true)
    expect(calc('ruf > 50 oder premium')).toBe(true)
    expect(calc('nicht premium || tag % 7 == 0')).toBe(true)
    expect(calc('tag = 14')).toBe(true)
    expect(calc('tag <> 14')).toBe(false)
    expect(calc('wahr und not falsch')).toBe(true)
    expect(calc('name == "lena"')).toBe(true)
  })

  it('Funktionen (deutsch und englisch)', () => {
    expect(calc('wenn(tag % 7 == 0, 300, 0)')).toBe(300)
    expect(calc('if(premium, "Gold", "Silber")')).toBe('Gold')
    expect(calc('runden(preis)')).toBe(500)
    expect(calc('round(2.345; 2)')).toBe(2.35)
    expect(calc('max(1, ruf, 7)')).toBe(42)
    expect(calc('min([5, 3, 9])')).toBe(3)
    expect(calc('begrenzen(ruf + 100, 0, 100)')).toBe(100)
    expect(calc('länge(inventar)')).toBe(2)
    expect(calc('enthält(inventar, "blitz")')).toBe(true)
    expect(calc('contains(name, "en")')).toBe(true)
    // „wenn“ rechnet den falschen Zweig nicht aus
    expect(calc('wenn(falsch, 1 / 0, 5)')).toBe(5)
  })

  it('Texte und Listen', () => {
    expect(calc('"Hallo " + name')).toBe('Hallo Lena')
    expect(calc('„Tag " + tag')).toBe('Tag 14')
    expect(calc('inventar + "Objektiv"')).toEqual(['Stativ', 'Blitz', 'Objektiv'])
    expect(calc('inventar - "Stativ"')).toEqual(['Blitz'])
  })

  it('Aktionen', () => {
    expect(computeAssignment('geld -= preis', env)).toEqual({ target: 'geld', value: 1000.5 })
    expect(computeAssignment('ruf = ruf + 5', env)).toEqual({ target: 'ruf', value: 47 })
    expect(computeAssignment('inventar += "Akku"', env).value).toEqual(['Stativ', 'Blitz', 'Akku'])
    expect(error(() => computeAssignment('geld >= 5', env)).code).toBe('notAnAction')
    expect(error(() => computeAssignment('5 = geld', env)).code).toBe('notAssignable')
  })

  it('Bedingungen: leer = immer, kaputt = nein', () => {
    expect(evaluateCondition('', env)).toBe(true)
    expect(evaluateCondition('geld > 1000', env)).toBe(true)
    expect(evaluateCondition('geld >', env)).toBe(false)
  })
})

describe('Fehlermeldungen', () => {
  it('mit Stelle und Vorschlag in drei Sprachen', () => {
    const e = error(() => calc('gled + 5'))
    expect(e.code).toBe('unknownName')
    expect([e.start, e.end]).toEqual([0, 4])
    expect(e.messageIn('de')).toBe('Unbekannter Name „gled“. Meintest du „geld“?')
    expect(e.messageIn('en')).toBe('Unknown name “gled”. Did you mean “geld”?')
    expect(e.messageIn('es')).toContain('¿Querías decir «geld»?')
  })

  it('Schreibfehler werden verständlich gemeldet', () => {
    expect(error(() => parseFormula('(1 + 2')).code).toBe('missingParen')
    expect(error(() => parseFormula('1 +')).code).toBe('unexpectedEnd')
    expect(error(() => parseFormula('"offen')).code).toBe('unclosedString')
    expect(error(() => parseFormula('5 $ 3')).code).toBe('unexpectedChar')
    expect(error(() => parseFormula('  ')).code).toBe('empty')
    expect(error(() => calc('1 / (tag - 14)')).code).toBe('divisionByZero')
    expect(error(() => calc('runde(5)')).messageIn('de')).toContain('Meintest du „runden“?')
    expect(error(() => calc('abs(1, 2)')).messageIn('de')).toBe(
      '„abs“ braucht 1 Angaben in den Klammern, hier sind es 2.',
    )
    expect(error(() => calc('geld * name')).messageIn('de')).toBe(
      'Hier wird eine Zahl gebraucht, aber es ist ein Text.',
    )
  })

  it('checkFormula prüft ohne zu rechnen', () => {
    const known = ['geld', 'preis', 'ruf']
    expect(checkFormula('geld >= preis', 'expression', known, 'de')).toBeNull()
    expect(checkFormula('geld >= pries', 'expression', known, 'de')).toEqual({
      message: 'Unbekannter Name „pries“. Meintest du „preis“?',
      start: 8,
      end: 13,
    })
    expect(checkFormula('rufe += 1', 'action', known, 'de')?.message).toContain('„rufe“')
    expect(checkFormula('Konto: {geld:2} €', 'template', known, 'de')).toBeNull()
    expect(checkFormula('Konto: {gelt} €', 'template', known, 'de')?.start).toBe(8)
    expect(checkFormula('Konto: {geld', 'template', known, 'de')?.message).toContain('„}“')
  })
})

describe('Texte mit Werten', () => {
  it('Zahlen nach Spielsprache, Nachkommastellen, Ja/Nein, Listen', () => {
    expect(renderTemplate('Konto: {geld} €', env, 'de')).toBe('Konto: 1.500 €')
    expect(renderTemplate('Konto: {geld:2} €', env, 'en')).toBe('Konto: 1,500.00 €')
    expect(renderTemplate('Preis {preis}', env, 'de')).toBe('Preis 499,5')
    expect(renderTemplate('Premium: {premium}', env, 'es')).toBe('Premium: Sí')
    expect(renderTemplate('Dabei: {inventar}', env, 'de')).toBe('Dabei: Stativ, Blitz')
    expect(renderTemplate('{{geld}} kostet {wenn(ruf > 40, "wenig", "viel")}', env, 'de')).toBe(
      '{geld} kostet wenig',
    )
    expect(renderTemplate('Fehler {gelt}', env, 'de')).toBe('Fehler ⚠')
    // Prüfstein: eine kaputte Klammer legt nicht mehr den ganzen Text lahm
    expect(renderTemplate('{datum, wochentag}\nKonto: {geld}', env, 'de')).toBe('⚠\nKonto: 1.500')
    expect(renderTemplate('Offen {geld', env, 'de')).toBe('Offen {geld')
    expect(formatValue(1234567.891, 'de')).toBe('1.234.567,89')
  })
})

describe('Umbenennen und Vorschläge', () => {
  it('benennt nur echte Namen um', () => {
    expect(renameInFormula('geld >= geldbeutel + "geld"', 'geld', 'konto')).toBe(
      'konto >= geldbeutel + "geld"',
    )
    expect(renameInFormula('kamera.foto * 2', 'kamera', 'cam')).toBe('cam.foto * 2')
    expect(renameInTemplate('Geld: {geld} – {geld * 2} geld', 'geld', 'konto')).toBe(
      'Geld: {konto} – {konto * 2} geld',
    )
  })

  it('liest und schreibt', () => {
    expect(formulaUsage('geld -= preis', 'action')).toEqual({
      reads: ['preis', 'geld'],
      writes: ['geld'],
    })
    expect(formulaUsage('Hallo {name}, {ruf}', 'template').reads).toEqual(['name', 'ruf'])
  })

  it('schlägt Namen und Funktionen vor', () => {
    const c = completionsAt('geld >= pr', 10, ['geld', 'preis', 'ruf'])
    expect(c.from).toBe(8)
    expect(c.items.map((i) => i.label)).toEqual(['preis'])
    expect(completionsAt('we', 2, []).items[0]?.label).toBe('wenn')
  })

  it('erlaubte Namen', () => {
    expect(isValidName('geld')).toBe(true)
    expect(isValidName('kamera.foto')).toBe(true)
    expect(isValidName('größe_2')).toBe(true)
    expect(isValidName('2geld')).toBe(false)
    expect(isValidName('und')).toBe(false)
    expect(isValidName('max')).toBe(false)
    expect(isValidName('mein geld')).toBe(false)
  })
})
