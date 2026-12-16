import { customAlphabet } from 'nanoid'

/**
 * Grundregel 2: Jedes Ding im Projekt bekommt eine feste, unveränderliche ID.
 * Verweise zeigen immer auf IDs, nie auf Namen.
 */
export type Id = string & { readonly __brand: 'Id' }

/** Arten von Dingen, die eine ID bekommen. Das Präfix macht IDs beim Lesen verständlich. */
export const ID_PREFIX = {
  project: 'prj',
  page: 'pag',
  element: 'elm',
  node: 'nod',
  variable: 'var',
  table: 'tab',
  character: 'chr',
  rule: 'rul',
  asset: 'ast',
  achievement: 'ach',
  group: 'grp',
  library: 'lib',
  color: 'col',
  event: 'evt',
  template: 'tpl',
  style: 'sty',
  objectType: 'art',
  object: 'obj',
} as const

export type IdKind = keyof typeof ID_PREFIX

// Nur Kleinbuchstaben und Ziffern: sicher in Dateinamen auf Windows und macOS
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'
const ID_LENGTH = 12
const randomPart = customAlphabet(ALPHABET, ID_LENGTH)

const ID_PATTERN = new RegExp(
  `^(${Object.values(ID_PREFIX).join('|')})_[${ALPHABET}]{${ID_LENGTH}}$`,
)

/** Erzeugt eine neue ID, z. B. `pag_4f9k2m8x1q0z`. */
export function createId(kind: IdKind): Id {
  return `${ID_PREFIX[kind]}_${randomPart()}` as Id
}

/** Prüft, ob ein Wert eine gültige Pathwerk-ID ist (optional einer bestimmten Art). */
export function isId(value: unknown, kind?: IdKind): value is Id {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) return false
  return kind === undefined || value.startsWith(`${ID_PREFIX[kind]}_`)
}
