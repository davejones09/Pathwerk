import {
  ARTBOARD,
  fontStack,
  resolveText,
  type ImageProps,
  type Language,
  type Orientation,
  type Page,
  type PageElement,
  type TextProps,
} from '@pathwerk/core'
import type { CSSProperties, ComponentType } from 'react'

/**
 * Zeichnet Seiten und Elemente. Wird im Editor, in der Vorschau und im exportierten Spiel benutzt –
 * damit sieht alles überall gleich aus (Grundregel 1).
 */

export interface RenderContext {
  language: Language
  /** Ausweichsprache, wenn ein Text in `language` fehlt */
  fallbackLanguage: Language
  orientation: Orientation
  /** Medien-ID → Adresse der Datei (Grundregel 3: nur die Medienverwaltung kennt Pfade) */
  resolveAsset: (id: string) => string | null
  /** Im Editor zeigen leere Elemente einen Platzhalter */
  mode: 'editor' | 'play'
  /** Platzhalter-Texte für den Editor (übersetzt vom Editor) */
  placeholders?: { text: string; image: string }
}

export interface ElementRendererProps<P = Record<string, unknown>> {
  element: PageElement<P>
  context: RenderContext
}

// Grundregel 10: Darstellung je Element-Art über ein Register
const renderers = new Map<string, ComponentType<ElementRendererProps<never>>>()

export function registerElementRenderer<P>(
  type: string,
  component: ComponentType<ElementRendererProps<P>>,
): void {
  renderers.set(type, component as unknown as ComponentType<ElementRendererProps<never>>)
}

function placeholderStyle(): CSSProperties {
  return {
    width: '100%',
    height: '100%',
    display: 'grid',
    placeItems: 'center',
    border: '4px dashed rgba(194, 90, 18, 0.7)',
    color: 'rgba(194, 90, 18, 0.9)',
    fontFamily: fontStack('Inter'),
    fontSize: 36,
    boxSizing: 'border-box',
  }
}

function ImageRenderer({ element, context }: ElementRendererProps<ImageProps>) {
  const { assetId, fit, borderRadius } = element.props
  const url = assetId ? context.resolveAsset(assetId) : null
  if (!url) {
    return context.mode === 'editor' ? (
      <div style={placeholderStyle()}>{context.placeholders?.image ?? '🖼'}</div>
    ) : null
  }
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      style={{
        width: '100%',
        height: '100%',
        objectFit: fit,
        borderRadius,
        display: 'block',
        userSelect: 'none',
      }}
    />
  )
}

const JUSTIFY = { top: 'flex-start', middle: 'center', bottom: 'flex-end' } as const

export function textStyle(p: TextProps): CSSProperties {
  return {
    fontFamily: fontStack(p.fontFamily),
    fontSize: p.fontSize,
    fontWeight: p.bold ? 700 : 400,
    fontStyle: p.italic ? 'italic' : 'normal',
    color: p.color,
    textAlign: p.align,
    lineHeight: p.lineHeight,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    textShadow: p.shadow ? '0 3px 10px rgba(0,0,0,0.6)' : undefined,
  }
}

export function textBoxStyle(p: TextProps): CSSProperties {
  return {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: JUSTIFY[p.verticalAlign],
    padding: p.padding,
    background: p.backgroundColor ?? 'transparent',
    borderRadius: p.borderRadius,
    boxSizing: 'border-box',
    overflow: 'hidden',
  }
}

function TextRenderer({ element, context }: ElementRendererProps<TextProps>) {
  const p = element.props
  const value = resolveText(p.text, context.language, context.fallbackLanguage)
  const empty = value.trim() === ''
  return (
    <div style={textBoxStyle(p)}>
      <div style={{ ...textStyle(p), opacity: empty && context.mode === 'editor' ? 0.35 : 1 }}>
        {empty && context.mode === 'editor' ? (context.placeholders?.text ?? 'Text') : value}
      </div>
    </div>
  )
}

registerElementRenderer('image', ImageRenderer)
registerElementRenderer('text', TextRenderer)

/** Ein einzelnes Element in Original-Koordinaten der Arbeitsfläche. */
export function ElementView({
  element,
  context,
  children,
}: {
  element: PageElement
  context: RenderContext
  /** Ersetzt den Inhalt – der Editor nutzt das für die Text-Bearbeitung direkt auf der Seite */
  children?: React.ReactNode
}) {
  const Renderer = renderers.get(element.type) as ComponentType<ElementRendererProps> | undefined
  const { x, y, width, height, rotation } = element.frame
  return (
    <div
      data-element-id={element.id}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        height,
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        opacity: element.opacity,
        display: element.hidden ? 'none' : undefined,
      }}
    >
      {children ?? (Renderer ? <Renderer element={element} context={context} /> : null)}
    </div>
  )
}

export function PageBackgroundView({ page, context }: { page: Page; context: RenderContext }) {
  const url = page.background.assetId ? context.resolveAsset(page.background.assetId) : null
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: page.background.color,
        backgroundImage: url ? `url("${url}")` : undefined,
        backgroundSize: page.background.fit,
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    />
  )
}

/** Eine komplette Seite in Originalgröße (1920 × 1080 bzw. 1080 × 1920). Skalieren übernimmt der Aufrufer. */
export function PageView({ page, context }: { page: Page; context: RenderContext }) {
  const board = ARTBOARD[context.orientation]
  return (
    <div
      style={{ position: 'relative', width: board.width, height: board.height, overflow: 'hidden' }}
    >
      <PageBackgroundView page={page} context={context} />
      {page.elements.map((el) => (
        <ElementView key={el.id} element={el} context={context} />
      ))}
    </div>
  )
}
