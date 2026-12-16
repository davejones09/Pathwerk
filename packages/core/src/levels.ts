import {
  EFFECT_DEFAULTS,
  isEffects,
  mapEffectFormulas,
  registerElementType,
  type EffectProps,
} from './elements'
import { evaluateValue, type FormulaEnvironment } from './formula'
import { isId, type Id } from './ids'

/**
 * Etappe 6d: Bild mit Stufen – z. B. 4 Qualitätsstufen × 2 Varianten eines Fotos.
 * Eine Formel (z. B. `qualitaet_aktiv`) wählt die Stufe: die höchste, deren „ab“-Wert erreicht ist.
 * Innerhalb der Stufe wird bei jedem Betreten der Seite zufällig eine Variante gezeigt.
 */
export interface ImageLevel {
  id: string
  name: string
  /** Ab diesem Wert gilt die Stufe */
  from: number
  /** Varianten (Bilder) dieser Stufe */
  assetIds: Id[]
}

export interface LevelImageProps extends EffectProps {
  /** Formel, deren Ergebnis die Stufe wählt */
  level: string
  levels: ImageLevel[]
  fit: 'contain' | 'cover'
  borderRadius: number
  lockRatio: boolean
}

export function createImageLevel(n: number, from = 0): ImageLevel {
  return { id: `l${n}${Math.random().toString(36).slice(2, 8)}`, name: '', from, assetIds: [] }
}

registerElementType<LevelImageProps>({
  type: 'levelImage',
  labelKey: 'elements.levelImage',
  defaultSize: () => ({ width: 640, height: 427 }),
  createProps: () => ({
    level: '',
    levels: [createImageLevel(1, 0), createImageLevel(2, 50)],
    fit: 'cover',
    borderRadius: 0,
    lockRatio: true,
    ...EFFECT_DEFAULTS,
  }),
  validateProps(props) {
    const p = props as Partial<LevelImageProps> | null
    if (!p) return ['props']
    const errors: string[] = []
    if (typeof p.level !== 'string') errors.push('level')
    if (
      !Array.isArray(p.levels) ||
      !p.levels.every(
        (l) =>
          !!l &&
          typeof l.id === 'string' &&
          typeof l.name === 'string' &&
          typeof l.from === 'number' &&
          Number.isFinite(l.from) &&
          Array.isArray(l.assetIds) &&
          l.assetIds.every((a) => isId(a, 'asset')),
      )
    )
      errors.push('levels')
    if (!['contain', 'cover'].includes(p.fit as string)) errors.push('fit')
    if (typeof p.borderRadius !== 'number' || p.borderRadius < 0) errors.push('borderRadius')
    if (typeof p.lockRatio !== 'boolean') errors.push('lockRatio')
    if (!isEffects(p)) errors.push('effects')
    return errors
  },
  assetIds: (p) => p.levels.flatMap((l) => l.assetIds),
  mapFormulas: (p, map) => {
    const next = mapEffectFormulas(p, map)
    const level = map(next.level, 'expression', 'level')
    return level === next.level ? next : { ...next, level }
  },
})

/**
 * Welche Stufe gilt? Die höchste, deren „ab“ erreicht ist (Reihenfolge der Liste egal).
 * Ohne Formel oder ohne Werte: die erste Stufe mit Bildern.
 */
export function levelFor(
  p: LevelImageProps,
  env: FormulaEnvironment | null,
): ImageLevel | undefined {
  const withImages = p.levels.filter((l) => l.assetIds.length > 0)
  if (withImages.length === 0) return undefined
  const sorted = [...withImages].sort((a, b) => a.from - b.from)
  if (!env || p.level.trim() === '') return sorted[0]
  const v = evaluateValue(p.level, env)
  if (typeof v !== 'number' || !Number.isFinite(v)) return sorted[0]
  let hit = sorted[0]
  for (const l of sorted) if (v >= l.from) hit = l
  return hit
}
