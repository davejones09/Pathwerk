import { DEFAULT_CATEGORY, categoriesOf, cleanMediaName, type MediaKind } from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldLabel, Help } from '../../components/Help'
import type { PickedFile } from '../../../../preload/api'
import { Modal } from '../../components/Modal'
import { formatBytes } from '../../lib/format'
import { useProject } from '../../store/project'

/** Ton ist entweder ein Soundeffekt oder Musik – das entscheidet der Nutzer beim Import. */
function defaultKind(file: PickedFile): MediaKind | null {
  if (file.source === 'image') return 'image'
  if (file.source === 'video') return 'video'
  // Lange Tondateien (über ca. 5 MB) sind meist Musik
  if (file.source === 'audio') return file.bytes > 5 * 1024 * 1024 ? 'music' : 'sound'
  return null
}

export function ImportDialog({
  files,
  onClose,
}: {
  files: PickedFile[]
  onClose: () => void
}): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { media, startImport } = useProject()
  const [kinds, setKinds] = useState<(MediaKind | null)[]>(() => files.map(defaultKind))
  const [category, setCategory] = useState('')
  const [keepOriginals, setKeepOriginals] = useState(false)
  const [stabilize, setStabilize] = useState(false)
  const hasVideo = kinds.includes('video')

  const importable = files.filter((_, i) => kinds[i] !== null)
  const suggestions = media ? categoriesOf(media) : []
  const cleaned = cleanMediaName(category, DEFAULT_CATEGORY)

  function start(): void {
    const items = files.flatMap((f, i) => {
      const kind = kinds[i]
      return kind
        ? [
            {
              path: f.path,
              kind,
              category: cleaned,
              ...(kind === 'video' && stabilize ? { stabilize } : {}),
            },
          ]
        : []
    })
    void startImport(items, keepOriginals)
    onClose()
  }

  return (
    <Modal
      title={t('media.importTitle')}
      onClose={onClose}
      testId="import-dialog"
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={importable.length === 0}
            onClick={start}
            data-testid="start-import"
          >
            {t('media.importCount', { count: importable.length })}
          </button>
        </>
      }
    >
      <div className="form">
        <ul className="import-list">
          {files.map((file, i) => (
            <li key={file.path} className={kinds[i] ? '' : 'skipped'}>
              <span className="import-name" title={file.path}>
                {file.name}
              </span>
              <span className="muted">{formatBytes(file.bytes, i18n.language)}</span>
              {file.source === 'audio' ? (
                <select
                  value={kinds[i] ?? 'sound'}
                  onChange={(e) =>
                    setKinds((list) =>
                      list.map((k, j) => (j === i ? (e.target.value as MediaKind) : k)),
                    )
                  }
                >
                  <option value="sound">{t('media.kind.sound')}</option>
                  <option value="music">{t('media.kind.music')}</option>
                </select>
              ) : (
                <span className="kind-label">
                  {kinds[i] ? t(`media.kind.${kinds[i]}`) : t('media.unsupported')}
                </span>
              )}
            </li>
          ))}
        </ul>

        <label className="field">
          <FieldLabel text={t('media.category')} help={t('help.mediaCategory')} />
          <input
            type="text"
            list="media-categories"
            value={category}
            placeholder={DEFAULT_CATEGORY}
            onChange={(e) => setCategory(e.target.value)}
            data-testid="import-category"
          />
          <datalist id="media-categories">
            {suggestions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <small className="muted">
            {t('media.categoryHint', { example: `${cleaned}_name_01.jpg` })}
          </small>
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={keepOriginals}
            onChange={(e) => setKeepOriginals(e.target.checked)}
          />
          {t('media.keepOriginals')}
          <Help text={t('help.keepOriginals')} />
        </label>
        {hasVideo && (
          <label className="check">
            <input
              type="checkbox"
              checked={stabilize}
              onChange={(e) => setStabilize(e.target.checked)}
              data-testid="import-stabilize"
            />
            {t('media.stabilize')}
            <Help text={t('help.stabilize')} />
          </label>
        )}
        <small className="muted">{t('media.convertHint')}</small>
      </div>
    </Modal>
  )
}
