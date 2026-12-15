import type { Language } from '../i18n'

/** Alle Fehlerarten der Formelsprache – Meldungen in DE/EN/ES (Grundregel 7). */
export type FormulaErrorCode =
  | 'empty'
  | 'unexpectedChar'
  | 'unclosedString'
  | 'unexpectedToken'
  | 'unexpectedEnd'
  | 'missingParen'
  | 'missingBracket'
  | 'unknownName'
  | 'unknownFunction'
  | 'argCount'
  | 'wrongType'
  | 'divisionByZero'
  | 'notAssignable'
  | 'notAnAction'
  | 'unclosedBrace'
  | 'readOnly'

export type FormulaErrorParams = Record<string, string | number>

export class FormulaError extends Error {
  constructor(
    readonly code: FormulaErrorCode,
    /** Stelle in der Formel (Zeichen von … bis), damit der Editor sie markieren kann */
    readonly start: number,
    readonly end: number,
    readonly params: FormulaErrorParams = {},
  ) {
    super(formulaErrorMessage(code, params, 'de'))
    this.name = 'FormulaError'
  }

  /** Meldung in der gewünschten Sprache */
  messageIn(language: Language): string {
    return formulaErrorMessage(this.code, this.params, language)
  }
}

const MESSAGES: Record<FormulaErrorCode, Record<Language, string>> = {
  empty: {
    de: 'Die Formel ist leer.',
    en: 'The formula is empty.',
    es: 'La fórmula está vacía.',
  },
  unexpectedChar: {
    de: 'Das Zeichen „{char}“ kenne ich hier nicht.',
    en: 'Unexpected character “{char}”.',
    es: 'No reconozco el carácter «{char}».',
  },
  unclosedString: {
    de: 'Ein Text wurde mit Anführungszeichen begonnen, aber nicht beendet.',
    en: 'A text was opened with a quote but never closed.',
    es: 'Un texto empieza con comillas pero no se cierra.',
  },
  unexpectedToken: {
    de: '„{found}“ passt an dieser Stelle nicht.',
    en: '“{found}” doesn’t fit here.',
    es: '«{found}» no encaja aquí.',
  },
  unexpectedEnd: {
    de: 'Die Formel hört zu früh auf – hier fehlt noch etwas.',
    en: 'The formula ends too early – something is missing.',
    es: 'La fórmula termina antes de tiempo; falta algo.',
  },
  missingParen: {
    de: 'Hier fehlt eine schließende Klammer „)“.',
    en: 'A closing bracket “)” is missing.',
    es: 'Falta un paréntesis de cierre «)».',
  },
  missingBracket: {
    de: 'Hier fehlt eine schließende eckige Klammer „]“.',
    en: 'A closing bracket “]” is missing.',
    es: 'Falta un corchete de cierre «]».',
  },
  unknownName: {
    de: 'Unbekannter Name „{name}“.{hint}',
    en: 'Unknown name “{name}”.{hint}',
    es: 'Nombre desconocido «{name}».{hint}',
  },
  unknownFunction: {
    de: 'Die Funktion „{name}“ gibt es nicht.{hint}',
    en: 'There is no function “{name}”.{hint}',
    es: 'No existe la función «{name}».{hint}',
  },
  argCount: {
    de: '„{name}“ braucht {expected} Angaben in den Klammern, hier sind es {found}.',
    en: '“{name}” needs {expected} values in brackets, found {found}.',
    es: '«{name}» necesita {expected} valores entre paréntesis; hay {found}.',
  },
  wrongType: {
    de: 'Hier wird {expected} gebraucht, aber es ist {found}.',
    en: 'Expected {expected} here, but got {found}.',
    es: 'Aquí se necesita {expected}, pero hay {found}.',
  },
  divisionByZero: {
    de: 'Teilen durch 0 geht nicht.',
    en: 'Can’t divide by 0.',
    es: 'No se puede dividir entre 0.',
  },
  notAssignable: {
    de: 'Links vom „=“ muss der Name eines Werts stehen, z. B. „geld = 100“.',
    en: 'The left side of “=” must be the name of a value, e.g. “money = 100”.',
    es: 'A la izquierda de «=» debe ir el nombre de un valor, p. ej. «dinero = 100».',
  },
  notAnAction: {
    de: 'Eine Aktion ändert einen Wert, z. B. „geld -= 500“ oder „ruf = 10“.',
    en: 'An action changes a value, e.g. “money -= 500” or “fame = 10”.',
    es: 'Una acción cambia un valor, p. ej. «dinero -= 500» o «fama = 10».',
  },
  unclosedBrace: {
    de: 'Eine „{“ im Text wird nicht mit „}“ geschlossen. Für eine echte Klammer „{{“ schreiben.',
    en: 'A “{” in the text is never closed with “}”. Write “{{” for a literal brace.',
    es: 'Una «{» del texto no se cierra con «}». Escribe «{{» para una llave literal.',
  },
  readOnly: {
    de: '„{name}“ wird von Pathwerk selbst gezählt und lässt sich nicht direkt ändern.',
    en: '“{name}” is managed by Pathwerk and can’t be changed directly.',
    es: '«{name}» lo gestiona Pathwerk y no se puede cambiar directamente.',
  },
}

const HINTS: Record<Language, string> = {
  de: ' Meintest du „{suggestion}“?',
  en: ' Did you mean “{suggestion}”?',
  es: ' ¿Querías decir «{suggestion}»?',
}

const TYPE_NAMES: Record<string, Record<Language, string>> = {
  number: { de: 'eine Zahl', en: 'a number', es: 'un número' },
  text: { de: 'ein Text', en: 'a text', es: 'un texto' },
  bool: { de: 'Ja/Nein', en: 'yes/no', es: 'sí/no' },
  list: { de: 'eine Liste', en: 'a list', es: 'una lista' },
}

function fill(template: string, params: FormulaErrorParams): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(params[key] ?? ''))
}

export function formulaErrorMessage(
  code: FormulaErrorCode,
  params: FormulaErrorParams,
  language: Language,
): string {
  const p: FormulaErrorParams = { ...params }
  p['hint'] = params['suggestion'] ? fill(HINTS[language], params) : ''
  for (const key of ['expected', 'found'] as const) {
    const v = params[key]
    if (typeof v === 'string' && TYPE_NAMES[v]) p[key] = TYPE_NAMES[v][language]
  }
  return fill(MESSAGES[code][language], p)
}
