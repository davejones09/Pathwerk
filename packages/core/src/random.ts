/**
 * Zufall an einer Stelle (Etappe 6a): Formel `zufall()`, Kasten „Zufall“, „Erscheint mit … %“,
 * Gewichte im Zufalls-Medium. Tests ersetzen die Quelle mit `setRandomSource`.
 */
let source: () => number = Math.random

/** Zahl von 0 (eingeschlossen) bis 1 (ausgeschlossen) */
export function random(): number {
  return source()
}

/** Zufallsquelle austauschen (Tests); ohne Angabe wieder `Math.random` */
export function setRandomSource(next?: () => number): void {
  source = next ?? Math.random
}

/** Index nach Gewichten wählen (negative/ungültige zählen 0). Alle 0 → `-1`. */
export function pickWeighted(weights: readonly number[], rnd: () => number = random): number {
  const clean = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0))
  const total = clean.reduce((a, b) => a + b, 0)
  if (total <= 0) return -1
  let roll = rnd() * total
  for (let i = 0; i < clean.length; i++) {
    roll -= clean[i]!
    if (roll < 0) return i
  }
  for (let i = clean.length - 1; i >= 0; i--) if (clean[i]! > 0) return i
  return -1
}

/** „Erscheint mit … %“: würfelt einmal. `percent` außerhalb 0 … 100 wird begrenzt. */
export function chanceHits(percent: number, rnd: () => number = random): boolean {
  if (!Number.isFinite(percent)) return false
  if (percent >= 100) return true
  if (percent <= 0) return false
  return rnd() * 100 < percent
}
