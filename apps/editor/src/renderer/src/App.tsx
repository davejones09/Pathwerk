import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TopBar } from './components/TopBar'
import { useAutosave, useEditorShortcuts } from './hooks/useEditorShortcuts'
import { BackupsDialog } from './screens/BackupsDialog'
import { Editor, EditorStatus, EditorToolbar } from './screens/Editor'
import { StartScreen } from './screens/StartScreen'
import { UnsavedDialog } from './screens/UnsavedDialog'
import { useProject } from './store/project'
import { useSettings } from './store/settings'

const APP_VERSION = '0.0.1'

/** Was nach „Speichern / Nicht speichern“ passieren soll. */
type PendingAction = 'close-project' | 'close-window' | null

export function App(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { language, theme } = useSettings()
  const { project, dirty, migratedFrom, openSession, closeSession } = useProject()
  const [pending, setPending] = useState<PendingAction>(null)
  const [showBackups, setShowBackups] = useState(false)
  const isEditing = project !== null

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme
  }, [theme])

  useEffect(() => {
    void i18n.changeLanguage(language)
    document.documentElement.lang = language
  }, [language, i18n])

  // Fenstertitel: Projektname, Punkt bei ungespeicherten Änderungen
  useEffect(() => {
    const title = project ? `${project.name}${dirty ? ' •' : ''} – Pathwerk` : 'Pathwerk'
    document.title = title
    window.pathwerk?.window.setTitle(title)
  }, [project, dirty])

  // Meldungen vom Medien-Import (Fortschritt, fertig, doppelt, Fehler)
  useEffect(
    () => window.pathwerk?.media.onEvent((event) => useProject.getState().handleMediaEvent(event)),
    [],
  )

  // Fenster schließen mit ungespeicherten Änderungen → nachfragen
  useEffect(() => window.pathwerk?.window.onCloseRequested(() => setPending('close-window')), [])

  useEditorShortcuts(isEditing && pending === null)
  useAutosave(isEditing)

  function proceed(): void {
    const action = pending
    setPending(null)
    if (action === 'close-window') {
      window.pathwerk?.window.closeNow()
    } else if (action === 'close-project') {
      closeSession()
    }
  }

  return (
    <div className="app">
      <TopBar title={project?.name}>
        {isEditing && (
          <EditorToolbar
            onShowBackups={() => setShowBackups(true)}
            onCloseProject={() => (dirty ? setPending('close-project') : closeSession())}
          />
        )}
      </TopBar>

      {isEditing ? <Editor /> : <StartScreen onOpened={openSession} />}

      <footer className="statusbar">
        {isEditing ? (
          <EditorStatus />
        ) : (
          <>
            <span>{t('footer.version', { version: APP_VERSION })}</span>
            <span className="accent-sample">{t('footer.accent')}</span>
          </>
        )}
      </footer>

      {isEditing && migratedFrom !== null && (
        <div className="toast" role="status">
          {t('status.migrated', { from: migratedFrom })}
        </div>
      )}
      {showBackups && <BackupsDialog onClose={() => setShowBackups(false)} />}
      {pending && <UnsavedDialog onProceed={proceed} onCancel={() => setPending(null)} />}
    </div>
  )
}
