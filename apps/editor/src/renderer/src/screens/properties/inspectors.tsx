import { BarFields, ChartFields } from '../../components/ChartFields'
import type {
  AchievementListProps,
  BarProps,
  ChartProps,
  DialogBoxProps,
  LevelImageProps,
  TutorialHintProps,
} from '@pathwerk/core'
import {
  AchievementListFields,
  DialogBoxFields,
  TutorialHintFields,
} from '../../components/DialogFields'
import { AssetPicker } from '../../components/AssetPicker'
import {
  BUTTON_STATES,
  type ButtonLook,
  type ButtonProps,
  type ButtonState,
  type VideoProps,
  type RandomMediaProps,
  type SliderProps,
  type InputProps,
  type ToggleProps,
  BUILTIN_FONTS,
  IMAGE_FITS,
  fontStack,
  targetFromId,
  createButtonCondition,
  type ElementChange,
  type ImageFit,
  type ImageProps,
  type PageElement,
  type TextAlign,
  type TextProps,
  type VerticalAlign,
  objectFolderNames,
  type RepeaterProps,
} from '@pathwerk/core'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { StyleMark } from '../../components/StyleMark'
import { ActionsEditor } from '../../components/ActionsEditor'
import { ButtonClickSoundField } from '../../components/SoundFields'
import { ButtonTransitionField } from '../../components/MotionFields'
import { InputFields, SliderFields, ToggleFields } from '../../components/ControlFields'
import { RepeaterFields } from '../../components/RepeaterFields'
import {
  EffectFields,
  LevelImageFields,
  RandomMediaFields,
  VideoMusicField,
} from '../../components/MediaEffectFields'
import { FormulaField, TemplateProblem } from '../../components/FormulaField'
import { TargetSelect } from '../../components/TargetSelect'
import { TextLinkFields } from '../../components/TextLinkFields'
import { FieldLabel, Help } from '../../components/Help'
import { ColorField, NumberField, Row, TextField, Toggles } from '../../components/Fields'
import { LANGUAGE_NAMES } from '../../i18n'
import { useEditorUi } from '../../store/editor-ui'
import { useProject } from '../../store/project'

/**
 * Grundregel 10: Eigenschaften je Element-Art über ein Register.
 * Neue Element-Arten (Button, Video …) melden hier ihre eigene Eingabemaske an.
 */
export interface InspectorProps<P = Record<string, unknown>> {
  element: PageElement<P>
  update: (change: ElementChange, labelKey?: string) => void
}

const inspectors = new Map<string, ComponentType<InspectorProps<never>>>()

export function registerInspector<P>(
  type: string,
  component: ComponentType<InspectorProps<P>>,
): void {
  inspectors.set(type, component as unknown as ComponentType<InspectorProps<never>>)
}

export function getInspector(type: string): ComponentType<InspectorProps> | undefined {
  return inspectors.get(type) as ComponentType<InspectorProps> | undefined
}

