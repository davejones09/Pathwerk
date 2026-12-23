/**
 * Grundregel 5: Jede Projektdatei trägt eine Versionsnummer.
 * Wird das Format geändert, wird diese Zahl erhöht und eine Migration geschrieben.
 */
export const FORMAT_VERSIONS = {
  /** projekt.json – Version 2: Seitenreihenfolge `pageOrder` (Etappe 2) */
  /** Version 3: Standard-Klicksound (Etappe 5c); Version 4: Seitenübergang (5e) */
  project: 5,
  /** medien.json – Version 2: Ordner im Medien-Reiter (Etappe 5a); Version 3: Untertitel (5f) */
  media: 3,
  /** seiten/<id>.json – Version 2: Verankerung und Gruppe (Etappe 2b); Version 3: Button-Ziel `target` (Etappe 3); Version 4: Seitenhöhe, mitwachsende Texte; Version 5: Sichtbarkeit, Button-Bedingung und -Aktionen (Etappe 4); Version 6: Button-Ziel kann ein Logik-Knoten sein (Etappe 4d); Version 7: Bilder/Videos mit gesperrtem Seitenverhältnis; Version 8: Layout-Vorlagen und Stile (Etappe 4½); Version 9: Musik je Seite (Etappe 5b); Version 10: Klicksound je Button (5c); Version 11: Video-Musik + Effekte (5d); Version 12: Animationen + Übergänge (5e); Version 13: Schieberegler/Schalter (5f) */
  page: 23,
  /** farben.json – Farbbibliotheken des Projekts (Etappe 3) */
  colors: 1,
  /** ablauf.json – Positionen im Node-Editor (Etappe 3) */
  flow: 2,
  /** variablen.json – Variablen (Etappe 4) */
  variables: 1,
  /** kalender.json – Spielzeit, Kalender und wiederkehrende Ereignisse (Etappe 4g); Version 2: Datumsformat */
  calendar: 2,
  /** knoten/<id>.json – Logik-Knoten im Ablauf (Etappe 4d) */
  node: 3,
  /** regeln/<id>.json – globale Regeln (Etappe 4e) */
  rule: 1,
  /** vorlagen/<id>.json – Layout-Vorlagen (Etappe 4½) */
  template: 1,
  /** stile.json – Button- und Text-Stile (Etappe 4½) */
  styles: 1,
  /** arten/<id>.json – Arten von Objekten (Personen, Orte & Objekte) */
  objectType: 1,
  /** figuren/<id>.json – Figuren (Etappe 6e) */
  character: 1,
  /** erfolge.json – Erfolge (Etappe 6f) */
  achievements: 1,
  /** objekte/<id>.json */
  object: 1,
} as const

/** Version des Projektformats (projekt.json). */
export const FORMAT_VERSION = FORMAT_VERSIONS.project

export interface VersionedFile {
  formatVersion: number
}

export type FormatCheck =
  | { status: 'current' }
  | { status: 'needs-migration'; from: number }
  | { status: 'too-new'; version: number }
  | { status: 'invalid' }

/** Prüft, ob eine geladene Datei zur aktuellen Pathwerk-Version passt. */
export function checkFormat(data: unknown, current: number = FORMAT_VERSION): FormatCheck {
  if (typeof data !== 'object' || data === null) return { status: 'invalid' }
  const version = (data as Partial<VersionedFile>).formatVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { status: 'invalid' }
  }
  if (version === current) return { status: 'current' }
  if (version < current) return { status: 'needs-migration', from: version }
  return { status: 'too-new', version }
}
