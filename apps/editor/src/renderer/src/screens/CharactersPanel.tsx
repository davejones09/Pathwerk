import {
  addCharacter,
  characterKeyProblem,
  createCharacter,
  createCharacterValue,
  createPortrait,
  moveCharacter,
  removeCharacter,
  resolveText,
  suggestKey,
  updateCharacter,
  type Character,
  type CharacterValue,
  type CharacterValueKind,
  type Id,
  type Portrait,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AssetPicker } from '../components/AssetPicker'
import { ColorField, TextField } from '../components/Fields'
import { FieldLabel } from '../components/Help'
import { SoundSelect } from '../components/SoundFields'
import { CHARACTER_DRAG_TYPE } from '../lib/dnd'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/**
 * Etappe 6e: Reiter „Figuren“ (Davids Entscheidung: eigener Reiter).
 * Links die Liste (Figur auf die Seite ziehen → Dialogbox), rechts die Figur bearbeiten.
 */
export function CharactersPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const [picked, setPicked] = useState<Id | null>(null)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  const character = data.characters.find((c) => c.id === picked) ?? data.characters[0] ?? null

  function add(): void {
    if (!data) return
    const name = `${t('characters.newName')} ${data.characters.length + 1}`
    const key = suggestKey(name, (k) => characterKeyProblem(data, k) !== null)
    const c = createCharacter(key, name, main)
    execute(addCharacter(data, c))
    setPicked(c.id)
  }

  return (
    <div className="objects-panel" data-testid="characters-panel">
      <div className="events-list">
        <div className="row-head">
          <FieldLabel text={t('characters.title')} help={t('help.characters')} />
        </div>
        <button
          type="button"
          className="btn primary small"
          onClick={add}
          data-testid="add-character"
        >
          + {t('characters.add')}
        </button>
        {data.characters.length === 0 && (
          <p className="muted small-text">{t('characters.empty')}</p>
        )}
        <ul>
          {data.characters.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={c.id === character?.id ? 'event-item active' : 'event-item'}
                onClick={() => setPicked(c.id)}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(CHARACTER_DRAG_TYPE, c.id)
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                title={t('characters.dragHint')}
                data-testid="character-item"
              >
                <strong>
                  <span className="character-dot" style={{ background: c.color }} />{' '}
                  {resolveText(c.name, main, data.project.mainLanguage) || c.key}
                </strong>
                <small className="muted">{c.key}</small>
              </button>
            </li>
          ))}
        </ul>
        {data.characters.length > 0 && (
          <small className="muted small-text">{t('characters.dragHint')}</small>
        )}
      </div>
      {character && (
        <CharacterEditor
          key={character.id}
          character={character}
          onRemoved={() => setPicked(null)}
        />
      )}
    </div>
  )
}

