/**
 * Sichere Namen für Dateien und Ordner – funktionieren auf Windows und macOS gleich.
 */

const UMLAUTS: Record<string, string> = {
  ä: 'ae',
  ö: 'oe',
  ü: 'ue',
  Ä: 'Ae',
  Ö: 'Oe',
  Ü: 'Ue',
  ß: 'ss',
  ẞ: 'SS',
}

// Namen, die Windows für Geräte reserviert hat
const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** Ersetzt Umlaute (ä → ae) und entfernt Akzente (é → e). */
export function replaceSpecialLetters(text: string): string {
  return text
    .replace(/[äöüÄÖÜßẞ]/g, (ch) => UMLAUTS[ch] ?? ch)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

/**
 * Ordnername für ein Projekt: Groß-/Kleinschreibung und Leerzeichen bleiben,
 * Umlaute werden ersetzt, verbotene Zeichen entfernt.
 * Beispiel: „Auslöser: Mini?“ → „Ausloeser Mini“
 */
export function projectFolderName(name: string, fallback = 'Projekt'): string {
  let result = replaceSpecialLetters(name)
    .replace(/[<>:"/\\|?*]/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
  if (result.length > 80) result = result.slice(0, 80).trim()
  if (result === '') return fallback
  if (RESERVED_WINDOWS_NAMES.test(result)) return `${result}_`
  return result
}

/**
 * Kurzer Dateiname für Medien: klein, ä → ae, Leerzeichen → _, nur a–z, 0–9, _ und -.
 * Beispiel: „Kamera Größe 2“ → „kamera_groesse_2“
 */
export function safeFileStem(text: string, fallback = 'datei'): string {
  const result = replaceSpecialLetters(text)
    .toLowerCase()
    .replace(/[\s.]+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 60)
  return result === '' ? fallback : result
}
