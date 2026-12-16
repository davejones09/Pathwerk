import {
  onProject,
  setClickSound,
  type Id,
  type MusicDuring,
  type SoundAction,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { registerActionEditor } from './ActionsEditor'
import { NumberField, Toggles } from './Fields'
import { FieldLabel } from './Help'
import { useProject } from '../store/project'

/** Etappe 5c: Sound auswählen (nur Medien der Art „Sound“) */
export function SoundSelect({
  value,
  onChange,
  extra,
  testId,
}: {
  value: string
  onChange: (value: string) => void
  /** Zusätzliche Einträge oben, z. B. „Standard“ und „Keiner“ */
  extra: { value: string; label: string }[]
  testId: string
}): React.JSX.Element | null {
  const assets = useProject((s) => s.data?.media.assets)
  if (!assets) return null
  const sounds = assets.filter((a) => a.kind === 'sound')
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId}>
      {extra.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
      {sounds.map((a) => (
        <option key={a.id} value={a.id}>
          🔊 {a.file.split('/').pop()}
        </option>
      ))}
    </select>
  )
}

/** Reiter „Projekt“: Standard-Klicksound für alle Buttons */
export function ClickSoundSection(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  return (
    <label className="field" data-testid="click-sound-section">
      <FieldLabel text={t('sounds.defaultClick')} help={t('help.defaultClickSound')} />
      <SoundSelect
        value={data.project.clickSound ?? ''}
        onChange={(v) => execute(onProject(setClickSound(data.project, (v || null) as Id | null)))}
        extra={[{ value: '', label: t('sounds.none') }]}
        testId="project-click-sound"
      />
    </label>
  )
}

/** Button-Inspektor: Klicksound dieses Buttons */
export function ButtonClickSoundField({
  value,
  onChange,
}: {
  value: 'default' | 'none' | Id
  onChange: (value: 'default' | 'none' | Id) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <label className="field">
      <FieldLabel text={t('sounds.click')} help={t('help.buttonClickSound')} />
      <SoundSelect
        value={value}
        onChange={(v) => onChange(v as 'default' | 'none' | Id)}
        extra={[
          { value: 'default', label: t('sounds.useDefault') },
          { value: 'none', label: t('sounds.none') },
        ]}
        testId="button-click-sound"
      />
    </label>
  )
}

/** Was macht die Musik, solange der Sound (später auch Video/Stimme) läuft? */
export function MusicDuringField({
  value,
  onChange,
}: {
  value: MusicDuring
  onChange: (value: MusicDuring) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <Toggles<MusicDuring>
      label={t('sounds.musicDuring')}
      help={t('help.musicDuring')}
      value={value}
      options={[
        { value: 'keep', label: t('sounds.keep') },
        { value: 'duck', label: t('sounds.duck') },
        { value: 'pause', label: t('sounds.pause') },
      ]}
      onChange={onChange}
    />
  )
}

registerActionEditor('sound', function SoundActionEditor({ action, onChange, index }) {
  const { t } = useTranslation()
  const a = action as SoundAction
  return (
    <div className="music-action" data-testid={`action-sound-${index}`}>
      <SoundSelect
        value={a.assetId ?? ''}
        onChange={(v) => onChange({ ...a, assetId: (v || null) as Id | null })}
        extra={[{ value: '', label: t('sounds.choose') }]}
        testId={`action-sound-${index}-asset`}
      />
      <NumberField
        label={t('sounds.volume')}
        value={a.volume}
        min={0}
        max={100}
        step={5}
        suffix="%"
        onCommit={(volume) => onChange({ ...a, volume: Math.max(0, Math.min(100, volume)) })}
      />
      <MusicDuringField value={a.music} onChange={(music) => onChange({ ...a, music })} />
    </div>
  )
})