function CharacterEditor({
  character: c,
  onRemoved,
}: {
  character: Character
  onRemoved: () => void
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, dir, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const [problem, setProblem] = useState<string | null>(null)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  const set = (change: Partial<Character>): void => {
    const cmd = updateCharacter(useProject.getState().data!, c.id, change)
    if (cmd) execute(cmd)
  }
  const setPortrait = (i: number, change: Partial<Portrait>): void =>
    set({ portraits: c.portraits.map((p, j) => (j === i ? { ...p, ...change } : p)) })
  const setValue = (i: number, change: Partial<CharacterValue>): void =>
    set({ values: c.values.map((v, j) => (j === i ? { ...v, ...change } : v)) })
  const preview = (id: Id): string =>
    dir ? (window.pathwerk?.media.previewUrl(dir, id) ?? '') : ''
  const index = data.characters.findIndex((x) => x.id === c.id)

  return (
    <div className="event-editor form compact" data-testid="character-editor">
      <div className="event-head">
        <TextField
          label={t('characters.name')}
          value={c.name[main] ?? ''}
          onCommit={(v) => set({ name: { ...c.name, [main]: v } })}
          testId="character-name"
        />
        <button
          type="button"
          className="icon-button small"
          disabled={index <= 0}
          title={t('characters.moveUp')}
          onClick={() => {
            const cmd = moveCharacter(data, c.id, -1)
            if (cmd) execute(cmd)
          }}
        >
          ↑
        </button>
        <button
          type="button"
          className="btn small danger-outline"
          onClick={() => {
            const cmd = removeCharacter(data, c.id)
            if (cmd) {
              execute(cmd)
              onRemoved()
            }
          }}
          data-testid="remove-character"
        >
          🗑 {t('characters.remove')}
        </button>
      </div>
      <label className="field">
        <FieldLabel text={t('characters.key')} help={t('help.characterKey')} />
        <input
          key={c.key}
          defaultValue={c.key}
          onBlur={(e) => {
            const key = e.currentTarget.value.trim()
            if (key === c.key) return
            const p = characterKeyProblem(data, key, c.id)
            if (p) {
              setProblem(t(`objects.keyProblem_${p}`, { name: key }))
              e.currentTarget.value = c.key
              return
            }
            setProblem(null)
            set({ key })
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          data-testid="character-key"
        />
      </label>
      {problem && <p className="message warning small">{problem}</p>}
      <ColorField
        label={t('characters.color')}
        help={t('help.characterColor')}
        value={c.color}
        onCommit={(color) => set({ color })}
      />

      <FieldLabel text={t('characters.portraits')} help={t('help.characterPortraits')} />
      <div className="node-cases">
        {c.portraits.map((p, i) => (
          <div key={p.id} className="character-portrait" data-testid="character-portrait">
            {p.assetId ? (
              <img src={preview(p.assetId)} alt="" />
            ) : (
              <span className="character-portrait-empty">🙂</span>
            )}
            <div className="character-portrait-fields">
              <input
                key={p.mood}
                defaultValue={p.mood}
                placeholder={t('characters.moodPlaceholder')}
                aria-label={t('characters.mood')}
                onBlur={(e) =>
                  e.currentTarget.value.trim() !== p.mood &&
                  setPortrait(i, { mood: e.currentTarget.value.trim() })
                }
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                data-testid={`character-mood-${i}`}
              />
              <AssetPicker
                value={p.assetId}
                kinds={['image']}
                emptyLabel={t('inspector.noImage')}
                onChange={(assetId) => setPortrait(i, { assetId })}
                testId={`character-portrait-${i}`}
              />
            </div>
            <button
              type="button"
              className="icon-button small"
              title={t('characters.removePortrait')}
              disabled={c.portraits.length <= 1}
              onClick={() => set({ portraits: c.portraits.filter((_, j) => j !== i) })}
            >
              ✕
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn small"
          onClick={() => set({ portraits: [...c.portraits, createPortrait('')] })}
          data-testid="character-add-portrait"
        >
          + {t('characters.addPortrait')}
        </button>
      </div>

      <label className="field">
        <FieldLabel text={t('characters.voice')} help={t('help.characterVoice')} />
        <SoundSelect
          value={c.voiceAssetId ?? ''}
          onChange={(v) => set({ voiceAssetId: (v || null) as Id | null })}
          extra={[{ value: '', label: t('characters.noVoice') }]}
          testId="character-voice"
        />
      </label>

      <FieldLabel text={t('characters.values')} help={t('help.characterValues')} />
      <table className="fields-table">
        <tbody>
          {c.values.map((v, i) => (
            <tr key={v.id} data-testid="character-value">
              <td>
                <input
                  key={v.name}
                  defaultValue={v.name}
                  placeholder={t('characters.valueNamePlaceholder')}
                  onBlur={(e) => {
                    const name = e.currentTarget.value.trim()
                    if (!name || name === v.name || name.includes('.') || /\s/.test(name)) {
                      e.currentTarget.value = v.name
                      return
                    }
                    setValue(i, { name })
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  data-testid={`character-value-name-${i}`}
                />
              </td>
              <td>
                <select
                  value={v.kind}
                  onChange={(e) => {
                    const kind = e.target.value as CharacterValueKind
                    setValue(i, { kind, initial: createCharacterValue('x', kind).initial })
                  }}
                >
                  {(['number', 'text', 'bool'] as const).map((k) => (
                    <option key={k} value={k}>
                      {t(`objects.kind_${k}`)}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                {v.kind === 'bool' ? (
                  <input
                    type="checkbox"
                    checked={v.initial === true}
                    onChange={(e) => setValue(i, { initial: e.target.checked })}
                  />
                ) : (
                  <input
                    key={String(v.initial)}
                    type={v.kind === 'number' ? 'number' : 'text'}
                    defaultValue={String(v.initial)}
                    onBlur={(e) => {
                      const raw = e.currentTarget.value
                      const initial = v.kind === 'number' ? Number(raw) || 0 : raw
                      if (initial !== v.initial) setValue(i, { initial })
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    data-testid={`character-value-initial-${i}`}
                  />
                )}
              </td>
              <td>
                <code className="muted">
                  {c.key}.{v.name}
                </code>
              </td>
              <td>
                <button
                  type="button"
                  className="icon-button small"
                  title={t('characters.removeValue')}
                  onClick={() => set({ values: c.values.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        className="btn small"
        onClick={() =>
          set({
            values: [
              ...c.values,
              createCharacterValue(`${t('characters.valueName')}${c.values.length + 1}`),
            ],
          })
        }
        data-testid="character-add-value"
      >
        + {t('characters.addValue')}
      </button>
    </div>
  )
}
