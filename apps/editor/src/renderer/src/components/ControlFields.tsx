import { SETTINGS, type InputProps, type SliderProps, type ToggleProps } from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { NumberField, Row, TextField } from './Fields'
import { ColorField } from './ColorField'
import { FieldLabel } from './Help'
import { useProject } from '../store/project'
import { LANGUAGE_NAMES } from '../i18n'

type Update = (change: { props: Record<string, unknown> }, labelKey?: string) => void

/** Welcher Wert wird eingestellt? Eigene Variablen der passenden Art + Einstellungen des Spielers */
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
  const variables = useProject((s) => s.data?.variables.variables) ?? []
  // Eingabefeld: eigene Text- und Zahl-Variablen, keine Einstellungen
  const own = variables.filter((v) =>
    kind === 'input' ? v.type === 'text' || v.type === 'number' : v.type === kind,
  )
  const settings = kind === 'input' ? [] : SETTINGS.filter((s) => s.type === kind)
  const known = [...own.map((v) => v.name), ...settings.map((s) => s.name)]
  return (
    <label className="field">
      <FieldLabel text={t('controls.target')} help={t('help.controlTarget')} />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={value ? undefined : 'invalid'}
        data-testid="control-target"
      >
        <option value="">{t('controls.chooseTarget')}</option>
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
