/**
 * Grundregel 5: Jede Projektdatei trägt eine Versionsnummer.
 * Wird das Format geändert, wird diese Zahl erhöht und eine Migration geschrieben.
 */
export const FORMAT_VERSION = 1

export interface VersionedFile {
  formatVersion: number
}

export type FormatCheck =
  | { status: 'current' }
  | { status: 'needs-migration'; from: number }
  | { status: 'too-new'; version: number }
  | { status: 'invalid' }

/** Prüft, ob eine geladene Datei zur aktuellen Pathwerk-Version passt. */
export function checkFormat(data: unknown): FormatCheck {
  if (typeof data !== 'object' || data === null) return { status: 'invalid' }
  const version = (data as Partial<VersionedFile>).formatVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { status: 'invalid' }
  }
  if (version === FORMAT_VERSION) return { status: 'current' }
  if (version < FORMAT_VERSION) return { status: 'needs-migration', from: version }
  return { status: 'too-new', version }
}
