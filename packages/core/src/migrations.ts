import { checkFormat, FORMAT_VERSION } from './format'

/**
 * Grundregel 5: Ändert sich das Speicherformat, kommt hier eine Migration dazu,
 * die alte Dateien automatisch beim Öffnen auf den neuen Stand bringt.
 * Jede Migration hebt genau eine Version an (from → from + 1).
 */
export interface Migration {
  from: number
  description: string
  migrate(data: Record<string, unknown>): Record<string, unknown>
}

/** Alle Migrationen für projekt.json. */
export const PROJECT_MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    description: 'Etappe 2: Seitenreihenfolge ergänzt',
    migrate: (data) => ({ ...data, pageOrder: [] }),
  },
  {
    from: 2,
    description: 'Etappe 5c: Standard-Klicksound (noch keiner)',
    migrate: (data) => ({ ...data, clickSound: null }),
  },
  {
    from: 3,
    description: 'Etappe 5e: Seitenübergang (bisherige Projekte: ohne Übergang)',
    migrate: (data) => ({ ...data, transition: { kind: 'none', duration: 350 } }),
  },
  {
    from: 4,
    description:
      'Davids Wunsch: Standard-Eckrundung für Bilder und Videos (25 px; vorhandene Elemente bleiben)',
    migrate: (data) => ({ ...data, mediaRadius: 25 }),
  },
]

export type MigrationResult =
  | { ok: true; data: Record<string, unknown>; migratedFrom: number | null }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'too-new'; version: number }
  | { ok: false; reason: 'missing-migration'; from: number }

export function migrateFile(
  input: unknown,
  migrations: readonly Migration[] = PROJECT_MIGRATIONS,
  target: number = FORMAT_VERSION,
): MigrationResult {
  const check = checkFormat(input, target)
  if (check.status === 'invalid') return { ok: false, reason: 'invalid' }

  let data = { ...(input as Record<string, unknown>) }
  let version = data['formatVersion'] as number
  if (version > target) return { ok: false, reason: 'too-new', version }

  const startVersion = version
  while (version < target) {
    const step = migrations.find((m) => m.from === version)
    if (!step) return { ok: false, reason: 'missing-migration', from: version }
    data = { ...step.migrate(data), formatVersion: version + 1 }
    version += 1
  }
  return { ok: true, data, migratedFrom: startVersion === target ? null : startVersion }
}

