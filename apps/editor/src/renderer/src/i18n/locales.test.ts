import { describe, expect, it } from 'vitest'
import de from './locales/de.json'
import en from './locales/en.json'
import es from './locales/es.json'

// Jeder Text muss in allen drei Sprachen vorhanden sein
function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('Sprachdateien', () => {
  const german = keys(de).sort()

  it.each([
    ['Englisch', en],
    ['Spanisch', es],
  ])('%s hat dieselben Texte wie Deutsch', (_name, file) => {
    expect(keys(file).sort()).toEqual(german)
  })

  it('hat keine leeren Texte', () => {
    for (const file of [de, en, es]) {
      const values = JSON.stringify(file)
      expect(values).not.toContain('""')
    }
  })
})
