import { SUPPORTED_LANGUAGES, isLanguage } from '@pathwerk/core'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_NAMES } from '../i18n'
import { useSettings, type Theme } from '../store/settings'

const THEMES: Theme[] = ['dark', 'light']

export function Logo(): React.JSX.Element {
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
        <span>{t('app.name')}</span>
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
