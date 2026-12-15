import { describe, expect, it } from 'vitest'
import { migrateFile, type Migration } from './migrations'

const migrations: Migration[] = [
  {
    from: 1,
    description: 'titel → name',
    migrate: ({ titel, ...rest }) => ({ ...rest, name: titel }),
  },
  { from: 2, description: 'Sprache ergänzen', migrate: (d) => ({ ...d, sprache: 'de' }) },
]

describe('migrateFile', () => {
  it('lässt aktuelle Dateien unverändert', () => {
    const r = migrateFile({ formatVersion: 3, name: 'X' }, migrations, 3)
    expect(r).toEqual({ ok: true, data: { formatVersion: 3, name: 'X' }, migratedFrom: null })
  })

  it('führt alle nötigen Schritte nacheinander aus', () => {
    const r = migrateFile({ formatVersion: 1, titel: 'Alt' }, migrations, 3)
    expect(r).toEqual({
      ok: true,
      data: { formatVersion: 3, name: 'Alt', sprache: 'de' },
      migratedFrom: 1,
    })
  })

  it('lehnt Dateien aus einer neueren Pathwerk-Version ab', () => {
    expect(migrateFile({ formatVersion: 9 }, migrations, 3)).toEqual({
      ok: false,
      reason: 'too-new',
      version: 9,
    })
  })

  it('meldet fehlende Migrationen und kaputte Dateien', () => {
    expect(migrateFile({ formatVersion: 1 }, [], 2)).toEqual({
      ok: false,
      reason: 'missing-migration',
      from: 1,
    })
    expect(migrateFile('kaputt')).toEqual({ ok: false, reason: 'invalid' })
  })

  it('verändert die Eingabe nicht', () => {
    const input = { formatVersion: 1, titel: 'Alt' }
    migrateFile(input, migrations, 3)
    expect(input).toEqual({ formatVersion: 1, titel: 'Alt' })
  })
})
