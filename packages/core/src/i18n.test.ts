import { describe, expect, it } from 'vitest'
import { isLanguage, localized, missingLanguages, resolveText } from './i18n'

describe('übersetzbare Texte', () => {
  it('liefert die gewünschte Sprache', () => {
    const text = { de: 'Hallo', en: 'Hello', es: 'Hola' }
    expect(resolveText(text, 'es')).toBe('Hola')
  })

  it('fällt auf Deutsch zurück, wenn eine Übersetzung fehlt', () => {
    expect(resolveText(localized('Kamerashop'), 'en')).toBe('Kamerashop')
  })

  it('nimmt notfalls irgendeine vorhandene Sprache', () => {
    expect(resolveText({ es: 'Tienda' }, 'en')).toBe('Tienda')
    expect(resolveText({}, 'de')).toBe('')
  })

  it('findet fehlende Übersetzungen', () => {
    expect(missingLanguages({ de: 'Ja', en: ' ' }, ['de', 'en', 'es'])).toEqual(['en', 'es'])
  })

  it('erkennt unterstützte Sprachen', () => {
    expect(isLanguage('es')).toBe(true)
    expect(isLanguage('fr')).toBe(false)
  })
})
