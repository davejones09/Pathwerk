import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectErrorCode } from '../../../preload/api'
import { Modal } from '../components/Modal'
import { formatBackup } from '../lib/format'
import { useProject } from '../store/project'

export function BackupsDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { dir, dirty, openSession } = useProject()
  const [backups, setBackups] = useState<string[] | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<ProjectErrorCode | null>(null)
  const api = window.pathwerk?.projects

  useEffect(() => {
    if (dir && api) void api.listBackups(dir).then(setBackups)
  }, [dir, api])

  async function restore(name: string): Promise<void> {
    if (!dir || !api) return
    const result = await api.restoreBackup(dir, name)
    if (!result.ok) {
      setError(result.error)
      return
    }
    openSession({ ...result, migratedFrom: result.migratedFrom })
    onClose()
  }

  return (
    <Modal
      title={t('backups.title')}
      onClose={onClose}
      testId="backups-dialog"
      wide
      footer={
        <button type="button" className="btn" onClick={onClose}>
          {t('common.close')}
        </button>
      }
    >
      <p className="muted">{t('backups.intro')}</p>
      {dirty && <p className="message warning">{t('backups.saveFirst')}</p>}
      {error && (
        <p className="message error" role="alert">
          {t(`errors.${error}`)}
        </p>
      )}
      {backups?.length === 0 && <p>{t('backups.empty')}</p>}
      <ul className="backup-list">
        {backups?.map((name) => (
          <li key={name}>
            <span>{formatBackup(name, i18n.language)}</span>
            {confirming === name ? (
              <span className="confirm">
                <small>{t('backups.confirm', { date: formatBackup(name, i18n.language) })}</small>
                <button type="button" className="btn" onClick={() => setConfirming(null)}>
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => void restore(name)}
                  data-testid="confirm-restore"
                >
                  {t('backups.restore')}
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={dirty}
                onClick={() => setConfirming(name)}
                data-testid="restore-backup"
              >
                {t('backups.restore')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  )
}
