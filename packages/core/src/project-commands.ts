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

/** Neue Bilder, Videos und Zufalls-Medien bekommen die Standard-Eckrundung des Projekts. */
export function withMediaRadius<E extends { type: string; props: Record<string, unknown> }>(
  element: E,
  project: Pick<Project, 'mediaRadius'>,
): E {
  if (!['image', 'video', 'randomMedia', 'levelImage'].includes(element.type)) return element
  return { ...element, props: { ...element.props, borderRadius: project.mediaRadius } }
}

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
