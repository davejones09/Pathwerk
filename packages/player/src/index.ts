import { FORMAT_VERSION } from '@pathwerk/core'

/**
 * Der Player spielt ab Etappe 3 echte Projekte ab.
 * In Etappe 0 meldet er nur, welches Speicherformat er versteht.
 */
export interface PlayerInfo {
  name: string
  supportedFormatVersion: number
}

export function getPlayerInfo(): PlayerInfo {
  return { name: 'Pathwerk Player', supportedFormatVersion: FORMAT_VERSION }
}
