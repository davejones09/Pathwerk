/**
 * Automatische Sicherungen: die letzten 20 Stände plus der jeweils letzte Stand eines Tages
 * (für die letzten 30 Tage). Jede Sicherung ist ein Ordner in `.backups/` mit Zeitstempel als Name.
 */
export const BACKUP_KEEP_RECENT = 20
export const BACKUP_KEEP_DAYS = 30

const NAME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})(?:_(\d+))?$/

const pad = (n: number): string => String(n).padStart(2, '0')

/** Ordnername einer Sicherung in Ortszeit, z. B. `2026-12-15_15-42-07`. */
export function backupName(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_` +
    `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`
  )
}

/** Liest den Zeitpunkt aus einem Sicherungsnamen; `null`, wenn es kein Sicherungsordner ist. */
export function parseBackupName(name: string): Date | null {
  const m = NAME_PATTERN.exec(name)
  if (!m) return null
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[]
  const date = new Date(y!, mo! - 1, d!, h!, mi!, s!)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Sicherungen, neueste zuerst. Unbekannte Ordner werden ignoriert. */
export function sortBackups(names: readonly string[]): string[] {
  return names
    .filter((n) => parseBackupName(n) !== null)
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
}

/** Welche Sicherungen gelöscht werden dürfen. */
export function backupsToDelete(names: readonly string[], now: Date = new Date()): string[] {
  const sorted = sortBackups(names)
  const keep = new Set(sorted.slice(0, BACKUP_KEEP_RECENT))
  const oldestDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - BACKUP_KEEP_DAYS)
  const seenDays = new Set<string>()
  for (const name of sorted) {
    const day = name.slice(0, 10)
    if (seenDays.has(day)) continue
    seenDays.add(day)
    const date = parseBackupName(name)
    if (date && date >= oldestDay) keep.add(name)
  }
  return sorted.filter((n) => !keep.has(n))
}
