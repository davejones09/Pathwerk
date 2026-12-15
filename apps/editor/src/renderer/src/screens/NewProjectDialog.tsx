import {
  LOW_DISK_SPACE_BYTES,
  ORIENTATIONS,
  SUPPORTED_LANGUAGES,
  isLanguage,
  type Language,
  type Orientation,
} from '@pathwerk/core'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldLabel } from '../components/Help'
import type { OpenedProject, ProjectErrorCode } from '../../../preload/api'
import { Modal } from '../components/Modal'
import { LANGUAGE_NAMES } from '../i18n'
import { formatBytes } from '../lib/format'
import { useSettings } from '../store/settings'

interface Props {
  suggestedFolder: string
  /** Wurde schon einmal ein Speicherort gewählt? Wenn nicht, muss er bewusst ausgewählt werden. */
  hasChosenBefore: boolean
  onCancel: () => void
  onCreated: (opened: OpenedProject) => void
}

export function NewProjectDialog({
  suggestedFolder,
  hasChosenBefore,
  onCancel,
  onCreated,
}: Props): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const uiLanguage = useSettings((s) => s.language)
  const api = window.pathwerk?.projects

  const [name, setName] = useState('')
  // Beim allerersten Projekt gibt es keinen Vorschlag – der Speicherort wird immer bewusst gewählt
  const [folder, setFolder] = useState<string | null>(hasChosenBefore ? suggestedFolder : null)
  const [freeSpace, setFreeSpace] = useState<number | null>(null)
  const [targetDir, setTargetDir] = useState<string | null>(null)
  const [mainLanguage, setMainLanguage] = useState<Language>(uiLanguage)
  const [extraLanguages, setExtraLanguages] = useState<Language[]>([])
  const [orientation, setOrientation] = useState<Orientation>('landscape')
  const [error, setError] = useState<ProjectErrorCode | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (folder && api) {
      void api.freeSpace(folder).then((bytes) => active && setFreeSpace(bytes))
    }
    return () => {
      active = false
    }
  }, [folder, api])

  useEffect(() => {
    let active = true
    if (folder && api && name.trim() !== '') {
      void api.previewDir(folder, name).then((dir) => active && setTargetDir(dir))
    }
    return () => {
      active = false
    }
  }, [folder, name, api])

  async function chooseFolder(): Promise<void> {
    const chosen = await api?.chooseFolder(folder ?? suggestedFolder)
    if (chosen) {
      setFolder(chosen)
      setError(null)
    }
  }

  function toggleLanguage(lang: Language): void {
    setExtraLanguages((list) =>
      list.includes(lang) ? list.filter((l) => l !== lang) : [...list, lang],
    )
  }

  const canCreate = name.trim() !== '' && folder !== null && !busy
  const lowSpace = freeSpace !== null && freeSpace < LOW_DISK_SPACE_BYTES

  async function create(): Promise<void> {
    if (!api || !folder || !canCreate) return
    setBusy(true)
    const result = await api.create({
      parentDir: folder,
      name,
      mainLanguage,
      languages: [mainLanguage, ...extraLanguages],
      orientation,
    })
    setBusy(false)
    if (result.ok) onCreated(result)
    else setError(result.error)
  }

  return (
    <Modal
      title={t('newProject.title')}
      onClose={onCancel}
      testId="new-project-dialog"
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!canCreate}
            onClick={() => void create()}
            data-testid="create-project"
          >
            {t('newProject.create')}
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <label className="field">
          <FieldLabel text={t('newProject.name')} help={t('help.projectName')} />
          <input
            type="text"
            value={name}
            placeholder={t('newProject.namePlaceholder')}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            data-testid="project-name"
          />
        </label>

        <div className="field">
          <FieldLabel text={t('newProject.location')} help={t('help.location')} />
          <div className="folder-row">
            <code className="path" data-testid="project-location">
              {folder ?? '—'}
            </code>
            <button
              type="button"
              className="btn"
              onClick={() => void chooseFolder()}
              data-testid="choose-folder"
            >
              {folder ? t('newProject.change') : t('newProject.choose')}
            </button>
          </div>
          {!folder && <small className="muted">{t('newProject.locationHint')}</small>}
          {folder && freeSpace !== null && (
            <small className={lowSpace ? 'message warning' : 'muted'} data-testid="free-space">
              {lowSpace
                ? t('newProject.lowSpace', { size: formatBytes(freeSpace, i18n.language) })
                : t('newProject.freeSpace', { size: formatBytes(freeSpace, i18n.language) })}
            </small>
          )}
          {folder && targetDir && name.trim() !== '' && (
            <small className="muted">
              {t('newProject.targetFolder')} <code>{targetDir}</code>
            </small>
          )}
        </div>

        <div className="field-row">
          <label className="field">
            <FieldLabel text={t('newProject.mainLanguage')} help={t('help.mainLanguage')} />
            <select
              value={mainLanguage}
              onChange={(e) => {
                if (isLanguage(e.target.value)) setMainLanguage(e.target.value)
              }}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_NAMES[lang]}
                </option>
              ))}
            </select>
            <small className="muted">{t('newProject.mainLanguageHint')}</small>
          </label>

          <fieldset className="field">
            <legend>
              <FieldLabel text={t('newProject.languages')} help={t('help.languages')} />
            </legend>
            {SUPPORTED_LANGUAGES.filter((l) => l !== mainLanguage).map((lang) => (
              <label key={lang} className="check">
                <input
                  type="checkbox"
                  checked={extraLanguages.includes(lang)}
                  onChange={() => toggleLanguage(lang)}
                />
                {LANGUAGE_NAMES[lang]}
              </label>
            ))}
          </fieldset>
        </div>

        <fieldset className="field">
          <legend>
            <FieldLabel text={t('newProject.orientation')} help={t('help.orientation')} />
          </legend>
          <div className="orientation-choice">
            {ORIENTATIONS.map((o) => (
              <label key={o} className={orientation === o ? 'tile selected' : 'tile'}>
                <input
                  type="radio"
                  name="orientation"
                  checked={orientation === o}
                  onChange={() => setOrientation(o)}
                />
                <span className={`tile-shape ${o}`} aria-hidden="true" />
                {t(`newProject.${o}`)}
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p className="message error" role="alert" data-testid="create-error">
            {t(`errors.${error}`)}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