function TextInspector({ element, update }: InspectorProps<TextProps>): React.JSX.Element {
  const { t } = useTranslation()
  const project = useProject((s) => s.project)
  const contentLanguage = useEditorUi((s) => s.contentLanguage)
  const p = element.props
  const set = (props: Partial<TextProps>, labelKey = 'commands.formatText'): void =>
    update({ props }, labelKey)
  const languages = project
    ? [project.mainLanguage, ...project.languages.filter((l) => l !== project.mainLanguage)]
    : []

  return (
    <>
      {languages.map((lang) => (
        <div key={lang}>
          <TextField
            multiline
            label={
              languages.length > 1
                ? `${t('inspector.text')} · ${LANGUAGE_NAMES[lang]}`
                : t('inspector.text')
            }
            value={p.text[lang] ?? ''}
            testId={`text-${lang}`}
            help={t('help.textPerLanguage')}
            onCommit={(v) => set({ text: { ...p.text, [lang]: v } }, 'commands.editText')}
          />
          <TemplateProblem text={p.text[lang] ?? ''} />
        </div>
      ))}
      {project && (
        <TextLinkFields props={p} set={set} language={contentLanguage ?? project.mainLanguage} />
      )}
      <StyleMark k="fontFamily">
        <label className="field">
          <FieldLabel text={t('inspector.font')} help={t('help.font')} />
          <select
            value={p.fontFamily}
            onChange={(e) => set({ fontFamily: e.target.value })}
            style={{ fontFamily: fontStack(p.fontFamily) }}
            data-testid="font-select"
          >
            {BUILTIN_FONTS.map((f) => (
              <option key={f.family} value={f.family} style={{ fontFamily: fontStack(f.family) }}>
                {f.family}
              </option>
            ))}
          </select>
        </label>
      </StyleMark>
      <StyleMark k="fontSize">
        <NumberField
          label={t('inspector.fontSize')}
          help={t('help.fontSize')}
          value={p.fontSize}
          min={1}
          max={2000}
          suffix="px"
          onCommit={(v) => set({ fontSize: v })}
          testId="font-size"
        />
      </StyleMark>
      <StyleMark k="color">
        <ColorField
          label={t('inspector.color')}
          help={t('help.color')}
          value={p.color}
          onCommit={(v) => set({ color: v })}
        />
      </StyleMark>
      <StyleMark k={['bold', 'italic', 'shadow']}>
        <Toggles<'bold' | 'italic' | 'shadow'>
          label={t('inspector.style')}
          help={t('help.textStyle')}
          value={
            [p.bold && 'bold', p.italic && 'italic', p.shadow && 'shadow'].filter(Boolean) as (
              'bold' | 'italic' | 'shadow'
            )[]
          }
          options={[
            { value: 'bold', label: 'B', title: t('inspector.bold') },
            { value: 'italic', label: 'I', title: t('inspector.italic') },
            { value: 'shadow', label: 'S', title: t('inspector.shadow') },
          ]}
          onChange={(v) => set({ [v]: !p[v] })}
        />
      </StyleMark>
      <StyleMark k="align">
        <Toggles<TextAlign>
          label={t('inspector.align')}
          help={t('help.align')}
          value={p.align}
          options={[
            { value: 'left', label: '⇤', title: t('inspector.left') },
            { value: 'center', label: '↔', title: t('inspector.center') },
            { value: 'right', label: '⇥', title: t('inspector.right') },
          ]}
          onChange={(v) => set({ align: v })}
        />
      </StyleMark>
      <label className="check">
        <input
          type="checkbox"
          checked={p.autoHeight}
          onChange={(e) => set({ autoHeight: e.target.checked })}
          data-testid="text-auto-height"
        />
        {t('inspector.autoHeight')}
        <Help text={t('help.autoHeight')} />
      </label>
      {/* Senkrechte Ausrichtung braucht eine feste Höhe – beim Mitwachsen passt der Kasten immer genau */}
      {!p.autoHeight && (
        <StyleMark k="verticalAlign">
          <Toggles<VerticalAlign>
            label={t('inspector.verticalAlign')}
            help={t('help.verticalAlign')}
            value={p.verticalAlign}
            options={[
              { value: 'top', label: '⤒', title: t('inspector.top') },
              { value: 'middle', label: '↕', title: t('inspector.middle') },
              { value: 'bottom', label: '⤓', title: t('inspector.bottom') },
            ]}
            onChange={(v) => set({ verticalAlign: v })}
          />
        </StyleMark>
      )}
      <Row>
        <StyleMark k="lineHeight">
          <NumberField
            label={t('inspector.lineHeight')}
            help={t('help.lineHeight')}
            value={p.lineHeight}
            step={0.05}
            min={0.5}
            max={5}
            onCommit={(v) => set({ lineHeight: v })}
          />
        </StyleMark>
        <StyleMark k="padding">
          <NumberField
            label={t('inspector.padding')}
            help={t('help.padding')}
            value={p.padding}
            min={0}
            suffix="px"
            onCommit={(v) => set({ padding: v })}
            testId="text-padding"
          />
        </StyleMark>
      </Row>
      <StyleMark k="backgroundColor">
        <label className="check">
          <input
            type="checkbox"
            checked={p.backgroundColor !== null}
            data-testid="text-background"
            onChange={(e) =>
              set(
                e.target.checked
                  ? // Mit Hintergrund etwas Abstand, damit der Text nicht am Rand klebt
                    { backgroundColor: '#000000b3', padding: Math.max(p.padding, 24) }
                  : { backgroundColor: null },
              )
            }
          />
          {t('inspector.background')}
          <Help text={t('help.textBackground')} />
        </label>
      </StyleMark>
      {p.backgroundColor !== null && (
        <>
          <StyleMark k="backgroundColor">
            <ColorField
              label={t('inspector.backgroundColor')}
              help={t('help.backgroundColor')}
              value={p.backgroundColor}
              alpha
              onCommit={(v) => set({ backgroundColor: v })}
            />
          </StyleMark>
          <StyleMark k="borderRadius">
            <NumberField
              label={t('inspector.radius')}
              help={t('help.radius')}
              value={p.borderRadius}
              min={0}
              suffix="px"
              onCommit={(v) => set({ borderRadius: v })}
            />
          </StyleMark>
        </>
      )}
    </>
  )
}

