import {
  BUILTIN_FONTS,
  IMAGE_FITS,
  fontStack,
  type ElementChange,
  type ImageFit,
  type ImageProps,
  type PageElement,
  type TextAlign,
  type TextProps,
  type VerticalAlign,
} from '@pathwerk/core'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { ColorField, NumberField, Row, TextField, Toggles } from '../../components/Fields'
import { LANGUAGE_NAMES } from '../../i18n'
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
  const p = element.props
  const set = (props: Partial<TextProps>, labelKey = 'commands.formatText'): void =>
    update({ props }, labelKey)
  const languages = project
    ? [project.mainLanguage, ...project.languages.filter((l) => l !== project.mainLanguage)]
    : []

  return (
    <>
      {languages.map((lang) => (
        <TextField
          key={lang}
          multiline
          label={
            languages.length > 1
              ? `${t('inspector.text')} · ${LANGUAGE_NAMES[lang]}`
              : t('inspector.text')
          }
          value={p.text[lang] ?? ''}
          testId={`text-${lang}`}
          onCommit={(v) => set({ text: { ...p.text, [lang]: v } }, 'commands.editText')}
        />
      ))}
      <label className="field">
        <span>{t('inspector.font')}</span>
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
      <Row>
        <NumberField
          label={t('inspector.fontSize')}
          value={p.fontSize}
          min={1}
          max={2000}
          suffix="px"
          onCommit={(v) => set({ fontSize: v })}
          testId="font-size"
        />
        <ColorField
          label={t('inspector.color')}
          value={p.color}
          onCommit={(v) => set({ color: v })}
        />
      </Row>
      <Toggles<'bold' | 'italic' | 'shadow'>
        label={t('inspector.style')}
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
      <Toggles<TextAlign>
        label={t('inspector.align')}
        value={p.align}
        options={[
          { value: 'left', label: '⇤', title: t('inspector.left') },
          { value: 'center', label: '↔', title: t('inspector.center') },
          { value: 'right', label: '⇥', title: t('inspector.right') },
        ]}
        onChange={(v) => set({ align: v })}
      />
      <Toggles<VerticalAlign>
        label={t('inspector.verticalAlign')}
        value={p.verticalAlign}
        options={[
          { value: 'top', label: '⤒', title: t('inspector.top') },
          { value: 'middle', label: '↕', title: t('inspector.middle') },
          { value: 'bottom', label: '⤓', title: t('inspector.bottom') },
        ]}
        onChange={(v) => set({ verticalAlign: v })}
      />
      <Row>
        <NumberField
          label={t('inspector.lineHeight')}
          value={p.lineHeight}
          step={0.05}
          min={0.5}
          max={5}
          onCommit={(v) => set({ lineHeight: v })}
        />
        <NumberField
          label={t('inspector.padding')}
          value={p.padding}
          min={0}
          suffix="px"
          onCommit={(v) => set({ padding: v })}
        />
      </Row>
      <label className="check">
        <input
          type="checkbox"
          checked={p.backgroundColor !== null}
          onChange={(e) => set({ backgroundColor: e.target.checked ? '#000000' : null })}
        />
        {t('inspector.background')}
      </label>
      {p.backgroundColor !== null && (
        <Row>
          <ColorField
            label={t('inspector.backgroundColor')}
            value={p.backgroundColor}
            onCommit={(v) => set({ backgroundColor: v })}
          />
          <NumberField
            label={t('inspector.radius')}
            value={p.borderRadius}
            min={0}
            suffix="px"
            onCommit={(v) => set({ borderRadius: v })}
          />
        </Row>
      )}
    </>
  )
}

function ImageInspector({ element, update }: InspectorProps<ImageProps>): React.JSX.Element {
  const { t } = useTranslation()
  const { dir, media } = useProject()
  const p = element.props
  const images = media?.assets.filter((a) => a.kind === 'image') ?? []
  const asset = images.find((a) => a.id === p.assetId)

  return (
    <>
      <label className="field">
        <span>{t('inspector.image')}</span>
        <select
          value={p.assetId ?? ''}
          onChange={(e) =>
            update({ props: { assetId: e.target.value || null } }, 'commands.changeImage')
          }
          data-testid="image-select"
        >
          <option value="">{t('inspector.noImage')}</option>
          {images.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.category})
            </option>
          ))}
        </select>
      </label>
      {asset && dir && (
        <div className="thumb inspector-thumb">
          <img src={window.pathwerk?.media.previewUrl(dir, asset.id)} alt="" />
        </div>
      )}
      {p.assetId && !asset && (
        <p className="message warning small">{t('inspector.imageMissing')}</p>
      )}
      <label className="field">
        <span>{t('inspector.fit')}</span>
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
    </>
  )
}

registerInspector('text', TextInspector)
registerInspector('image', ImageInspector)
