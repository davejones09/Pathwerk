import {
  SETTINGS,
  addVariable,
  createVariable,
  reservedNames,
  variableNameProblem,
  type InputProps,
  type SliderProps,
  type ToggleProps,
  type Value,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NumberField, Row, TextField } from './Fields'
import { ColorField } from './ColorField'
import { FieldLabel } from './Help'
import { useProject } from '../store/project'
import { LANGUAGE_NAMES } from '../i18n'

type Update = (change: { props: Record<string, unknown> }, labelKey?: string) => void

const NEW = '__new__'

/**
 * Welcher Wert wird eingestellt? Eigene Variablen der passenden Art, änderbare Werte von
 * Figuren und Objekten, Einstellungen des Spielers – oder gleich eine neue Variable anlegen
 * (Davids Wunsch: weniger Wechsel zwischen den Reitern).
 */
function TargetField({
  value,
  kind,
  onChange,
}: {
  value: string
  kind: 'number' | 'bool' | 'input'
  onChange: (name: string) => void
}) {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<'number' | 'bool' | 'text'>(
    kind === 'input' ? 'text' : kind,
  )
  const [newInitial, setNewInitial] = useState('')
  if (!data) return null
  const fits = (k: string): boolean =>
    kind === 'input' ? k === 'text' || k === 'number' : k === kind
  const variables = data.variables.variables
  // Eingabefeld: eigene Text- und Zahl-Variablen, keine Einstellungen
  const own = variables.filter((v) => fits(v.type))
  const characterValues = data.characters.flatMap((c) =>
    c.values.filter((v) => fits(v.kind)).map((v) => `${c.key}.${v.name}`),
  )
  const objectValues = data.objects.flatMap((o) => {
    const type = data.objectTypes.find((ty) => ty.id === o.typeId)
    return (type?.fields ?? [])
      .filter((f) => f.mode === 'state' && fits(f.kind))
      .map((f) => `${o.key}.${f.name}`)
  })
  const settings = kind === 'input' ? [] : SETTINGS.filter((s) => s.type === kind)
  const known = [
    ...own.map((v) => v.name),
    ...characterValues,
    ...objectValues,
    ...settings.map((s) => s.name),
  ]
  const problem = creating
    ? variableNameProblem(newName, variables, null, reservedNames(data))
    : null
  function create(): void {
    if (!data || problem) return
    const type = kind === 'input' ? newType : kind
    const initial: Value =
      type === 'number'
        ? Number(newInitial.replace(',', '.')) || 0
        : type === 'bool'
          ? newInitial === 'true'
          : newInitial
    execute(addVariable(data, createVariable(newName.trim(), type, initial)))
    onChange(newName.trim())
    setCreating(false)
    setNewName('')
    setNewInitial('')
  }
  return (
    <>
      <label className="field">
        <FieldLabel text={t('controls.target')} help={t('help.controlTarget')} />
        <select
          value={creating ? NEW : value}
          onChange={(e) => {
            if (e.target.value === NEW) setCreating(true)
            else {
              setCreating(false)
              onChange(e.target.value)
            }
          }}
          className={value || creating ? undefined : 'invalid'}
          data-testid="control-target"
        >
          <option value="">{t('controls.chooseTarget')}</option>
          <option value={NEW}>{t('controls.newVariable')}</option>
          {value && !known.includes(value) && <option value={value}>{value} ⚠</option>}
          {own.length > 0 && (
            <optgroup label={t('controls.variables')}>
              {own.map((v) => (
                <option key={v.id} value={v.name}>
                  {v.name}
                </option>
              ))}
            </optgroup>
          )}
          {characterValues.length > 0 && (
            <optgroup label={t('controls.characterValues')}>
              {characterValues.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </optgroup>
          )}
          {objectValues.length > 0 && (
            <optgroup label={t('controls.objectValues')}>
              {objectValues.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </optgroup>
          )}
          {settings.length > 0 && (
            <optgroup label={t('controls.settings')}>
              {settings.map((s) => (
                <option key={s.name} value={s.name}>
                  {t(`controls.setting_${s.name}`)} ({s.name})
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {creating && (
        <div className="new-variable-box" data-testid="new-variable-box">
          <input
            autoFocus
            placeholder={t('controls.newVariableName')}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && create()}
            data-testid="new-variable-name"
          />
          {kind === 'input' && (
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as 'number' | 'text')}
              data-testid="new-variable-type"
            >
              <option value="text">{t('variables.types.text')}</option>
              <option value="number">{t('variables.types.number')}</option>
            </select>
          )}
          {kind === 'bool' ? (
            <select
              value={newInitial === 'true' ? 'true' : 'false'}
              onChange={(e) => setNewInitial(e.target.value)}
              data-testid="new-variable-initial"
            >
              <option value="false">{t('controls.startOff')}</option>
              <option value="true">{t('controls.startOn')}</option>
            </select>
          ) : (
            <input
              placeholder={t('controls.newVariableInitial')}
              value={newInitial}
              onChange={(e) => setNewInitial(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && create()}
              data-testid="new-variable-initial"
            />
          )}
          <button
            type="button"
            className="btn small primary"
            disabled={!!problem}
            onClick={create}
            data-testid="new-variable-create"
          >
            {t('controls.newVariableCreate')}
          </button>
          {problem && newName.trim() !== '' && (
            <small className="message error small">{t(`variables.nameProblem.${problem}`)}</small>
          )}
        </div>
      )}
    </>
  )
}

export function SliderFields({ props: p, update }: { props: SliderProps; update: Update }) {
  const { t } = useTranslation()
  const set = (change: Partial<SliderProps>): void =>
    update({ props: change }, 'commands.formatControl')
  return (
    <>
      <TargetField value={p.target} kind="number" onChange={(target) => set({ target })} />
      <Row>
        <NumberField
          label={t('controls.min')}
          value={p.min}
          onCommit={(min) => min < p.max && set({ min })}
        />
        <NumberField
          label={t('controls.max')}
          value={p.max}
          onCommit={(max) => max > p.min && set({ max })}
        />
        <NumberField
          label={t('controls.step')}
          value={p.step}
          step={0.1}
          onCommit={(step) => step > 0 && set({ step })}
        />
      </Row>
      <label className="check">
        <input
          type="checkbox"
          checked={p.showValue}
          onChange={() => set({ showValue: !p.showValue })}
        />
        {t('controls.showValue')}
      </label>
      <ColorField
        label={t('controls.trackColor')}
        value={p.trackColor}
        onCommit={(trackColor) => set({ trackColor })}
      />
      <ColorField
        label={t('controls.fillColor')}
        value={p.fillColor}
        onCommit={(fillColor) => set({ fillColor })}
      />
      <ColorField
        label={t('controls.knobColor')}
        value={p.knobColor}
        onCommit={(knobColor) => set({ knobColor })}
      />
      {p.showValue && (
        <>
          <ColorField
            label={t('inspector.color')}
            value={p.textColor}
            onCommit={(textColor) => set({ textColor })}
          />
          <NumberField
            label={t('inspector.fontSize')}
            value={p.fontSize}
            min={8}
            suffix="px"
            onCommit={(fontSize) => set({ fontSize })}
          />
        </>
      )}
    </>
  )
}

export function ToggleFields({ props: p, update }: { props: ToggleProps; update: Update }) {
  const { t } = useTranslation()
  const set = (change: Partial<ToggleProps>): void =>
    update({ props: change }, 'commands.formatControl')
  return (
    <>
      <TargetField value={p.target} kind="bool" onChange={(target) => set({ target })} />
      <ColorField
        label={t('controls.onColor')}
        value={p.onColor}
        onCommit={(onColor) => set({ onColor })}
      />
      <ColorField
        label={t('controls.offColor')}
        value={p.offColor}
        onCommit={(offColor) => set({ offColor })}
      />
      <ColorField
        label={t('controls.knobColor')}
        value={p.knobColor}
        onCommit={(knobColor) => set({ knobColor })}
      />
    </>
  )
}

/** Eingabefeld: welche Variable, Platzhalter, Länge, Aussehen */
export function InputFields({ props: p, update }: { props: InputProps; update: Update }) {
  const { t } = useTranslation()
  const languages = useProject((s) => s.data?.project.languages) ?? ['de']
  const set = (change: Partial<InputProps>): void =>
    update({ props: change }, 'commands.formatControl')
  return (
    <>
      <TargetField value={p.target} kind="input" onChange={(target) => set({ target })} />
      {languages.map((lang) => (
        <TextField
          key={lang}
          label={
            languages.length > 1
              ? `${t('controls.inputPlaceholder')} · ${LANGUAGE_NAMES[lang]}`
              : t('controls.inputPlaceholder')
          }
          help={t('help.inputPlaceholder')}
          value={p.placeholder[lang] ?? ''}
          placeholder={t('controls.inputPlaceholderExample')}
          testId={`input-placeholder-${lang}`}
          onCommit={(v) => set({ placeholder: { ...p.placeholder, [lang]: v } })}
        />
      ))}
      <Row>
        <NumberField
          label={t('controls.inputMaxLength')}
          help={t('help.inputMaxLength')}
          value={p.maxLength}
          min={1}
          onCommit={(maxLength) => set({ maxLength: Math.min(1000, Math.max(1, maxLength)) })}
        />
        <NumberField
          label={t('inspector.fontSize')}
          value={p.fontSize}
          min={1}
          suffix="px"
          onCommit={(fontSize) => set({ fontSize })}
        />
      </Row>
      <Row>
        <NumberField
          label={t('inspector.borderWidth')}
          value={p.borderWidth}
          min={0}
          suffix="px"
          onCommit={(borderWidth) => set({ borderWidth })}
        />
        <NumberField
          label={t('inspector.radius')}
          value={p.borderRadius}
          min={0}
          suffix="px"
          onCommit={(borderRadius) => set({ borderRadius })}
        />
      </Row>
      <ColorField
        label={t('controls.inputTextColor')}
        value={p.textColor}
        onCommit={(textColor) => set({ textColor })}
      />
      <ColorField
        label={t('controls.inputBackground')}
        value={p.backgroundColor}
        onCommit={(backgroundColor) => set({ backgroundColor })}
      />
      <ColorField
        label={t('controls.inputBorderColor')}
        value={p.borderColor}
        onCommit={(borderColor) => set({ borderColor })}
      />
    </>
  )
}
