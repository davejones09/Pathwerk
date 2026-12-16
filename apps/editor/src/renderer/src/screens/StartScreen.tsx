import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { OpenedProject, ProjectErrorCode, StartInfo } from '../../../preload/api'
import { NewProjectDialog } from './NewProjectDialog'
import logo from '../assets/icon.svg'

interface Props {
  onOpened: (opened: OpenedProject) => void
}

export function StartScreen({ onOpened }: Props): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const [info, setInfo] = useState<StartInfo | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<ProjectErrorCode | null>(null)
  const api = window.pathwerk?.projects

  // Zählt hoch, wenn die Liste neu geladen werden soll
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    void api?.startInfo().then((data) => {
      if (active) setInfo(data)
    })
    return () => {
      active = false
    }
  }, [api, reloadKey])

  async function openWithDialog(): Promise<void> {
    if (!api) return
    const result = await api.openWithDialog()
    if (!result) return
    if (result.ok) onOpened(result)
    else setError(result.error)
  }

  async function openRecent(path: string): Promise<void> {
    if (!api) return
    const result = await api.open(path)
    if (result.ok) onOpened(result)
    else setError(result.error)
  }

  async function removeRecent(path: string): Promise<void> {
    await api?.removeRecent(path)
    setReloadKey((k) => k + 1)
  }

  return (
    <main className="welcome">
      <section className="welcome-card">
        <img className="welcome-logo" src={logo} alt="" width={112} height={112} />
        <h1 data-testid="welcome-title">{t('welcome.title')}</h1>
        <p className="tagline">{t('app.tagline')}</p>
        <p>{t('welcome.intro')}</p>

        <div className="actions">
          <button
            type="button"
            className="button primary"
            data-testid="new-project"
            onClick={() => {
              setError(null)
              setCreating(true)
            }}
          >
            {t('welcome.newProject')}
            <small>{t('welcome.newProjectHint')}</small>
          </button>
          <button
            type="button"
            className="button"
            data-testid="open-project"
            onClick={() => {
              setError(null)
              void openWithDialog()
            }}
          >
            {t('welcome.openProject')}
            <small>{t('welcome.openProjectHint')}</small>
          </button>
        </div>

        {error && (
          <p className="message error" role="alert" data-testid="start-error">
            {t(`errors.${error}`)}
          </p>
        )}

        <div className="recent">
          <h2>{t('welcome.recentTitle')}</h2>
          {info && info.recent.length === 0 && <p className="muted">{t('welcome.recentEmpty')}</p>}
          <ul>
            {info?.recent.map((r) => (
              <li key={r.path} className={r.exists ? '' : 'missing'}>
                <button
                  type="button"
                  className="recent-open"
                  disabled={!r.exists}
                  onClick={() => void openRecent(r.path)}
                  data-testid="recent-project"
                >
                  <strong>{r.name}</strong>
                  <span>
                    {r.exists
                      ? new Date(r.openedAt).toLocaleDateString(i18n.language)
                      : t('welcome.recentMissing')}
                  </span>
                  <small>{r.path}</small>
                </button>
                <button
                  type="button"
                  className="icon-button"
                  title={t('welcome.recentRemove')}
                  aria-label={t('welcome.recentRemove')}
                  onClick={() => void removeRecent(r.path)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {creating && info && (
        <NewProjectDialog
          suggestedFolder={info.lastFolder ?? info.homeFolder}
          hasChosenBefore={info.lastFolder !== null}
          onCancel={() => setCreating(false)}
          onCreated={(opened) => {
            setCreating(false)
            onOpened(opened)
          }}
        />
      )}
    </main>
  )
}