/** Alle Migrationen für Seiten (seiten/<id>.json). */
export const PAGE_MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    description: 'Etappe 2b: Verankerung und Gruppen für jedes Element',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => ({
        ...el,
        anchor: { horizontal: 'center', vertical: 'center' },
        groupId: null,
      })),
    }),
  },
  {
    from: 2,
    description: 'Etappe 3: Buttons bekommen ein Ziel (noch nicht verbunden)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'button'
          ? { ...el, props: { target: null, ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 3,
    description: 'Etappe 3: Seiten können länger sein (scrollen), Texte wachsen mit',
    migrate: (data) => ({
      ...data,
      height: null,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'text'
          ? { ...el, props: { autoHeight: true, ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 4,
    description: 'Etappe 4: Sichtbar-wenn an jedem Element, Bedingung und Aktionen an Buttons',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => {
        const next: Record<string, unknown> = { visibleIf: '', ...el }
        if (el['type'] === 'button') {
          next['props'] = {
            enabledIf: '',
            whenDisabled: 'grey',
            disabledHint: {},
            actions: [],
            ...(el['props'] as Record<string, unknown>),
          }
        }
        return next
      }),
    }),
  },
  {
    from: 5,
    description: 'Etappe 4d: Button-Ziel darf auch ein Logik-Knoten sein (nichts umzubauen)',
    migrate: (data) => data,
  },
  {
    from: 6,
    description:
      'Davids Wunsch: Bilder und Videos behalten beim Größe-Ändern ihr Seitenverhältnis (abschaltbar)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'image' || el['type'] === 'video'
          ? { ...el, props: { lockRatio: true, ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 7,
    description:
      'Etappe 4½: Layout-Vorlagen (Seite kann eine Vorlage benutzen) und Button-/Text-Stile',
    migrate: (data) => ({
      ...data,
      templateId: null,
      backgroundLinked: false,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => {
        const next: Record<string, unknown> = { fromTemplate: null, ...el }
        if (el['type'] === 'button' || el['type'] === 'text') {
          next['props'] = {
            styleId: null,
            styleOverrides: [],
            ...(el['props'] as Record<string, unknown>),
          }
        }
        return next
      }),
    }),
  },
  {
    from: 8,
    description: 'Etappe 5b: Musik je Seite (Standard: Musik läuft weiter)',
    migrate: (data) => ({
      ...data,
      music: { mode: 'keep', tracks: [], shuffle: false, loop: true, fade: 1000 },
    }),
  },
  {
    from: 9,
    description: 'Etappe 5c: Klicksound je Button (Standard des Projekts)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'button'
          ? { ...el, props: { clickSound: 'default', ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 10,
    description:
      'Etappe 5d: Effekte (Verwacklung, Qualität) für Bilder/Videos; Musik während Videos wird leiser',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => {
        const props = el['props'] as Record<string, unknown>
        if (el['type'] === 'image') return { ...el, props: { shake: '', quality: '', ...props } }
        if (el['type'] === 'video')
          return { ...el, props: { shake: '', quality: '', musicDuring: 'duck', ...props } }
        return el
      }),
    }),
  },
  {
    from: 11,
    description:
      'Etappe 5e: Animationen (keine) und Seitenübergang je Button (Standard des Projekts)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => ({
        animation: { kind: 'none', delay: 0, duration: 500 },
        ...el,
        ...(el['type'] === 'button'
          ? { props: { transition: 'default', ...(el['props'] as Record<string, unknown>) } }
          : {}),
      })),
    }),
  },
  {
    from: 12,
    description:
      'Etappe 5f: neue Element-Arten Schieberegler und Schalter (alte Seiten unverändert)',
    migrate: (data) => data,
  },
  {
    from: 13,
    description: 'Davids Wunsch: Eckrundung auch für Videos (vorhandene Videos bleiben eckig)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'video'
          ? { ...el, props: { borderRadius: 0, ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 14,
    description: 'Personen, Orte & Objekte: „Gilt für“ an Seite und Elementen (vorher: keins)',
    migrate: (data) => ({
      ...data,
      context: null,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => ({
        ...el,
        context: null,
      })),
    }),
  },
  {
    from: 15,
    description: 'Personen, Orte & Objekte: Bilder können aus einem Objekt kommen (vorher: Datei)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'image'
          ? { ...el, props: { fromObject: null, ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 16,
    description:
      'Etappe 6a: „Erscheint mit … %“ an jedem Element, Gewichte im Zufalls-Medium (vorher: gleich oft)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => {
        const next: Record<string, unknown> = { ...el, chance: '' }
        if (el['type'] === 'randomMedia') {
          const props = el['props'] as Record<string, unknown>
          const ids = (props['assetIds'] as unknown[] | undefined) ?? []
          next['props'] = { ...props, weights: ids.map(() => '') }
        }
        return next
      }),
    }),
  },
  {
    from: 17,
    description: 'Davids Wunsch: Bildrauschen als Effekt an Bildern und Videos (vorher: keins)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        ['image', 'video', 'randomMedia', 'levelImage'].includes(el['type'] as string)
          ? { ...el, props: { noise: '', ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 18,
    description: 'Davids Wunsch: Effekte umkehrbar (vorher: immer normale Richtung)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        ['image', 'video', 'randomMedia', 'levelImage'].includes(el['type'] as string)
          ? {
              ...el,
              props: {
                shakeInvert: false,
                qualityInvert: false,
                noiseInvert: false,
                ...(el['props'] as Record<string, unknown>),
              },
            }
          : el,
      ),
    }),
  },
  {
    from: 19,
    description: 'Davids Wunsch: Buttons mit weiteren Klick-Bedingungen und je eigenem Hinweis',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'button'
          ? { ...el, props: { moreConditions: [], ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 20,
    description: 'Davids Wunsch: Erscheinen beim Betreten oder per Klick in Reihenfolge',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) => ({
        ...el,
        animation: {
          trigger: 'enter',
          step: 1,
          ...((el['animation'] as Record<string, unknown> | undefined) ?? {}),
        },
      })),
    }),
  },
  {
    from: 21,
    description: 'Davids Wunsch: Text-Buttons im Text (bisher keine)',
    migrate: (data) => ({
      ...data,
      elements: ((data['elements'] as Record<string, unknown>[] | undefined) ?? []).map((el) =>
        el['type'] === 'text'
          ? { ...el, props: { links: [], ...(el['props'] as Record<string, unknown>) } }
          : el,
      ),
    }),
  },
  {
    from: 22,
    description:
      'Prüfstein: „Beim Betreten: Logik-Kasten starten“ und „Beim Wiederkommen überspringen bis Klick Nr.“',
    migrate: (data) => ({ ...data, onEnter: null, revisitStep: 0 }),
  },
]

/** medien.json */
export const MEDIA_MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    description: 'Etappe 5a: Ordner im Medien-Reiter (leere, selbst angelegte Ordner)',
    migrate: (data) => ({ ...data, folders: [] }),
  },
  {
    from: 2,
    description: 'Etappe 5f: Videos können Untertitel haben (bisher keine)',
    migrate: (data) => data,
  },
]

/** kalender.json */
export const CALENDAR_MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    description:
      'Davids Wunsch: Datumsformat frei wählbar (ohne Wochentag, damit nichts doppelt steht)',
    migrate: (data) => ({
      ...data,
      settings: { dateFormat: 'TT.MM.JJJJ', ...(data['settings'] as Record<string, unknown>) },
    }),
  },
]

export const NODE_MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    description:
      'Davids Wunsch: „Werte ändern“ mit mehreren Einträgen (je Eintrag eigener Ein- und Ausgang)',
    migrate: (data) => {
      if (data['type'] !== 'actions') return data
      const props = (data['props'] as Record<string, unknown> | undefined) ?? {}
      const { actions, ...rest } = props
      // Der bisherige Ausgang „out“ wird der erste Eintrag – Verbindungen bleiben erhalten
      return {
        ...data,
        props: { ...rest, entries: [{ id: 'out', name: '', actions: actions ?? [] }] },
      }
    },
  },
  {
    from: 2,
    description: 'Personen, Orte & Objekte: „Gilt für“ an Kästen und Einträgen (vorher: keins)',
    migrate: (data) => {
      const props = (data['props'] as Record<string, unknown> | undefined) ?? {}
      const entries = props['entries'] as Record<string, unknown>[] | undefined
      return {
        ...data,
        context: null,
        props: Array.isArray(entries)
          ? { ...props, entries: entries.map((e) => ({ ...e, context: null })) }
          : props,
      }
    },
  },
]

/** ablauf.json */
export const FLOW_MIGRATIONS: readonly Migration[] = [
  {
    from: 1,
    description: 'Davids Wunsch: Kapitel als Tabs im Ablauf, Rahmen, Kapitelsprünge',
    migrate: (data) => ({
      tabs: [{ id: 'tab_1', name: 'Kapitel 1' }],
      tabOf: {},
      frames: [],
      crossChapter: [],
      chapterJumps: [],
      ...data,
    }),
  },
]
