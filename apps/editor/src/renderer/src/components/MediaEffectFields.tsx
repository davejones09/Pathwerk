import { AssetPicker } from './AssetPicker'
import {
  mediaWeights,
  createImageLevel,
  type ImageLevel,
  type LevelImageProps,
  type EffectKey,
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
import { NumberField, Row, TextField } from './Fields'
import { useProject } from '../store/project'

type Update = (change: { props: Record<string, unknown> }, labelKey?: string) => void

/** Etappe 5d: Effekte für Bilder und Videos (Verwacklung, Qualität, Rauschen), per Formel */
export function EffectFields({ props, update }: { props: EffectProps; update: Update }) {
  const { t } = useTranslation()
  const help: Record<EffectKey, string> = {
    shake: 'help.effectShake',
    quality: 'help.effectQuality',
    noise: 'help.effectNoise',
  }
  return (
    <div className="inspector-section effect-fields">
      {(['shake', 'quality', 'noise'] as const).map((key) => {
        const invertKey = `${key}Invert` as const
        const inverted = props[invertKey]
        return (
          <div key={key} className="effect-field">
            <FormulaField
              label={t(inverted ? `effects.${key}Inverted` : `effects.${key}`)}
              help={t(help[key])}
              value={props[key]}
              kind="expression"
              placeholder={t(
                inverted ? `effects.${key}InvertedPlaceholder` : `effects.${key}Placeholder`,
              )}
              onCommit={(value) => update({ props: { [key]: value } }, 'commands.effects')}
              testId={`effect-${key}`}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={inverted}
                onChange={() => update({ props: { [invertKey]: !inverted } }, 'commands.effects')}
                data-testid={`effect-${key}-invert`}
              />
              {t('effects.invert')}
              <Help text={t(`help.effectInvert_${key}`)} />
            </label>
          </div>
        )
      })}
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
  const label = (id: Id): string => {
    const a = assets.find((x) => x.id === id)
    if (!a) return t('music.missing')
    return `${a.kind === 'video' ? '🎬' : '🖼'} ${a.file.split('/').pop()}`
  }
  const set = (change: Partial<RandomMediaProps>, labelKey = 'commands.randomMedia'): void =>
    update({ props: change }, labelKey)
  const hasVideo = props.assetIds.some((id) => assets.find((a) => a.id === id)?.kind === 'video')
  // Anteile zur Anzeige (Formeln mit Variablen zählen hier als 0 – erst im Spiel bekannt)
  const raw = mediaWeights(props.weights, (src) => {
    const n = Number(src.replace(',', '.'))
    return Number.isFinite(n) ? n : 0
  })
  const total = raw.reduce((a, b) => a + b, 0)
  const shares = raw.map((w) => (total > 0 ? (w / total) * 100 : 0))

  return (
    <>
      <FieldLabel text={t('randomMedia.list')} help={t('help.randomMedia')} />
      {props.assetIds.length === 0 && <small className="muted">{t('randomMedia.empty')}</small>}
      <ol className="music-tracks" data-testid="random-media-list">
        {props.assetIds.map((id, i) => (
          <li key={`${id}-${i}`}>
            <span title={label(id)}>{label(id)}</span>
            <input
              key={props.weights[i] ?? ''}
              className="weight-input"
              defaultValue={props.weights[i] ?? ''}
              placeholder={shares[i] !== undefined ? String(Math.round(shares[i]!)) : ''}
              title={t('randomMedia.weight')}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim()
                if (v === (props.weights[i] ?? '')) return
                set({ weights: props.weights.map((w, j) => (j === i ? v : w)) })
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              data-testid="random-media-weight"
            />
            <span className="muted small">%</span>
            <button
              type="button"
              className="icon-button small"
              onClick={() =>
                set({
                  assetIds: props.assetIds.filter((_, j) => j !== i),
                  weights: props.weights.filter((_, j) => j !== i),
                })
              }
              title={t('randomMedia.remove')}
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      {props.assetIds.length > 1 && (
        <FieldLabel text={t('randomMedia.weightsHint')} help={t('help.randomWeights')} />
      )}
      <AssetPicker
        kinds={['image', 'video']}
        addLabel={t('randomMedia.add').replace(/^\+\s*/, '')}
        onAdd={(ids) =>
          set({
            assetIds: [...props.assetIds, ...ids],
            weights: [...props.weights, ...ids.map(() => '')],
          })
        }
        testId="random-media-add"
      />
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
  return (
    <div className="music-action" data-testid={testId}>
      <div className="field">
        <FieldLabel text={t('inspector.video')} help={t('help.fullscreenVideo')} />
        <AssetPicker
          value={value.assetId}
          kinds={['video']}
          emptyLabel={t('inspector.noVideo')}
          onChange={(id) => onChange({ ...value, assetId: id })}
          testId={`${testId}-asset`}
        />
      </div>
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

/** Etappe 6d: Bild mit Stufen – Formel wählt die Stufe, je Stufe beliebig viele Varianten */
export function LevelImageFields({ props, update }: { props: LevelImageProps; update: Update }) {
  const { t } = useTranslation()
  const { dir } = useProject()
  const set = (change: Partial<LevelImageProps>): void =>
    update({ props: change }, 'commands.levelImage')
  const setLevel = (i: number, change: Partial<ImageLevel>): void =>
    set({ levels: props.levels.map((l, j) => (j === i ? { ...l, ...change } : l)) })
  const preview = (id: Id): string =>
    dir ? (window.pathwerk?.media.previewUrl(dir, id) ?? '') : ''
  return (
    <>
      <FormulaField
        label={t('levelImage.level')}
        help={t('help.levelImageLevel')}
        value={props.level}
        kind="expression"
        placeholder={t('levelImage.levelPlaceholder')}
        onCommit={(level) => set({ level })}
        testId="level-image-formula"
      />
      <FieldLabel text={t('levelImage.levels')} help={t('help.levelImageLevels')} />
      <div className="node-cases">
        {props.levels.map((level, i) => (
          <div key={level.id} className="node-case" data-testid="level-image-level">
            <div className="node-case-head">
              <strong>{i + 1}.</strong>
              <span className="spacer" />
              <button
                type="button"
                className="icon-button small"
                title={t('levelImage.removeLevel')}
                onClick={() => set({ levels: props.levels.filter((_, j) => j !== i) })}
              >
                ✕
              </button>
            </div>
            <Row>
              <TextField
                label={t('levelImage.name')}
                value={level.name}
                placeholder={t('levelImage.namePlaceholder', { n: i + 1 })}
                onCommit={(name) => setLevel(i, { name })}
              />
              <NumberField
                label={t('levelImage.from')}
                value={level.from}
                onCommit={(from) => setLevel(i, { from })}
                testId={`level-image-from-${i}`}
              />
            </Row>
            <div className="object-thumbs">
              {level.assetIds.map((id, k) => (
                <span key={`${id}-${k}`} className="object-thumb">
                  <img src={preview(id)} alt="" />
                  <button
                    type="button"
                    className="icon-button small"
                    title={t('randomMedia.remove')}
                    onClick={() =>
                      setLevel(i, { assetIds: level.assetIds.filter((_, j) => j !== k) })
                    }
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <AssetPicker
              kinds={['image']}
              addLabel={t('levelImage.addVariant')}
              onAdd={(ids) => setLevel(i, { assetIds: [...level.assetIds, ...ids] })}
              testId={`level-image-add-${i}`}
            />
          </div>
        ))}
        <button
          type="button"
          className="btn small"
          onClick={() => {
            const top = Math.max(0, ...props.levels.map((l) => l.from))
            set({
              levels: [
                ...props.levels,
                createImageLevel(props.levels.length + 1, props.levels.length ? top + 10 : 0),
              ],
            })
          }}
          data-testid="level-image-add-level"
        >
          + {t('levelImage.addLevel')}
        </button>
      </div>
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
      <EffectFields props={props} update={update} />
    </>
  )
}
