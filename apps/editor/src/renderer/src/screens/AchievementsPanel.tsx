import {
  achievementKeyProblem,
  addAchievement,
  createAchievement,
  removeAchievement,
  resolveText,
  setUnlockSound,
  suggestKey,
  updateAchievement,
  type Achievement,
  type AchievementAction,
  type Id,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { registerActionEditor } from '../components/ActionsEditor'
import { AssetPicker } from '../components/AssetPicker'
import { NumberField, TextField } from '../components/Fields'
import { FormulaField } from '../components/FormulaField'
import { FieldLabel } from '../components/Help'
import { SoundSelect } from '../components/SoundFields'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Etappe 6f: Reiter „Erfolge“ – Liste links, Bearbeiten rechts, Ton für die Einblendung */
export function AchievementsPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const focus = useEditorUi((s) => s.focus)
  const [picked, setPicked] = useState<Id | null>(null)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  const list = data.achievements.achievements
  const focusId = focus?.kind === 'achievement' ? focus.id : null
  const current = list.find((a) => a.id === (focusId ?? picked)) ?? list[0] ?? null
  const points = list.reduce((s, a) => s + a.points, 0)

  function add(): void {
    if (!data) return
    const name = `${t('achievements.newName')} ${list.length + 1}`
    const key = suggestKey(name, (k) => achievementKeyProblem(data.achievements, k) !== null)
    const a = createAchievement(key, name, main)
    execute(addAchievement(data, a))
    setPicked(a.id)
  }

  return (
    <div className="objects-panel" data-testid="achievements-panel">
      <div className="events-list">
        <div className="row-head">
          <FieldLabel text={t('achievements.title')} help={t('help.achievements')} />
        </div>
        <button
          type="button"
          className="btn primary small"
          onClick={add}
          data-testid="add-achievement"
        >
          + {t('achievements.add')}
        </button>
        {list.length === 0 && <p className="muted small-text">{t('achievements.empty')}</p>}
        <ul>
          {list.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                className={a.id === current?.id ? 'event-item active' : 'event-item'}
                onClick={() => {
                  useEditorUi.getState().setFocus(null)
                  setPicked(a.id)
                }}
                data-testid="achievement-item"
              >
                <strong>
                  {a.hidden ? '🔒 ' : '🏆 '}
                  {resolveText(a.name, main, data.project.mainLanguage) || a.key}
                </strong>
                <small className="muted">
                  {a.points} ·{' '}
                  {a.condition.trim() ? t('achievements.auto') : t('achievements.byAction')}
                </small>
              </button>
            </li>
          ))}
        </ul>
        {list.length > 0 && (
          <small className="muted small-text">{t('achievements.total', { points })}</small>
        )}
        <label className="field">
          <FieldLabel text={t('achievements.sound')} help={t('help.achievementSound')} />
          <SoundSelect
            value={data.achievements.unlockSound ?? ''}
            onChange={(v) => {
              const cmd = setUnlockSound(data, (v || null) as Id | null)
              if (cmd) execute(cmd)
            }}
            extra={[{ value: '', label: t('characters.noVoice') }]}
            testId="achievement-sound"
          />
        </label>
      </div>
      {current && <AchievementEditor key={current.id} achievement={current} />}
    </div>
  )
}

function AchievementEditor({
  achievement: a,
}: {
  achievement: Achievement
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const [problem, setProblem] = useState<string | null>(null)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  const set = (change: Partial<Achievement>): void => {
    const cmd = updateAchievement(useProject.getState().data!, a.id, change)
    if (cmd) execute(cmd)
  }
  return (
    <div className="event-editor form compact" data-testid="achievement-editor">
      <div className="event-head">
        <TextField
          label={t('achievements.name')}
          value={a.name[main] ?? ''}
          onCommit={(v) => set({ name: { ...a.name, [main]: v } })}
          testId="achievement-name"
        />
        <button
          type="button"
          className="btn small danger-outline"
          onClick={() => {
            const cmd = removeAchievement(data, a.id)
            if (cmd) execute(cmd)
          }}
          data-testid="remove-achievement"
        >
          🗑 {t('achievements.remove')}
        </button>
      </div>
      <TextField
        multiline
        label={t('achievements.description')}
        value={a.description[main] ?? ''}
        onCommit={(v) => set({ description: { ...a.description, [main]: v } })}
      />
      <label className="field">
        <FieldLabel text={t('achievements.key')} help={t('help.achievementKey')} />
        <input
          key={a.key}
          defaultValue={a.key}
          onBlur={(e) => {
            const key = e.currentTarget.value.trim()
            if (key === a.key) return
            const p = achievementKeyProblem(data.achievements, key, a.id)
            if (p) {
              setProblem(t(`objects.keyProblem_${p}`, { name: key }))
              e.currentTarget.value = a.key
              return
            }
            setProblem(null)
            set({ key })
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          data-testid="achievement-key"
        />
      </label>
      {problem && <p className="message warning small">{problem}</p>}
      <div className="field">
        <FieldLabel text={t('achievements.icon')} help={t('help.achievementIcon')} />
        <AssetPicker
          value={a.iconAssetId}
          kinds={['image']}
          emptyLabel={t('achievements.defaultIcon')}
          onChange={(iconAssetId) => set({ iconAssetId })}
          testId="achievement-icon"
        />
      </div>
      <NumberField
        label={t('achievements.points')}
        help={t('help.achievementPoints')}
        value={a.points}
        min={0}
        onCommit={(points) => set({ points: Math.max(0, Math.round(points)) })}
        testId="achievement-points"
      />
      <label className="check">
        <input type="checkbox" checked={a.hidden} onChange={() => set({ hidden: !a.hidden })} />
        {t('achievements.hidden')}
      </label>
      <FormulaField
        label={t('achievements.condition')}
        help={t('help.achievementCondition')}
        value={a.condition}
        kind="expression"
        placeholder={t('achievements.conditionPlaceholder')}
        onCommit={(condition) => set({ condition })}
        testId="achievement-condition"
      />
    </div>
  )
}

/** Aktion „Erfolg freischalten“ */
registerActionEditor('achievement', function AchievementActionEditor({ action, onChange, index }) {
  const { t } = useTranslation()
  const a = action as AchievementAction
  const data = useProject((s) => s.data)
  const lang = useEditorUi((s) => s.contentLanguage)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  return (
    <div className="music-action" data-testid={`action-achievement-${index}`}>
      {data.achievements.achievements.length === 0 && (
        <small className="muted">{t('achievements.noneYet')}</small>
      )}
      <select
        value={a.achievementId ?? ''}
        onChange={(e) => onChange({ ...a, achievementId: (e.target.value || null) as Id | null })}
        className={a.achievementId ? '' : 'needs-target'}
        data-testid={`action-achievement-${index}-select`}
      >
        <option value="">{t('achievements.choose')}</option>
        {data.achievements.achievements.map((x) => (
          <option key={x.id} value={x.id}>
            🏆 {x.name[main] || x.key}
          </option>
        ))}
      </select>
    </div>
  )
})
