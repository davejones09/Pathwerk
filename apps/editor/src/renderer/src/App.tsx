import { SUPPORTED_LANGUAGES, isLanguage } from '@pathwerk/core'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES } from './i18n'
import { useSettings, type Theme } from './store/settings'

const APP_VERSION = '0.0.1'
const THEMES: Theme[] = ['dark', 'light']

function Logo(): React.JSX.Element {
  // Zwei Seiten, verbunden über einen Anker – das Grundprinzip von Pathwerk
  return (
    <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
      <rect
        x="1.5"
        y="4"
        width="8"
        height="10"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <rect
        x="14.5"
        y="10"
        width="8"
        height="10"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M9.5 9 C 13 9, 11 15, 14.5 15"
        fill="none"
        stroke="var(--pw-accent)"
        strokeWidth="1.8"
      />
      <circle cx="9.5" cy="9" r="1.8" fill="var(--pw-accent)" />
    </svg>
  )
}

export function App(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { language, theme, setLanguage, setTheme } = useSettings()

  useEffect(() => {
    document.documentElement.dataset['theme'] = theme
  }, [theme])

  useEffect(() => {
    void i18n.changeLanguage(language)
    document.documentElement.lang = language
  }, [language, i18n])

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <span>{t('app.name')}</span>
        </div>
        <div className="topbar-controls">
          <label className="control">
            {t('settings.language')}
            <select
              data-testid="language-select"
              value={language}
              onChange={(e) => {
                if (isLanguage(e.target.value)) setLanguage(e.target.value)
              }}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_NAMES[lang]}
                </option>
              ))}
            </select>
          </label>
          <div className="control">
            <span id="theme-label">{t('settings.theme')}</span>
            <div className="segmented" role="group" aria-labelledby="theme-label">
              {THEMES.map((value) => (
                <button
                  key={value}
                  type="button"
                  data-testid={`theme-${value}`}
                  aria-pressed={theme === value}
                  onClick={() => setTheme(value)}
                >
                  {t(value === 'dark' ? 'settings.themeDark' : 'settings.themeLight')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="welcome">
        <section className="welcome-card">
          <span className="stage-badge">{t('welcome.stage')}</span>
          <h1 data-testid="welcome-title">{t('welcome.title')}</h1>
          <p className="tagline">{t('app.tagline')}</p>
          <p>{t('welcome.intro')}</p>

          <div className="actions">
            <button type="button" className="button primary" disabled>
              {t('welcome.newProject')}
              <small>{t('welcome.comingSoon')}</small>
            </button>
            <button type="button" className="button" disabled>
              {t('welcome.openProject')}
              <small>{t('welcome.comingSoon')}</small>
            </button>
          </div>

          <div className="roadmap">
            <h2>{t('welcome.roadmapTitle')}</h2>
            <ul>
              <li>{t('welcome.roadmap1')}</li>
              <li>{t('welcome.roadmap2')}</li>
              <li>{t('welcome.roadmap3')}</li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="statusbar">
        <span>{t('footer.version', { version: APP_VERSION })}</span>
        <span className="accent-sample">{t('footer.accent')}</span>
      </footer>
    </div>
  )
}