function ImageInspector({ element, update }: InspectorProps<ImageProps>): React.JSX.Element {
  const { t } = useTranslation()
  const { dir, media, data } = useProject()
  const p = element.props
  const images = media?.assets.filter((a) => a.kind === 'image') ?? []
  const asset = images.find((a) => a.id === p.assetId)

  const source = p.fromObject ? (p.fromObject.folder === null ? 'main' : 'folder') : 'file'
  const folders = data ? objectFolderNames(data) : []

  return (
    <>
      {(data?.objects.length ?? 0) > 0 && (
        <label className="field">
          <FieldLabel text={t('inspector.imageSource')} help={t('help.imageSource')} />
          <select
            value={source}
            onChange={(e) =>
              update(
                {
                  props: {
                    fromObject:
                      e.target.value === 'file'
                        ? null
                        : { folder: e.target.value === 'main' ? null : (folders[0] ?? '') },
                  },
                },
                'commands.changeImage',
              )
            }
            data-testid="image-source"
          >
            <option value="file">{t('inspector.imageSource_file')}</option>
            <option value="main">{t('inspector.imageSource_main')}</option>
            <option value="folder">{t('inspector.imageSource_folder')}</option>
          </select>
        </label>
      )}
      {p.fromObject && p.fromObject.folder !== null && (
        <>
          <TextField
            label={t('inspector.imageFolder')}
            help={t('help.imageFolder')}
            value={p.fromObject.folder}
            list="object-folder-names"
            onCommit={(folder) =>
              update({ props: { fromObject: { folder: folder.trim() } } }, 'commands.changeImage')
            }
            testId="image-folder"
          />
          <datalist id="object-folder-names">
            {folders.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
        </>
      )}
      {p.fromObject && <small className="muted">{t('inspector.imageFromObjectHint')}</small>}
      {!p.fromObject && (
        <>
          <div className="field">
            <FieldLabel text={t('inspector.image')} help={t('help.image')} />
            <AssetPicker
              value={p.assetId}
              kinds={['image']}
              emptyLabel={t('inspector.noImage')}
              onChange={(id) => update({ props: { assetId: id } }, 'commands.changeImage')}
              testId="image-select"
            />
          </div>
          {asset && dir && (
            <div className="thumb inspector-thumb">
              <img src={window.pathwerk?.media.previewUrl(dir, asset.id)} alt="" />
            </div>
          )}
          {p.assetId && !asset && (
            <p className="message warning small">{t('inspector.imageMissing')}</p>
          )}
        </>
      )}
      <label className="field">
        <FieldLabel text={t('inspector.fit')} help={t('help.fit')} />
        <select
          value={p.fit}
          onChange={(e) =>
            update({ props: { fit: e.target.value as ImageFit } }, 'commands.formatImage')
          }
        >
          {IMAGE_FITS.map((f) => (
            <option key={f} value={f}>
              {t(`inspector.fit_${f}`)}
            </option>
          ))}
        </select>
      </label>
      <NumberField
        label={t('inspector.radius')}
        help={t('help.radius')}
        value={p.borderRadius}
        min={0}
        suffix="px"
        onCommit={(v) => update({ props: { borderRadius: v } }, 'commands.formatImage')}
      />
      {asset?.width && asset.height && (
        <button
          type="button"
          className="btn"
          onClick={() =>
            update(
              {
                frame: { height: Math.round((element.frame.width * asset.height!) / asset.width!) },
              },
              'commands.resizeElement',
            )
          }
        >
          {t('inspector.useImageRatio')}
        </button>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={p.lockRatio}
          onChange={() => update({ props: { lockRatio: !p.lockRatio } }, 'commands.formatImage')}
          data-testid="lock-ratio"
        />
        {t('inspector.lockRatio')}
        <Help text={t('help.lockRatio')} />
      </label>
      <EffectFields props={p} update={update} />
    </>
  )
}

function ButtonInspector({ element, update }: InspectorProps<ButtonProps>): React.JSX.Element {
  const { t } = useTranslation()
  const { project } = useProject()
  const preview = useEditorUi((s) => s.buttonPreview[element.id] ?? 'normal')
  const setPreview = useEditorUi((s) => s.setButtonPreview)
  const p = element.props
  const set = (props: Partial<ButtonProps>, labelKey = 'commands.formatButton'): void =>
    update({ props }, labelKey)
  const setLook = (state: ButtonState, change: Partial<ButtonLook>): void =>
    set({ [state]: { ...p[state], ...change } } as Partial<ButtonProps>)
  const languages = project
    ? [project.mainLanguage, ...project.languages.filter((l) => l !== project.mainLanguage)]
    : []
  const look = p[preview]
  const isNormal = preview === 'normal'
  const inherit = t('inspector.likeNormal')

  return (
    <>
      {languages.map((lang) => (
        <TextField
          key={lang}
          label={
            languages.length > 1
              ? `${t('inspector.label')} · ${LANGUAGE_NAMES[lang]}`
              : t('inspector.label')
          }
          value={p.label[lang] ?? ''}
          testId={`label-${lang}`}
          help={t('help.buttonLabel')}
          onCommit={(v) => set({ label: { ...p.label, [lang]: v } }, 'commands.editText')}
        />
      ))}
      <label className="field">
        <FieldLabel text={t('inspector.target')} help={t('help.buttonTarget')} />
        <TargetSelect
          value={p.target}
          onChange={(id) =>
            update(
              { props: { target: targetFromId(id) } },
              id ? 'commands.connectButton' : 'commands.disconnectButton',
            )
          }
          // Rot nur, wenn der Button gar nichts tut (kein Ziel, keine Aktionen) oder das Ziel fehlt
          highlightEmpty={p.actions.length === 0}
          emptyLabel={p.actions.length > 0 ? t('inspector.stayOnPage') : t('inspector.noTarget')}
          testId="button-target"
        />
      </label>
      <div className="inspector-section" data-testid="button-logic">
        <FormulaField
          label={t('inspector.enabledIf')}
          help={t('help.enabledIf')}
          value={p.enabledIf}
          kind="expression"
          placeholder={t('inspector.enabledIfPlaceholder')}
          onCommit={(enabledIf) => set({ enabledIf }, 'commands.buttonCondition')}
          testId="enabled-if"
        />
        {(p.enabledIf.trim() !== '' || p.moreConditions.length > 0) && (
          <>
            <Toggles<'grey' | 'hide'>
              label={t('inspector.whenDisabled')}
              help={t('help.whenDisabled')}
              value={p.whenDisabled}
              options={[
                { value: 'grey', label: t('inspector.whenDisabledGrey') },
                { value: 'hide', label: t('inspector.whenDisabledHide') },
              ]}
              onChange={(whenDisabled) => set({ whenDisabled }, 'commands.buttonCondition')}
            />
            {p.whenDisabled === 'grey' &&
              languages.map((lang) => (
                <TextField
                  key={lang}
                  label={
                    languages.length > 1
                      ? `${t('inspector.disabledHint')} · ${LANGUAGE_NAMES[lang]}`
                      : t('inspector.disabledHint')
                  }
                  help={t('help.disabledHint')}
                  value={p.disabledHint[lang] ?? ''}
                  placeholder={t('inspector.disabledHintPlaceholder')}
                  testId={`disabled-hint-${lang}`}
                  onCommit={(v) =>
                    set(
                      { disabledHint: { ...p.disabledHint, [lang]: v } },
                      'commands.buttonCondition',
                    )
                  }
                />
              ))}
            {p.moreConditions.map((c, i) => (
              <div key={c.id} className="more-condition" data-testid="more-condition">
                <div className="more-condition-head">
                  <span>{t('inspector.moreCondition', { n: i + 2 })}</span>
                  <button
                    type="button"
                    className="icon-button"
                    title={t('inspector.removeCondition')}
                    onClick={() =>
                      set(
                        { moreConditions: p.moreConditions.filter((x) => x.id !== c.id) },
                        'commands.buttonCondition',
                      )
                    }
                    data-testid={`more-condition-remove-${i}`}
                  >
                    ✕
                  </button>
                </div>
                <FormulaField
                  label={t('inspector.enabledIf')}
                  help={t('help.moreCondition')}
                  value={c.condition}
                  kind="expression"
                  placeholder={t('inspector.moreConditionPlaceholder')}
                  onCommit={(condition) =>
                    set(
                      {
                        moreConditions: p.moreConditions.map((x) =>
                          x.id === c.id ? { ...x, condition } : x,
                        ),
                      },
                      'commands.buttonCondition',
                    )
                  }
                  testId={`more-condition-${i}`}
                />
                {p.whenDisabled === 'grey' &&
                  languages.map((lang) => (
                    <TextField
                      key={lang}
                      label={
                        languages.length > 1
                          ? `${t('inspector.disabledHint')} · ${LANGUAGE_NAMES[lang]}`
                          : t('inspector.disabledHint')
                      }
                      help={t('help.disabledHint')}
                      value={c.hint[lang] ?? ''}
                      placeholder={t('inspector.moreHintPlaceholder')}
                      testId={`more-condition-hint-${i}-${lang}`}
                      onCommit={(v) =>
                        set(
                          {
                            moreConditions: p.moreConditions.map((x) =>
                              x.id === c.id ? { ...x, hint: { ...x.hint, [lang]: v } } : x,
                            ),
                          },
                          'commands.buttonCondition',
                        )
                      }
                    />
                  ))}
              </div>
            ))}
            <button
              type="button"
              className="btn small"
              onClick={() =>
                set(
                  { moreConditions: [...p.moreConditions, createButtonCondition()] },
                  'commands.buttonCondition',
                )
              }
              data-testid="add-more-condition"
            >
              {t('inspector.addCondition')}
            </button>
          </>
        )}
        <ActionsEditor
          label={t('inspector.actions')}
          help={t('help.buttonActions')}
          actions={p.actions}
          onChange={(actions, labelKey) => set({ actions }, labelKey)}
        />
        <ButtonClickSoundField
          value={p.clickSound ?? 'default'}
          onChange={(clickSound) => set({ clickSound })}
        />
        <ButtonTransitionField
          value={p.transition ?? 'default'}
          onChange={(transition) => set({ transition })}
        />
      </div>
      <StyleMark k="fontFamily">
        <label className="field">
          <FieldLabel text={t('inspector.font')} help={t('help.font')} />
          <select
            value={p.fontFamily}
            onChange={(e) => set({ fontFamily: e.target.value })}
            style={{ fontFamily: fontStack(p.fontFamily) }}
          >
            {BUILTIN_FONTS.map((f) => (
              <option key={f.family} value={f.family} style={{ fontFamily: fontStack(f.family) }}>
                {f.family}
              </option>
            ))}
          </select>
        </label>
      </StyleMark>
      <Row>
        <StyleMark k="fontSize">
          <NumberField
            label={t('inspector.fontSize')}
            help={t('help.fontSize')}
            value={p.fontSize}
            min={1}
            max={2000}
            suffix="px"
            onCommit={(v) => set({ fontSize: v })}
          />
        </StyleMark>
        <StyleMark k="borderRadius">
          <NumberField
            label={t('inspector.radius')}
            help={t('help.radius')}
            value={p.borderRadius}
            min={0}
            suffix="px"
            onCommit={(v) => set({ borderRadius: v })}
          />
        </StyleMark>
      </Row>
      <Row>
        <StyleMark k="borderWidth">
          <NumberField
            label={t('inspector.borderWidth')}
            help={t('help.borderWidth')}
            value={p.borderWidth}
            min={0}
            max={200}
            suffix="px"
            onCommit={(v) => set({ borderWidth: v })}
          />
        </StyleMark>
        <StyleMark k={['bold', 'shadow']}>
          <Toggles<'bold' | 'shadow'>
            label={t('inspector.style')}
            help={t('help.textStyle')}
            value={
              [p.bold && 'bold', p.shadow && 'shadow'].filter(Boolean) as ('bold' | 'shadow')[]
            }
            options={[
              { value: 'bold', label: 'B', title: t('inspector.bold') },
              { value: 'shadow', label: 'S', title: t('inspector.shadow') },
            ]}
            onChange={(v) => set({ [v]: !p[v] })}
          />
        </StyleMark>
      </Row>

      <StyleMark k={preview}>
        <div className="state-box">
          <Toggles<ButtonState>
            label={t('inspector.buttonState')}
            help={t('help.buttonState')}
            value={preview}
            options={BUTTON_STATES.map((s) => ({ value: s, label: t(`inspector.state_${s}`) }))}
            onChange={(s) => setPreview(element.id, s)}
          />
          <small className="muted">
            {t(isNormal ? 'inspector.stateHintNormal' : 'inspector.stateHint')}
          </small>
          <OptionalColor
            label={t('inspector.backgroundColor')}
            help={t('help.backgroundColor')}
            value={look.backgroundColor}
            alpha
            inherit={inherit}
            allowNone={isNormal}
            onChange={(v) => setLook(preview, { backgroundColor: v })}
          />
          <OptionalColor
            label={t('inspector.textColor')}
            help={t('help.textColor')}
            value={look.textColor}
            inherit={inherit}
            onChange={(v) => setLook(preview, { textColor: v })}
          />
          {p.borderWidth > 0 && (
            <OptionalColor
              label={t('inspector.borderColor')}
              help={t('help.borderColor')}
              value={look.borderColor}
              alpha
              inherit={inherit}
              onChange={(v) => setLook(preview, { borderColor: v })}
            />
          )}
          <div className="field">
            <FieldLabel text={t('inspector.buttonImage')} help={t('help.buttonImage')} />
            <AssetPicker
              value={look.imageAssetId ?? null}
              kinds={['image']}
              emptyLabel={isNormal ? t('inspector.noImage') : inherit}
              onChange={(id) => setLook(preview, { imageAssetId: id as never })}
              testId="button-image"
            />
          </div>
          <Row>
            <NumberField
              label={t('inspector.scale')}
              help={t('help.buttonScale')}
              value={Math.round((look.scale ?? p.normal.scale ?? 1) * 100)}
              min={10}
              max={500}
              suffix="%"
              onCommit={(v) => setLook(preview, { scale: v / 100 })}
            />
            <NumberField
              label={t('inspector.opacity')}
              help={t('help.opacity')}
              value={Math.round((look.opacity ?? p.normal.opacity ?? 1) * 100)}
              min={0}
              max={100}
              suffix="%"
              onCommit={(v) => setLook(preview, { opacity: v / 100 })}
            />
          </Row>
        </div>
      </StyleMark>
    </>
  )
}

/** Farbe, die auch „wie normal“ (null) sein kann. */
function OptionalColor({
  label,
  help,
  alpha = false,
  value,
  inherit,
  allowNone = false,
  onChange,
}: {
  label: string
  help?: string
  /** Deckkraft-Regler anzeigen */
  alpha?: boolean
  value: string | null
  inherit: string
  allowNone?: boolean
  onChange: (value: string | null) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div className="optional-color">
      <label className="check">
        <input
          type="checkbox"
          checked={value !== null}
          onChange={(e) => onChange(e.target.checked ? '#ffffff' : null)}
        />
        {label}
        {value === null && (
          <small className="muted">({allowNone ? t('inspector.none') : inherit})</small>
        )}
        {help && <Help text={help} />}
      </label>
      {value !== null && <ColorField label="" value={value} alpha={alpha} onCommit={onChange} />}
    </div>
  )
}

function VideoInspector({ element, update }: InspectorProps<VideoProps>): React.JSX.Element {
  const { t } = useTranslation()
  const { media } = useProject()
  const p = element.props
  const videos = media?.assets.filter((a) => a.kind === 'video') ?? []
  const asset = videos.find((a) => a.id === p.assetId)
  const toggle = (key: 'autoplay' | 'loop' | 'muted' | 'controls' | 'lockRatio'): void =>
    update({ props: { [key]: !p[key] } }, 'commands.formatVideo')

  return (
    <>
      <div className="field">
        <FieldLabel text={t('inspector.video')} help={t('help.video')} />
        <AssetPicker
          value={p.assetId}
          kinds={['video']}
          emptyLabel={t('inspector.noVideo')}
          onChange={(id) => update({ props: { assetId: id } }, 'commands.changeVideo')}
          testId="video-select"
        />
      </div>
      {p.assetId && !asset && (
        <p className="message warning small">{t('inspector.videoMissing')}</p>
      )}
      <label className="field">
        <FieldLabel text={t('inspector.fit')} help={t('help.fit')} />
        <select
          value={p.fit}
          onChange={(e) => update({ props: { fit: e.target.value } }, 'commands.formatVideo')}
        >
          <option value="contain">{t('inspector.fit_contain')}</option>
          <option value="cover">{t('inspector.fit_cover')}</option>
        </select>
      </label>
      <NumberField
        label={t('inspector.radius')}
        help={t('help.radius')}
        value={p.borderRadius}
        min={0}
        suffix="px"
        onCommit={(v) => update({ props: { borderRadius: v } }, 'commands.formatVideo')}
        testId="video-radius"
      />
      {(['autoplay', 'loop', 'muted', 'controls', 'lockRatio'] as const).map((key) => (
        <label key={key} className="check">
          <input type="checkbox" checked={p[key]} onChange={() => toggle(key)} />
          {t(`inspector.video_${key}`)}
          <Help text={t(`help.video_${key}`)} />
        </label>
      ))}
      {asset?.width && asset.height && (
        <button
          type="button"
          className="btn"
          onClick={() =>
            update(
              {
                frame: { height: Math.round((element.frame.width * asset.height!) / asset.width!) },
              },
              'commands.resizeElement',
            )
          }
        >
          {t('inspector.useVideoRatio')}
        </button>
      )}
      {!p.muted && <VideoMusicField value={p.musicDuring} update={update} />}
      <EffectFields props={p} update={update} />
      <small className="muted">{t('inspector.videoHint')}</small>
    </>
  )
}

registerInspector('text', TextInspector)
registerInspector('image', ImageInspector)
registerInspector('button', ButtonInspector)
registerInspector('video', VideoInspector)
registerInspector(
  'randomMedia',
  function RandomMediaInspector({
    element,
    update,
  }: InspectorProps<RandomMediaProps>): React.JSX.Element {
    return <RandomMediaFields props={element.props} update={update} />
  },
)
registerInspector(
  'slider',
  function SliderInspector({ element, update }: InspectorProps<SliderProps>): React.JSX.Element {
    return <SliderFields props={element.props} update={update} />
  },
)
registerInspector(
  'input',
  function InputInspector({ element, update }: InspectorProps<InputProps>): React.JSX.Element {
    return <InputFields props={element.props} update={update} />
  },
)
registerInspector(
  'toggle',
  function ToggleInspector({ element, update }: InspectorProps<ToggleProps>): React.JSX.Element {
    return <ToggleFields props={element.props} update={update} />
  },
)

registerInspector(
  'tutorialHint',
  function TutorialHintInspector({
    element,
    update,
  }: InspectorProps<TutorialHintProps>): React.JSX.Element {
    return <TutorialHintFields props={element.props} update={update} />
  },
)
registerInspector(
  'achievementList',
  function AchievementListInspector({
    element,
    update,
  }: InspectorProps<AchievementListProps>): React.JSX.Element {
    return <AchievementListFields props={element.props} update={update} />
  },
)
registerInspector(
  'dialogBox',
  function DialogBoxInspector({
    element,
    update,
  }: InspectorProps<DialogBoxProps>): React.JSX.Element {
    return <DialogBoxFields props={element.props} update={update} />
  },
)
registerInspector(
  'levelImage',
  function LevelImageInspector({
    element,
    update,
  }: InspectorProps<LevelImageProps>): React.JSX.Element {
    return <LevelImageFields props={element.props} update={update} />
  },
)
registerInspector(
  'bar',
  function BarInspector({ element, update }: InspectorProps<BarProps>): React.JSX.Element {
    return <BarFields props={element.props} update={update} />
  },
)
registerInspector(
  'chart',
  function ChartInspector({ element, update }: InspectorProps<ChartProps>): React.JSX.Element {
    return <ChartFields props={element.props} update={update} />
  },
)

registerInspector(
  'repeater',
  function RepeaterInspector({
    element,
    update,
  }: InspectorProps<RepeaterProps>): React.JSX.Element {
    return <RepeaterFields props={element.props} update={update} />
  },
)
