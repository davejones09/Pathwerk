import { createAchievementFile } from './achievements'
import { createColorFile } from './colors'
import { createFlowLayout } from './flow'
import { createMediaRegistry } from './media'
import type { Project } from './project'
import type { ProjectData } from './project-data'
import { createVariableFile } from './variables'
import { createCalendarFile } from './calendar'
import { createStyleFile } from './styles'

/** Alles, was ein frisches Projekt braucht – leere Medien, keine Seiten, leere Farben, leerer Ablauf. */
export function emptyProjectData(project: Project): ProjectData {
  return {
    project,
    media: createMediaRegistry(),
    pages: [],
    colors: createColorFile(),
    flow: createFlowLayout(),
    variables: createVariableFile(),
    calendar: createCalendarFile(),
    nodes: [],
    rules: [],
    templates: [],
    styles: createStyleFile(),
    objectTypes: [],
    objects: [],
    characters: [],
    achievements: createAchievementFile(),
  }
}
