import {
  parseSubtitles,
  setSubtitles,
  type Language,
  type MediaAsset,
  type SubtitleCue,
} from '@pathwerk/core'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Help } from '../../components/Help'
import { Modal } from '../../components/Modal'
import { useProject } from '../../store/project'
import { LANGUAGE_NAMES } from '../../i18n'

/** Etappe 5f: Untertitel eines Videos je Sprache eintippen oder als SRT/VTT laden */

const fmt = (ms: number): string => {
  const s = Math.max(0, ms) / 1000
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

function parseTime(text: string): number | null {
  const nums = text.trim().replace(',', '.').split(':').map(Number)
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null
  return Math.round(nums.reduce((sum, n) => sum * 60 + n, 0) * 1000)
}

export function SubtitleDialog({
  asset,
  dir,
  onClose,
}: {
  asset: MediaAsset
  dir: string
  onClose: () => void
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const video = useRef<HTMLVideoElement>(null)
  const languages = data?.project.languages ?? ['de']
  const [language, setLanguage] = useState<Language>(data?.project.mainLanguage ?? 'de')
  const [edits, setEdits] = useState<Partial<Record<Language, SubtitleCue[]>>>(() => ({
    ...(asset.subtitles ?? {}),
  }))
  if (!data) return null
  const cues = edits[language] ?? []
  const setCues = (next: SubtitleCue[]): void => setEdits({ ...edits, [language]: next })
  const now = (): number => Math.round((video.current?.currentTime ?? 0) * 1000)

  function save(): void {
    if (!data) return
    let current = data
    for (const lang of languages) {
      const cmd = setSubtitles(
        current,
        asset.id,
        lang,
        (edits[lang] ?? []).filter((c) => c.text.trim()),
      )
      if (cmd) {
        execute(cmd)
        current = useProject.getState().data ?? current
      }
    }
    onClose()
  }

  return (
    <Modal
      title={t('subtitles.title')}
      onClose={onClose}
      testId="subtitle-dialog"
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn primary" onClick={save} data-testid="subtitles-save">
            {t('subtitles.save')}
          </button>
        </>
      }
    >
      <div className="video-editor">
        <video ref={video} src={window.pathwerk?.media.previewUrl(dir, asset.id)} controls />
        <label className="field">
          <span className="field-label">
            {t('subtitles.language')} <Help text={t('help.subtitles')} />
          </span>
          <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            {languages.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
        {cues.length === 0 && <small className="muted">{t('subtitles.empty')}</small>}
        {cues.map((c, i) => (
          <div key={i} className="subtitle-row" data-testid="subtitle-row">
            <input
              key={`f${c.from}`}
              type="text"
              defaultValue={fmt(c.from)}
              title={t('subtitles.from')}
              onBlur={(e) => {
                const ms = parseTime(e.target.value)
                if (ms !== null) setCues(cues.map((x, j) => (j === i ? { ...x, from: ms } : x)))
              }}
            />
            <input
              key={`t${c.to}`}
              type="text"
              defaultValue={fmt(c.to)}
              title={t('subtitles.to')}
              onBlur={(e) => {
                const ms = parseTime(e.target.value)
                if (ms !== null) setCues(cues.map((x, j) => (j === i ? { ...x, to: ms } : x)))
              }}
            />
            <input
              type="text"
              value={c.text}
              placeholder={t('subtitles.textPlaceholder')}
              onChange={(e) =>
                setCues(cues.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))
              }
              data-testid={`subtitle-text-${i}`}
            />
            <button
              type="button"
              className="icon-button small"
              onClick={() => setCues(cues.filter((_, j) => j !== i))}
              title={t('subtitles.remove')}
            >
              ✕
            </button>
          </div>
        ))}
        <div className="row">
          <button
            type="button"
            className="btn small"
            onClick={() => {
              const from = now()
              setCues([...cues, { from, to: from + 2500, text: '' }])
            }}
            data-testid="subtitle-add"
          >
            + {t('subtitles.add')}
          </button>
          <label className="btn small">
            📄 {t('subtitles.import')}
            <input
              type="file"
              accept=".srt,.vtt,text/vtt"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                void file.text().then((text) => setCues(parseSubtitles(text)))
                e.target.value = ''
              }}
              data-testid="subtitle-import"
            />
          </label>
        </div>
      </div>
    </Modal>
  )
}
