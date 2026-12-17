import { SUPPORTED_LANGUAGES, isLanguage } from '@pathwerk/core'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES } from '../i18n'
import { useSettings, type Theme } from '../store/settings'
import logo from '../assets/logo.png'

const THEMES: Theme[] = ['dark', 'light']

export function Logo(): React.JSX.Element {
  // Das offizielle Pathwerk-Logo (Knoten, Schriftzug, Weg zur Burg) nach Davids Entwurf
  const { t } = useTranslation()
  return <img className="brand-logo" src={logo} alt={t('app.name')} data-testid="brand-logo" />
}

/** Kopfleiste: Logo, in der Mitte optional die Werkzeuge, rechts Sprache und Design. */
export function TopBar({
  title,
  children,
}: {
  title?: string
  children?: ReactNode
}): React.JSX.Element {
  const { t } = useTranslation()
  const { language, theme, setLanguage, setTheme } = useSettings()

  return (
    <header className="topbar">
      <div className="brand">
        <Logo />
        {title && (
          <span className="brand-project" data-testid="project-title">
            {title}
          </span>
        )}
      </div>
      <div className="topbar-tools">{children}</div>
      <div className="topbar-controls">
        <label className="control">
          <span>{t('settings.language')}</span>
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
        <div className="segmented" role="group" aria-label={t('settings.theme')}>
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
    </header>
  )
}
