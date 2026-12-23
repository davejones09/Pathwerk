import {
  ANIMATION_KINDS,
  MAX_ANIMATION_MS,
  MAX_CLICK_STEP,
  TRANSITION_KINDS,
  onProject,
  setTransition,
  type AnimationKind,
  type ButtonTransition,
  type ElementAnimation,
  type TransitionKind,
  setMediaRadius,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { NumberField, Row } from './Fields'
import { FieldLabel } from './Help'
import { useProject } from '../store/project'

const seconds = (ms: number): number => Math.round(ms / 100) / 10
const toMs = (s: number): number =>
  Math.round(Math.max(0, Math.min(MAX_ANIMATION_MS / 1000, s)) * 1000)

/** Etappe 5e: wie ein Element beim Betreten der Seite erscheint */
export function AnimationFields({
  value,
  onChange,
}: {
  value: ElementAnimation
  onChange: (change: Partial<ElementAnimation>) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="inspector-section" data-testid="animation-fields">
      <label className="field">
        <FieldLabel text={t('motion.animation')} help={t('help.animation')} />
        <select
          value={value.kind}
          onChange={(e) => onChange({ kind: e.target.value as AnimationKind })}
          data-testid="animation-kind"
        >
          {ANIMATION_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`motion.anim_${k}`)}
            </option>
          ))}
        </select>
      </label>
      <Row>
        <label className="field">
          <FieldLabel text={t('motion.trigger')} help={t('help.animationTrigger')} />
          <select
            value={value.trigger}
            onChange={(e) => onChange({ trigger: e.target.value as 'enter' | 'click' })}
            data-testid="animation-trigger"
          >
            <option value="enter">{t('motion.triggerEnter')}</option>
            <option value="click">{t('motion.triggerClick')}</option>
          </select>
        </label>
        {value.trigger === 'click' && (
          <NumberField
            label={t('motion.step')}
            help={t('help.animationStep')}
            value={value.step}
            min={1}
            onCommit={(n) =>
              onChange({ step: Math.max(1, Math.min(MAX_CLICK_STEP, Math.round(n))) })
            }
            testId="animation-step"
          />
        )}
      </Row>
      {value.kind !== 'none' && (
        <Row>
          <NumberField
            label={t('motion.delay')}
            help={t('help.animationDelay')}
            value={seconds(value.delay)}
            step={0.1}
            min={0}
            suffix="s"
            onCommit={(s) => onChange({ delay: toMs(s) })}
            testId="animation-delay"
          />
          <NumberField
            label={t('motion.duration')}
            value={seconds(value.duration)}
            step={0.1}
            min={0}
            suffix="s"
            onCommit={(s) => onChange({ duration: toMs(s) })}
            testId="animation-duration"
          />
        </Row>
      )}
      {/* Prüfstein: Verschwinden – beim Klick Nr. … oder nach Zeit, mit Ausblenden */}
      <Row>
        <label className="field">
          <FieldLabel text={t('motion.hide')} help={t('help.animationHide')} />
          <select
            value={value.hide ?? 'none'}
            onChange={(e) => {
              const hide = e.target.value as 'none' | 'click' | 'time'
              onChange({
                hide,
                hideStep:
                  value.hideStep ??
                  Math.min(MAX_CLICK_STEP, (value.trigger === 'click' ? value.step : 0) + 1),
                hideAfter: value.hideAfter ?? 3000,
                hideDuration: value.hideDuration ?? 500,
              })
            }}
            data-testid="animation-hide"
          >
            <option value="none">{t('motion.hideNever')}</option>
            <option value="click">{t('motion.hideClick')}</option>
            <option value="time">{t('motion.hideTime')}</option>
          </select>
        </label>
        {value.hide === 'click' && (
          <NumberField
            label={t('motion.step')}
            value={value.hideStep ?? 1}
            min={1}
            onCommit={(n) =>
              onChange({ hideStep: Math.max(1, Math.min(MAX_CLICK_STEP, Math.round(n))) })
            }
            testId="animation-hide-step"
          />
        )}
        {value.hide === 'time' && (
          <NumberField
            label={t('motion.hideAfter')}
            value={seconds(value.hideAfter ?? 3000)}
            step={0.5}
            min={0}
            suffix="s"
            onCommit={(s) =>
              onChange({ hideAfter: Math.max(0, Math.min(600_000, Math.round(s * 1000))) })
            }
            testId="animation-hide-after"
          />
        )}
        {value.hide && value.hide !== 'none' && (
          <NumberField
            label={t('motion.hideDuration')}
            value={seconds(value.hideDuration ?? 500)}
            step={0.1}
            min={0}
            suffix="s"
            onCommit={(s) => onChange({ hideDuration: toMs(s) })}
            testId="animation-hide-duration"
          />
        )}
      </Row>
    </div>
  )
}

/** Button: Seitenübergang beim Klick */
export function ButtonTransitionField({
  value,
  onChange,
}: {
  value: ButtonTransition
  onChange: (value: ButtonTransition) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <label className="field">
      <FieldLabel text={t('motion.transition')} help={t('help.buttonTransition')} />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as ButtonTransition)}
        data-testid="button-transition"
      >
        <option value="default">{t('motion.useDefault')}</option>
        {TRANSITION_KINDS.map((k) => (
          <option key={k} value={k}>
            {t(`motion.trans_${k}`)}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Reiter „Projekt“: Standard-Seitenübergang */
export function TransitionSection(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const tr = data.project.transition
  const set = (change: Partial<typeof tr>): void =>
    execute(onProject(setTransition(data.project, { ...tr, ...change })))
  return (
    <div className="inspector-section" data-testid="transition-section">
      <label className="field">
        <FieldLabel text={t('motion.defaultTransition')} help={t('help.defaultTransition')} />
        <select
          value={tr.kind}
          onChange={(e) => set({ kind: e.target.value as TransitionKind })}
          data-testid="project-transition"
        >
          {TRANSITION_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`motion.trans_${k}`)}
            </option>
          ))}
        </select>
      </label>
      {tr.kind !== 'none' && (
        <NumberField
          label={t('motion.duration')}
          value={seconds(tr.duration)}
          step={0.05}
          min={0}
          suffix="s"
          onCommit={(s) => set({ duration: toMs(s) })}
          testId="project-transition-duration"
        />
      )}
    </div>
  )
}

/** Reiter „Projekt“: Standard-Eckrundung für neue Elemente mit Ecken */
export function MediaRadiusSection(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  return (
    <div className="inspector-section" data-testid="media-radius-section">
      <NumberField
        label={t('inspector.defaultMediaRadius')}
        help={t('help.defaultMediaRadius')}
        value={data.project.mediaRadius}
        min={0}
        suffix="px"
        onCommit={(v) => execute(onProject(setMediaRadius(data.project, v)))}
        testId="project-media-radius"
      />
    </div>
  )
}
