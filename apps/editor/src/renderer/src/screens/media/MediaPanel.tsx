import {
  addMediaFolder,
  mediaFolders,
  moveAssetsToFolder,
  removeMediaFolder,
  renameMediaFolder,
  type Id,
  type MediaKind,
} from '@pathwerk/core'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FfmpegStatus, PickedFile } from '../../../../preload/api'
import { ASSET_DRAG_TYPE, ASSET_MOVE_TYPE } from '../../lib/dnd'
import { Help } from '../../components/Help'
import { useProject } from '../../store/project'
import { ImportDialog } from './ImportDialog'
import { MediaThumb } from './MediaThumb'

type Filter = 'all' | MediaKind
const FILTERS: Filter[] = ['all', 'image', 'sound', 'music', 'video']

function fileName(path: string): string {
  return path.split('/').pop() ?? path
}

export function MediaPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { dir, media, selectedAssetId, selectAsset, jobs, clearFinishedJobs } = useProject()
  const [filter, setFilter] = useState<Filter>('all')
  /** Gewählter Ordner – `null` = alle */
  const [folder, setFolder] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<PickedFile[] | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [ffmpeg, setFfmpeg] = useState<FfmpegStatus | null>(null)
  const api = window.pathwerk?.media

  useEffect(() => {
    let active = true
    void api?.ffmpegStatus().then((status) => active && setFfmpeg(status))
    return () => {
      active = false
    }
  }, [api])

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (media?.assets ?? []).filter(
      (a) =>
        (filter === 'all' || a.kind === filter) &&
        (folder === null || a.category === folder) &&
        (term === '' ||
          a.file.toLowerCase().includes(term) ||
          a.originalName.toLowerCase().includes(term)),
    )
  }, [media, filter, search, folder])

  if (!dir || !media) return null
  const projectJobs = jobs.filter((j) => j.dir === dir)
  const busy = projectJobs.some((j) => j.status === 'waiting' || j.status === 'running')

  async function pick(): Promise<void> {
    const files = await api?.pickFiles()
    if (files && files.length > 0) setPicked(files)
  }

  async function drop(e: React.DragEvent): Promise<void> {
    e.preventDefault()
    setDragOver(false)
    if (!api) return
    const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean)
    const files = await api.inspect(paths)
    if (files.length > 0) setPicked(files)
  }

  return (
    <div
      className={dragOver ? 'media-panel drag-over' : 'media-panel'}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => void drop(e)}
      data-testid="media-panel"
    >
      <div className="media-toolbar">
        <div className="segmented small" role="group">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {t(`media.filter.${f}`)}
            </button>
          ))}
        </div>
        <input
          type="text"
          className="search"
          placeholder={t('media.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          type="button"
          className="btn primary"
          onClick={() => void pick()}
          data-testid="import-media"
        >
          {t('media.import')}
        </button>
      </div>

      {ffmpeg && !ffmpeg.available && (
        <p className="message warning small">{t('media.ffmpegMissing')}</p>
      )}

      {projectJobs.length > 0 && (
        <div className="jobs" data-testid="import-jobs">
          {projectJobs.map((job) => (
            <div key={job.jobId} className={`job ${job.status}`}>
              <span className="job-name">{job.name}</span>
              {job.status === 'running' || job.status === 'waiting' ? (
                <progress max={100} value={job.status === 'waiting' ? undefined : job.percent} />
              ) : (
                <span className="job-status" data-testid="job-status">
                  {job.status === 'failed'
                    ? t(`media.error.${job.error ?? 'convert-failed'}`)
                    : t(
                        `media.status.${job.status}${job.status === 'done' && job.converted ? 'Converted' : ''}`,
                      )}
                </span>
              )}
            </div>
          ))}
          {!busy && (
            <button type="button" className="link-button" onClick={clearFinishedJobs}>
              {t('media.clearJobs')}
            </button>
          )}
        </div>
      )}

      <div className="media-body">
        <MediaFolders selected={folder} onSelect={setFolder} />
        {media.assets.length === 0 ? (
          <p className="muted media-empty">{t('media.empty')}</p>
        ) : (
          <div className="asset-grid" onClick={() => selectAsset(null)}>
            {visible.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className={asset.id === selectedAssetId ? 'asset-card selected' : 'asset-card'}
                onClick={(e) => {
                  e.stopPropagation()
                  selectAsset(asset.id)
                }}
                title={
                  asset.kind === 'image' || asset.kind === 'video'
                    ? `${asset.file}\n${t('media.dragHint')}`
                    : asset.file
                }
                draggable
                onDragStart={(e) => {
                  // Bilder und Videos lassen sich auf die Seite ziehen, alles in einen Ordner
                  if (asset.kind === 'image' || asset.kind === 'video')
                    e.dataTransfer.setData(ASSET_DRAG_TYPE, asset.id)
                  e.dataTransfer.setData(ASSET_MOVE_TYPE, asset.id)
                  e.dataTransfer.effectAllowed = 'copyMove'
                }}
                data-testid="asset-card"
              >
                <MediaThumb asset={asset} dir={dir} />
                <span className="asset-name">{fileName(asset.file)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {picked && <ImportDialog files={picked} onClose={() => setPicked(null)} />}
    </div>
  )
}

/** Etappe 5a: Ordnerliste links im Medien-Reiter. Medien auf einen Ordner ziehen = verschieben. */
function MediaFolders({
  selected,
  onSelect,
}: {
  selected: string | null
  onSelect: (folder: string | null) => void
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  if (!data) return null
  const folders = mediaFolders(data.media)
  const count = (f: string): number => data.media.assets.filter((a) => a.category === f).length

  return (
    <div className="media-folders" data-testid="media-folders">
      <div className="media-folders-head">
        <strong>{t('media.folders')}</strong>
        <Help text={t('help.mediaFolders')} />
      </div>
      <button
        type="button"
        className={selected === null ? 'media-folder selected' : 'media-folder'}
        onClick={() => onSelect(null)}
      >
        <span>📁 {t('media.allFolders')}</span>
        <small className="muted">{data.media.assets.length}</small>
      </button>
      {folders.map((f) =>
        renaming === f ? (
          <input
            key={f}
            type="text"
            autoFocus
            defaultValue={f}
            data-testid="media-folder-rename"
            onBlur={(e) => {
              setRenaming(null)
              const cmd = renameMediaFolder(data, f, e.target.value)
              if (cmd) {
                execute(cmd)
                if (selected === f) onSelect(null)
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setRenaming(null)
            }}
          />
        ) : (
          <div
            key={f}
            role="button"
            tabIndex={0}
            className={['media-folder', selected === f && 'selected', over === f && 'drop-over']
              .filter(Boolean)
              .join(' ')}
            onClick={() => onSelect(f)}
            onDoubleClick={() => setRenaming(f)}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(ASSET_MOVE_TYPE)) return
              e.preventDefault()
              e.stopPropagation()
              setOver(f)
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              const id = e.dataTransfer.getData(ASSET_MOVE_TYPE)
              setOver(null)
              if (!id) return
              e.preventDefault()
              e.stopPropagation()
              execute(moveAssetsToFolder(data, [id as Id], f))
            }}
            title={t('media.folderHint')}
            data-testid="media-folder"
          >
            <span>📁 {f}</span>
            <small className="muted">{count(f)}</small>
            {count(f) === 0 && (
              <button
                type="button"
                className="icon-button small"
                title={t('media.removeFolder')}
                onClick={(e) => {
                  e.stopPropagation()
                  execute(removeMediaFolder(data, f))
                  if (selected === f) onSelect(null)
                }}
              >
                ✕
              </button>
            )}
          </div>
        ),
      )}
      {adding ? (
        <input
          type="text"
          autoFocus
          placeholder={t('media.folderName')}
          data-testid="media-folder-name"
          onBlur={(e) => {
            setAdding(false)
            const cmd = addMediaFolder(data, e.target.value)
            if (cmd) execute(cmd)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = ''
              e.currentTarget.blur()
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="btn small"
          onClick={() => setAdding(true)}
          data-testid="add-media-folder"
        >
          + {t('media.addFolder')}
        </button>
      )}
    </div>
  )
}
