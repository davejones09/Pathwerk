import { getElementType } from './elements'
import { setFieldCommand, type Command } from './commands'
import type { Language } from './i18n'
import type { Id } from './ids'
import { normalizeLanguages, type Orientation, type Project } from './project'

/** Befehle für die Projekteinstellungen. Jeder lässt sich rückgängig machen. */

export function renameProject(project: Project, name: string): Command<Project> {
  return setFieldCommand('commands.renameProject', project, 'name', name.trim())
}

export function setOrientation(project: Project, orientation: Orientation): Command<Project> {
  return setFieldCommand('commands.setOrientation', project, 'orientation', orientation)
}

/** Standard-Klicksound für alle Buttons (Etappe 5c) */
export function setClickSound(project: Project, assetId: Id | null): Command<Project> {
  return setFieldCommand('commands.setClickSound', project, 'clickSound', assetId)
}

/** Standard-Eckrundung neuer Bilder, Videos und Zufalls-Medien */
export function setMediaRadius(project: Project, radius: number): Command<Project> {
  return setFieldCommand(
    'commands.setMediaRadius',
    project,
    'mediaRadius',
    Math.max(0, Math.round(radius)),
  )
}

/**
 * Neue Elemente mit Ecken bekommen die Standard-Eckrundung des Projekts (Davids Wunsch:
 * „von Anfang an geschmeidig“). Ausnahme: Arten mit Stil (Button, Text) – dort gibt der Stil
 * die Rundung vor (Standard-Stile haben ebenfalls 25 px).
 */
export function withMediaRadius<E extends { type: string; props: Record<string, unknown> }>(
  element: E,
  project: Pick<Project, 'mediaRadius'>,
): E {
  if (typeof element.props['borderRadius'] !== 'number') return element
  if (getElementType(element.type)?.styleKeys?.includes('borderRadius')) return element
  return { ...element, props: { ...element.props, borderRadius: project.mediaRadius } }
}

/** Neuer Name – gilt für alle Elemente mit Ecken, nicht nur für Medien */
export const withDefaultRadius = withMediaRadius

/** Sprachen ändern – die Hauptsprache bleibt immer enthalten. */
export function setLanguages(project: Project, languages: Language[]): Command<Project> {
  return setFieldCommand(
    'commands.setLanguages',
    project,
    'languages',
    normalizeLanguages(languages, project.mainLanguage),
  )
}

/** Hauptsprache wechseln; sie wird dabei automatisch zur Sprachliste hinzugefügt. */
export function setMainLanguage(project: Project, mainLanguage: Language): Command<Project> {
  const before = { mainLanguage: project.mainLanguage, languages: project.languages }
  const after = {
    mainLanguage,
    languages: normalizeLanguages(project.languages, mainLanguage),
  }
  return {
    labelKey: 'commands.setMainLanguage',
    apply: (state) => ({ ...state, ...after }),
    revert: (state) => ({ ...state, ...before }),
  }
}
