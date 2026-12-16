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
