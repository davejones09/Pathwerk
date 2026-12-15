import { useTranslation } from 'react-i18next'
import { Modal } from '../components/Modal'
import { useProject } from '../store/project'

interface Props {
  /** Wird nach „Speichern“ (erfolgreich) oder „Nicht speichern“ aufgerufen. */
  onProceed: () => void
  onCancel: () => void
}

/** Fragt nach, ob ungespeicherte Änderungen gespeichert werden sollen. */
export function UnsavedDialog({ onProceed, onCancel }: Props): React.JSX.Element {
  const { t } = useTranslation()
  const { project, save } = useProject()

  return (
    <Modal
      title={t('unsaved.title')}
      onClose={onCancel}
      testId="unsaved-dialog"
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn" onClick={onProceed} data-testid="discard-changes">
            {t('unsaved.discard')}
          </button>
          <button
            type="button"
            className="btn primary"
            data-testid="save-and-continue"
            onClick={() => {
              void save().then((ok) => {
                if (ok) onProceed()
              })
            }}
          >
            {t('unsaved.save')}
          </button>
        </>
      }
    >
      <p>{t('unsaved.text', { name: project?.name ?? '' })}</p>
    </Modal>
  )
}
