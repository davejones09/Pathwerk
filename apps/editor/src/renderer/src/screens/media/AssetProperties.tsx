import {
  categoriesOf,
  objectAssetIds,
  pagesUsingAsset,
  removeAsset,
  renameAsset,
  setAssetLicense,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldLabel } from '../../components/Help'
import { formatBytes } from '../../lib/format'
import { useProject } from '../../store/project'
import { MediaThumb } from './MediaThumb'
import { VideoEditorDialog } from './VideoEditorDialog'
import { SubtitleDialog } from './SubtitleDialog'

function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Textfeld, das erst beim Verlassen (oder Enter) übernimmt – ein Befehl pro Änderung. */
function CommitField({
  label,
  help,
  value,
  onCommit,
  list,
  testId,
}: {
  label: string
  help?: string
  value: string
  onCommit: (value: string) => void
  list?: string
  testId?: string
}): React.JSX.Element {
  return (
    <label className="field">
      <FieldLabel text={label} help={help} />
      <input
        key={value}
        type="text"
        defaultValue={value}
        list={list}
        data-testid={testId}
        onBlur={(e) => {
          if (e.target.value !== value) onCommit(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = value
            e.currentTarget.blur()
          }
        }}
      />
    </label>
  )
}

export function AssetProperties(): React.JSX.Element | null {
  const { t, i18n } = useTranslation()
  const { dir, data, selectedAssetId, selectAsset, execute } = useProject()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const [subtitling, setSubtitling] = useState(false)
  const asset = data?.media.assets.find((a) => a.id === selectedAssetId)
  if (!dir || !data || !asset) return null

  return (
    <div className="form compact" data-testid="asset-properties">
      <button type="button" className="link-button" onClick={() => selectAsset(null)}>
        ← {t('media.backToProject')}
      </button>
      <h3>{t(`media.kind.${asset.kind}`)}</h3>
      <MediaThumb asset={asset} dir={dir} large />

      <CommitField
        label={t('media.name')}
        help={t('help.mediaName')}
        value={asset.name}
        testId="asset-name"
        onCommit={(name) => execute(renameAsset(data, asset.id, { name }))}
      />
      <CommitField
        label={t('media.category')}
        help={t('help.mediaCategory')}
        value={asset.category}
        list="asset-categories"
        onCommit={(category) => execute(renameAsset(data, asset.id, { category }))}
      />
      <datalist id="asset-categories">
        {categoriesOf(data.media, asset.kind).map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {(asset.kind === 'sound' || asset.kind === 'music') && (
        <label className="field">
          <FieldLabel text={t('media.audioKind')} help={t('help.mediaKind')} />
          <select
            value={asset.kind}
            onChange={(e) =>
              execute(renameAsset(data, asset.id, { kind: e.target.value as 'sound' | 'music' }))
            }
          >
            <option value="sound">{t('media.kind.sound')}</option>
            <option value="music">{t('media.kind.music')}</option>
          </select>
        </label>
      )}
      <CommitField
        label={t('media.license')}
        help={t('help.mediaLicense')}
        value={asset.license}
        onCommit={(license) => execute(setAssetLicense(data, asset.id, license))}
      />

      <dl className="facts">
        <dt>{t('media.file')}</dt>
        <dd>
          <code data-testid="asset-file">{asset.file}</code>
        </dd>
        <dt>{t('media.original')}</dt>
        <dd>{asset.originalName}</dd>
        <dt>{t('media.size')}</dt>
        <dd>{formatBytes(asset.bytes, i18n.language)}</dd>
        {asset.width !== undefined && asset.height !== undefined && (
          <>
            <dt>{t('media.dimensions')}</dt>
            <dd>
              {asset.width} × {asset.height}
              {asset.hasAlpha ? ` · ${t('media.transparent')}` : ''}
            </dd>
          </>
        )}
        {asset.durationMs !== undefined && asset.durationMs > 0 && (
          <>
            <dt>{t('media.duration')}</dt>
            <dd>{formatDuration(asset.durationMs)}</dd>
          </>
        )}
      </dl>
      <small className="muted">{t('media.renameHint')}</small>
      {(() => {
        const used = pagesUsingAsset(data.pages, asset.id)
        const objs = data.objects.filter((o) => objectAssetIds(o).includes(asset.id))
        return (
          <>
            <small
              className={used.length + objs.length > 0 ? 'message small' : 'muted'}
              data-testid="asset-usage"
            >
              {used.length > 0
                ? t('media.usedOn', {
                    count: used.length,
                    pages: used.map((p) => p.name).join(', '),
                  })
                : objs.length === 0
                  ? t('media.unused')
                  : ''}
            </small>
            {objs.length > 0 && (
              <small className="message small">
                {t('media.usedByObjects', { names: objs.map((o) => o.key).join(', ') })}
              </small>
            )}
          </>
        )
      })()}

      {asset.kind === 'video' && (
        <button
          type="button"
          className="btn"
          onClick={() => setEditing(true)}
          data-testid="open-video-editor"
        >
          ✂ {t('videoEditor.open')}
        </button>
      )}
      {asset.kind === 'video' && (
        <button
          type="button"
          className="btn"
          onClick={() => setSubtitling(true)}
          data-testid="open-subtitles"
        >
          💬 {t('subtitles.open')}
          {asset.subtitles && Object.keys(asset.subtitles).length > 0
            ? ` (${Object.keys(asset.subtitles).join(', ').toUpperCase()})`
            : ''}
        </button>
      )}
      {editing && <VideoEditorDialog asset={asset} dir={dir} onClose={() => setEditing(false)} />}
      {subtitling && (
        <SubtitleDialog asset={asset} dir={dir} onClose={() => setSubtitling(false)} />
      )}

      {confirmDelete ? (
        <div className="confirm-box">
          <p>{t('media.deleteConfirm')}</p>
          {(pagesUsingAsset(data.pages, asset.id).length > 0 ||
            data.objects.some((o) => objectAssetIds(o).includes(asset.id))) && (
            <p>{t('media.deleteUsedWarning')}</p>
          )}
          <div className="row">
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn danger"
              data-testid="confirm-delete-asset"
              onClick={() => {
                setConfirmDelete(false)
                execute(removeAsset(data, asset.id))
              }}
            >
              {t('media.delete')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="btn"
          onClick={() => setConfirmDelete(true)}
          data-testid="delete-asset"
        >
          {t('media.delete')}
        </button>
      )}
    </div>
  )
}
