import {
  MAX_FADE,
  type Id,
  type MusicAction,
  type MusicSetting,
  type PageMusic,
  type PageMusicMode,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { registerActionEditor } from './ActionsEditor'
import { NumberField, Toggles } from './Fields'
import { FieldLabel } from './Help'
import { useProject } from '../store/project'

/**
 * Etappe 5b: Musik einstellen – Playlist, Zufall, Wiederholen, Überblenden.
 * Benutzt in den Seiten-Eigenschaften und in der Aktion „Musik“.
 */
export function MusicSettingFields({
  value,
  onChange,
  testId = 'music',
}: {
  value: MusicSetting
  onChange: (value: MusicSetting) => void
  testId?: string
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const assets = useProject((s) => s.data?.media.assets)
  if (!assets) return null
  const music = assets.filter((a) => a.kind === 'music')
  const name = (id: Id): string => {
    const a = assets.find((x) => x.id === id)
    return a ? (a.file.split('/').pop() ?? a.name) : t('music.missing')
  }
  const set = (change: Partial<MusicSetting>): void => onChange({ ...value, ...change })
  const move = (i: number, by: number): void => {
    const tracks = [...value.tracks]
    const [id] = tracks.splice(i, 1)
    tracks.splice(i + by, 0, id!)
    set({ tracks })
  }

  return (
    <div className="music-fields">
      <FieldLabel text={t('music.playlist')} help={t('help.musicPlaylist')} />
      {value.tracks.length === 0 && <small className="muted">{t('music.emptyPlaylist')}</small>}
      <ol className="music-tracks" data-testid={`${testId}-tracks`}>
        {value.tracks.map((id, i) => (
          <li key={`${id}-${i}`}>
            <span title={name(id)}>🎵 {name(id)}</span>
            <button
              type="button"
              className="icon-button small"
              disabled={i === 0}
              onClick={() => move(i, -1)}
              title={t('music.up')}
            >
              ↑
            </button>
            <button
              type="button"
              className="icon-button small"
              disabled={i === value.tracks.length - 1}
              onClick={() => move(i, 1)}
              title={t('music.down')}
            >
              ↓
            </button>
            <button
              type="button"
              className="icon-button small"
              onClick={() => set({ tracks: value.tracks.filter((_, j) => j !== i) })}
              title={t('music.remove')}
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <select
        value=""
        onChange={(e) => e.target.value && set({ tracks: [...value.tracks, e.target.value as Id] })}
        data-testid={`${testId}-add`}
      >
        <option value="">{music.length === 0 ? t('music.noMusic') : t('music.add')}</option>
        {music.map((a) => (
          <option key={a.id} value={a.id}>
            {a.file.split('/').pop()}
          </option>
        ))}
      </select>
      <label className="check">
        <input
          type="checkbox"
          checked={value.shuffle}
          onChange={(e) => set({ shuffle: e.target.checked })}
        />
        {t('music.shuffle')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.loop}
          onChange={(e) => set({ loop: e.target.checked })}
        />
        {t('music.loop')}
      </label>
      <FadeField value={value.fade} onChange={(fade) => set({ fade })} testId={`${testId}-fade`} />
    </div>
  )
}

function FadeField({
  value,
  onChange,
  testId,
}: {
  value: number
  onChange: (ms: number) => void
  testId: string
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <NumberField
      label={t('music.fade')}
      help={t('help.musicFade')}
      value={value / 1000}
      step={0.5}
      min={0}
      max={MAX_FADE / 1000}
      suffix="s"
      onCommit={(s) => onChange(Math.round(Math.max(0, Math.min(MAX_FADE / 1000, s)) * 1000))}
      testId={testId}
    />
  )
}

/** Abschnitt „Musik“ in den Seiten-Eigenschaften */
export function PageMusicSection({
  music,
  onChange,
}: {
  music: PageMusic
  onChange: (music: PageMusic) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="inspector-section" data-testid="page-music">
      <Toggles<PageMusicMode>
        label={t('music.title')}
        help={t('help.pageMusic')}
        value={music.mode}
        options={[
          { value: 'keep', label: t('music.keep') },
          { value: 'play', label: t('music.play') },
          { value: 'stop', label: t('music.stop') },
        ]}
        onChange={(mode) => onChange({ ...music, mode })}
      />
      {music.mode === 'play' && (
        <MusicSettingFields
          value={music}
          onChange={(v) => onChange({ ...music, ...v })}
          testId="page-music"
        />
      )}
      {music.mode === 'stop' && (
        <FadeField
          value={music.fade}
          onChange={(fade) => onChange({ ...music, fade })}
          testId="page-music-fade"
        />
      )}
    </div>
  )
}

registerActionEditor('music', function MusicActionEditor({ action, onChange, index }) {
  const { t } = useTranslation()
  const a = action as MusicAction
  return (
    <div className="music-action" data-testid={`action-music-${index}`}>
      <Toggles<MusicAction['op']>
        label={t('music.action')}
        value={a.op}
        options={[
          { value: 'play', label: t('music.play') },
          { value: 'stop', label: t('music.stop') },
        ]}
        onChange={(op) => onChange({ ...a, op })}
      />
      {a.op === 'play' ? (
        <>
          <MusicSettingFields
            value={a}
            onChange={(v) => onChange({ ...a, ...v })}
            testId={`action-music-${index}`}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={a.restart}
              onChange={(e) => onChange({ ...a, restart: e.target.checked })}
            />
            {t('music.restart')}
          </label>
        </>
      ) : (
        <FadeField
          value={a.fade}
          onChange={(fade) => onChange({ ...a, fade })}
          testId={`action-music-${index}-fade`}
        />
      )}
    </div>
  )
})
