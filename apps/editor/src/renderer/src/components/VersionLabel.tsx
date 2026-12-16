import { useTranslation } from 'react-i18next'

/** Ganz klein unten: „Pathwerk 0.5.0 · c4e9abf · 16.12.2026, 17:20“ – damit man beim Testen weiß, welcher Stand läuft */
export function versionText(language: string): string {
  const info =
    typeof __PATHWERK_BUILD__ !== 'undefined'
      ? __PATHWERK_BUILD__
      : { version: '?', commit: '', date: '' }
  const date = info.date
    ? new Date(info.date).toLocaleString(language, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : ''
  return [`Pathwerk ${info.version}`, info.commit, date].filter(Boolean).join(' · ')
}

export function VersionLabel({ className }: { className?: string }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  return (
    <span
      className={['version-label', className].filter(Boolean).join(' ')}
      title={t('app.versionHint')}
      data-testid="version-label"
    >
      {versionText(i18n.language)}
    </span>
  )
}
