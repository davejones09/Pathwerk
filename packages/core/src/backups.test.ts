import { describe, expect, it } from 'vitest'
import { backupName, backupsToDelete, parseBackupName, sortBackups } from './backups'

describe('backupName / parseBackupName', () => {
  it('erzeugt lesbare Namen und liest sie wieder', () => {
    const date = new Date(2026, 11, 15, 15, 42, 7)
    expect(backupName(date)).toBe('2026-12-15_15-42-07')
    expect(parseBackupName('2026-12-15_15-42-07')?.getTime()).toBe(date.getTime())
    expect(parseBackupName('2026-12-15_15-42-07_2')?.getTime()).toBe(date.getTime())
  })
  it('ignoriert fremde Ordner', () => {
    expect(parseBackupName('notizen')).toBeNull()
    expect(sortBackups(['x', '2026-01-02_00-00-00', '2026-01-03_00-00-00'])).toEqual([
      '2026-01-03_00-00-00',
      '2026-01-02_00-00-00',
    ])
  })
})

describe('backupsToDelete', () => {
  const now = new Date(2026, 11, 15, 12, 0, 0)

  it('behält die letzten 20', () => {
    const names = Array.from({ length: 25 }, (_, i) => backupName(new Date(2026, 11, 15, 10, i, 0)))
    const del = backupsToDelete(names, now)
    // heute: die 20 neuesten bleiben; die 5 ältesten liegen am selben Tag → werden gelöscht
    expect(del).toHaveLength(5)
    expect(del).toContain(backupName(new Date(2026, 11, 15, 10, 0, 0)))
  })

  it('behält zusätzlich den letzten Stand jedes Tages (30 Tage)', () => {
    const recent = Array.from({ length: 20 }, (_, i) =>
      backupName(new Date(2026, 11, 15, 11, i, 0)),
    )
    const older = [
      backupName(new Date(2026, 11, 10, 9, 0, 0)),
      backupName(new Date(2026, 11, 10, 18, 0, 0)), // letzter am 10.12. → bleibt
      backupName(new Date(2026, 9, 1, 18, 0, 0)), // älter als 30 Tage → weg
    ]
    const del = backupsToDelete([...recent, ...older], now)
    expect(del.sort()).toEqual(['2026-10-01_18-00-00', '2026-12-10_09-00-00'])
  })
})
