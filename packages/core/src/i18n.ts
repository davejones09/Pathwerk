/**
 * Grundregel 8: Jeder Text in einem Spiel ist übersetzbar und wird
 * als Objekt mit einem Feld pro Sprache gespeichert.
 */
export const SUPPORTED_LANGUAGES = ['de', 'en', 'es'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'de'

export type LocalizedText = Partial<Record<Language, string>>

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
}

/** Erzeugt einen übersetzbaren Text, z. B. `localized('Hallo', 'de')`. */
export function localized(text: string, language: Language = DEFAULT_LANGUAGE): LocalizedText {
  return { [language]: text }
}

/**
 * Liefert den Text in der gewünschten Sprache.
 * Fehlt er, wird auf die Ausweichsprache und danach auf irgendeine vorhandene Sprache zurückgegriffen.
 */
export function resolveText(
  text: LocalizedText,
  language: Language,
  fallback: Language = DEFAULT_LANGUAGE,
): string {
  const direct = text[language] ?? text[fallback]
  if (direct !== undefined) return direct
  for (const lang of SUPPORTED_LANGUAGES) {
    const value = text[lang]
    if (value !== undefined) return value
  }
  return ''
}

/** Welche Sprachen bei einem Text noch fehlen (für die spätere Übersetzungs-Prüfung). */
export function missingLanguages(text: LocalizedText, required: readonly Language[]): Language[] {
  return required.filter((lang) => !text[lang] || text[lang]?.trim() === '')
}
