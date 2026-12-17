import { FORMAT_VERSION } from '@pathwerk/core'

export * from './render'
export * from './game'
import './charts'
export * from './dialog'
export * from './achievements'

/**
 * Der Player spielt ab Etappe 3 echte Projekte ab.
 * Seit Etappe 2 zeichnet er Seiten und Elemente – im Editor und später im Spiel.
 * Schriften: `import '@pathwerk/player/fonts'` (nur dort, wo CSS geladen werden kann).
 */
export interface PlayerInfo {
  name: string
  supportedFormatVersion: number
}

export function getPlayerInfo(): PlayerInfo {
  return { name: 'Pathwerk Player', supportedFormatVersion: FORMAT_VERSION }
}
export * from './music'
export * from './sounds'
export * from './video-overlay'
export * from './motion'
export * from './intro'
