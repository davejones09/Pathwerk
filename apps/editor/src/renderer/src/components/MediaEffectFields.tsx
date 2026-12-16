import {
  type EffectProps,
  type Id,
  type MusicDuring,
  type RandomMediaProps,
  type VideoAction,
} from '@pathwerk/core'
import { registerActionEditor } from './ActionsEditor'
import { useTranslation } from 'react-i18next'
import { FormulaField } from './FormulaField'
import { FieldLabel, Help } from './Help'
import { MusicDuringField } from './SoundFields'
import { NumberField } from './Fields'
import { useProject } from '../store/project'

type Update = (change: { props: Record<string, unknown> }, labelKey?: string) => void

/** Etappe 5d: Effekte für Bilder und Videos (Verwacklung, Qualität), per Formel */
export function EffectFields({ props, update }: { props: EffectProps; update: Update }) {
  const { t } = useTranslation()
  return (
    <div className="inspector-section effect-fields">
      <FormulaField
        label={t('effects.shake')}
        help={t('help.effectShake')}
        value={props.shake}
        kind="expression"
        placeholder={t('effects.shakePlaceholder')}
        onCommit={(shake) => update({ props: { shake } }, 'commands.effects')}
        testId="effect-shake"
      />
      <FormulaField
        label={t('effects.quality')}
        help={t('help.effectQuality')}
        value={props.quality}
        kind="expression"
        placeholder={t('effects.qualityPlaceholder')}
        onCommit={(quality) => update({ props: { quality } }, 'commands.effects')}
        testId="effect-quality"
      />
    </div>
  )
}

/** Video-Inspektor: was macht die Musik, solange das Video mit Ton läuft? */
export function VideoMusicField({ value, update }: { value: MusicDuring; update: Update }) {
  return (
    <MusicDuringField
      value={value}
      onChange={(musicDuring) => update({ props: { musicDuring } }, 'commands.formatVideo')}
    />
  )
}

/** Inspektor des Zufalls-Mediums: Liste der Fotos/Videos + Einstellungen */
export function RandomMediaFields({ props, update }: { props: RandomMediaProps; update: Update }) {
  const { t } = useTranslation()
  const assets = useProject((s) => s.data?.media.assets) ?? []
  const choices = assets.filter((a) => a.kind === 'image' || a.kind === 'video')
  const label = (id: Id): string => {
    const a = assets.find((x) => x.id === id)
    if (!a) return t('music.missing')
    return `${a.kind === 'video' ? '🎬' : '🖼'} ${a.file.split('/').pop()}`
  }
  const set = (change: Partial<RandomMediaProps>, labelKey = 'commands.randomMedia'): void =>
    update({ props: change }, labelKey)
  const hasVideo = props.assetIds.some((id) => assets.find((a) => a.id === id)?.kind === 'video')

  return (
    <>
      <FieldLabel text={t('randomMedia.list')} help={t('help.randomMedia')} />
      {props.assetIds.length === 0 && <small className="muted">{t('randomMedia.empty')}</small>}
      <ol className="music-tracks" data-testid="random-media-list">
        {props.assetIds.map((id, i) => (
          <li key={`${id}-${i}`}>
            <span title={label(id)}>{label(id)}</span>
            <button
              type="button"
              className="icon-button small"
              onClick={() => set({ assetIds: props.assetIds.filter((_, j) => j !== i) })}
              title={t('randomMedia.remove')}
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <select
        value=""
        onChange={(e) =>
          e.target.value && set({ assetIds: [...props.assetIds, e.target.value as Id] })
        }
        data-testid="random-media-add"
      >
        <option value="">{t('randomMedia.add')}</option>
        {choices.map((a) => (
          <option key={a.id} value={a.id}>
            {a.kind === 'video' ? '🎬' : '🖼'} {a.file.split('/').pop()}
          </option>
        ))}
      </select>
      <label className="field">
        <FieldLabel text={t('inspector.fit')} help={t('help.fit')} />
        <select
          value={props.fit}
          onChange={(e) => set({ fit: e.target.value as 'contain' | 'cover' })}
        >
          <option value="contain">{t('inspector.fit_contain')}</option>
          <option value="cover">{t('inspector.fit_cover')}</option>
        </select>
      </label>
      <NumberField
        label={t('inspector.radius')}
        help={t('help.radius')}
        value={props.borderRadius}
        min={0}
        suffix="px"
        onCommit={(borderRadius) => set({ borderRadius })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={props.lockRatio}
          onChange={() => set({ lockRatio: !props.lockRatio })}
        />
        {t('inspector.lockRatio')}
      </label>
      {hasVideo && (
        <>
          {(['autoplay', 'loop', 'muted'] as const).map((key) => (
            <label key={key} className="check">
              <input
                type="checkbox"
                checked={props[key]}
                onChange={() => set({ [key]: !props[key] })}
              />
              {t(`inspector.video_${key}`)}
              <Help text={t(`help.video_${key}`)} />
            </label>
          ))}
          {!props.muted && (
            <MusicDuringField
              value={props.musicDuring}
              onChange={(musicDuring) => set({ musicDuring })}
            />
          )}
        </>
      )}
      <EffectFields props={props} update={update} />
    </>
  )
}

/** „Video abspielen“ (Aktion und Logik-Kasten): welches Video, Musik, überspringbar */
export function VideoCueFields({
  value,
  onChange,
  testId,
}: {
  value: { assetId: Id | null; music: MusicDuring; skippable: boolean }
  onChange: (value: { assetId: Id | null; music: MusicDuring; skippable: boolean }) => void
  testId: string
}) {
  const { t } = useTranslation()
  const assets = useProject((s) => s.data?.media.assets) ?? []
  const videos = assets.filter((a) => a.kind === 'video')
  return (
    <div className="music-action" data-testid={testId}>
      <label className="field">
        <FieldLabel text={t('inspector.video')} help={t('help.fullscreenVideo')} />
        <select
          value={value.assetId ?? ''}
          onChange={(e) => onChange({ ...value, assetId: (e.target.value || null) as Id | null })}
          data-testid={`${testId}-asset`}
        >
          <option value="">{t('inspector.noVideo')}</option>
          {videos.map((a) => (
            <option key={a.id} value={a.id}>
              🎬 {a.file.split('/').pop()}
            </option>
          ))}
        </select>
      </label>
      <MusicDuringField value={value.music} onChange={(music) => onChange({ ...value, music })} />
      <label className="check">
        <input
          type="checkbox"
          checked={value.skippable}
          onChange={(e) => onChange({ ...value, skippable: e.target.checked })}
        />
        {t('effects.skippable')}
        <Help text={t('help.videoSkippable')} />
      </label>
    </div>
  )
}

registerActionEditor('video', function VideoActionEditor({ action, onChange, index }) {
  const a = action as VideoAction
  return (
    <VideoCueFields
      value={a}
      onChange={(v) => onChange({ ...a, ...v })}
      testId={`action-video-${index}`}
    />
  )
})
