import {
  ARTBOARD,
  pageSize,
  anchoredFrame,
  fontStack,
  resolveButtonLook,
  type ButtonProps,
  type ButtonState,
  type VideoProps,
  resolveText,
  renderTemplate,
  isButtonEnabled,
  isElementVisible,
  type FormulaEnvironment,
  type ImageProps,
  type Language,
  type Orientation,
  type Page,
  type PageElement,
  type TextProps,
} from '@pathwerk/core'
import { useEffect, useRef, useState, type CSSProperties, type ComponentType } from 'react'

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
  /**
   * editor = Arbeitsfläche (Platzhalter, nichts spielt ab)
   * play = Spiel und Vorschau (Videos laufen, Buttons reagieren)
   * thumbnail = Vorschaubildchen in Listen (still: nichts spielt ab, keine Platzhalter, kein Ton)
   */
  mode: 'editor' | 'play' | 'thumbnail'
  /** Platzhalter-Texte für den Editor (übersetzt vom Editor) */
  placeholders?: { text: string; image: string; video: string; button: string }
  /** Editor: Button-Zustand, der gerade angesehen wird (Element-ID → Zustand) */
  previewStates?: Record<string, ButtonState>
  /** Spiel: ein Button wurde angeklickt */
  onButtonClick?: (element: PageElement) => void
  /** Spiel: aktuelle Werte – `{geld}` in Texten wird damit gefüllt (im Editor bleibt `{geld}` sichtbar) */
  env?: FormulaEnvironment
}

/** Text für die Anzeige: im Spiel mit eingesetzten Werten, sonst wie geschrieben. */
export function displayText(text: string, context: RenderContext): string {
  return context.env && context.mode === 'play'
    ? renderTemplate(text, context.env, context.language)
    : text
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
  const value = displayText(
    resolveText(p.text, context.language, context.fallbackLanguage),
    context,
  )
  const empty = value.trim() === ''
  return (
    <div style={textBoxStyle(p)}>
      <div style={{ ...textStyle(p), opacity: empty && context.mode === 'editor' ? 0.35 : 1 }}>
        {empty && context.mode === 'editor' ? (context.placeholders?.text ?? 'Text') : value}
      </div>
    </div>
  )
}

function ButtonRenderer({ element, context }: ElementRendererProps<ButtonProps>) {
  const p = element.props
  const [hover, setHover] = useState(false)
  const [pressed, setPressed] = useState(false)
  const playing = context.mode === 'play'
  // Im Spiel: Bedingung nicht erfüllt → „Gesperrt“-Aussehen (Klick zeigt den Hinweis)
  const enabled =
    !playing || !context.env || isButtonEnabled(element as unknown as PageElement, context.env)
  const state: ButtonState = playing
    ? !enabled
      ? 'disabled'
      : pressed
        ? 'pressed'
        : hover
          ? 'hover'
          : 'normal'
    : (context.previewStates?.[element.id] ?? 'normal')
  const look = resolveButtonLook(p, state)
  const image = look.imageAssetId ? context.resolveAsset(look.imageAssetId) : null
  const label = displayText(
    resolveText(p.label, context.language, context.fallbackLanguage),
    context,
  )
  const showPlaceholder = !playing && label.trim() === '' && !image

  return (
    <div
      role={playing ? 'button' : undefined}
      aria-disabled={playing && !enabled ? true : undefined}
      tabIndex={playing ? 0 : undefined}
      onPointerEnter={playing ? () => setHover(true) : undefined}
      onPointerLeave={
        playing
          ? () => {
              setHover(false)
              setPressed(false)
            }
          : undefined
      }
      onPointerDown={playing ? () => setPressed(true) : undefined}
      onPointerUp={
        playing
          ? () => {
              if (pressed) context.onButtonClick?.(element as unknown as PageElement)
              setPressed(false)
            }
          : undefined
      }
      style={{
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '0 0.6em',
        background: look.backgroundColor ?? 'transparent',
        backgroundImage: image ? `url("${image}")` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        border:
          p.borderWidth > 0 && look.borderColor
            ? `${p.borderWidth}px solid ${look.borderColor}`
            : 'none',
        borderRadius: p.borderRadius,
        boxShadow: p.shadow ? '0 6px 18px rgba(0,0,0,0.35)' : undefined,
        color: look.textColor,
        fontFamily: fontStack(p.fontFamily),
        fontSize: p.fontSize,
        fontWeight: p.bold ? 700 : 400,
        lineHeight: 1.15,
        opacity: look.opacity,
        transform: look.scale !== 1 ? `scale(${look.scale})` : undefined,
        transition: 'transform 120ms ease, background-color 120ms ease, color 120ms ease',
        cursor: playing ? (enabled ? 'pointer' : 'not-allowed') : undefined,
        userSelect: 'none',
        overflow: 'hidden',
      }}
    >
      {showPlaceholder ? (
        <span style={{ opacity: 0.5 }}>{context.placeholders?.button ?? 'Button'}</span>
      ) : (
        label
      )}
    </div>
  )
}

function VideoRenderer({ element, context }: ElementRendererProps<VideoProps>) {
  const p = element.props
  const url = p.assetId ? context.resolveAsset(p.assetId) : null
  const playing = context.mode === 'play'
  const ref = useRef<HTMLVideoElement>(null)
  const autoplay = playing && p.autoplay

  // Außerhalb des Spiels immer stumm und angehalten – auch falls der Browser `muted` nicht übernimmt
  useEffect(() => {
    const el = ref.current
    if (el && !playing) {
      el.muted = true
      el.pause()
    }
  }, [playing, url])

  // Autostart erst, wenn das Video ins Bild kommt (lange Seiten); weggescrollt → Pause
  useEffect(() => {
    const el = ref.current
    if (!el || !autoplay) return
    if (typeof IntersectionObserver === 'undefined') {
      void el.play().catch(() => undefined)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void el.play().catch(() => undefined)
        else el.pause()
      },
      { threshold: 0.5 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [autoplay, url])

  if (!url) {
    return context.mode === 'editor' ? (
      <div style={placeholderStyle()}>{context.placeholders?.video ?? '▶'}</div>
    ) : null
  }
  return (
    <video
      ref={ref}
      src={url}
      // Im Editor und in Vorschaubildern nur das erste Bild zeigen, im Spiel nach den Einstellungen abspielen
      preload={playing ? 'auto' : 'metadata'}
      loop={playing && p.loop}
      muted={!playing || p.muted}
      controls={playing && p.controls}
      // Im Spiel: kein „Herunterladen“ in der Abspiel-Leiste, kein Bild-im-Bild, kein Rechtsklick-Menü
      controlsList="nodownload noplaybackrate noremoteplayback"
      disablePictureInPicture
      onContextMenu={(e) => e.preventDefault()}
      playsInline
      data-autoplay={autoplay ? 'true' : undefined}
      style={{
        width: '100%',
        height: '100%',
        objectFit: p.fit,
        display: 'block',
        background: '#000',
      }}
    />
  )
}

registerElementRenderer('image', ImageRenderer)
registerElementRenderer('text', TextRenderer)
registerElementRenderer('button', ButtonRenderer)
registerElementRenderer('video', VideoRenderer)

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
  // Mitwachsende Texte: Höhe ergibt sich aus dem Inhalt (auch bei längeren Übersetzungen)
  const autoHeight =
    element.type === 'text' && (element.props as { autoHeight?: boolean }).autoHeight === true
  return (
    <div
      data-element-id={element.id}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        height: autoHeight ? 'auto' : height,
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

/**
 * Größe der gezeigten Fläche (in Pixeln der Arbeitsfläche). Ohne `screen` genau die Arbeitsfläche;
 * mit `screen` füllt die Seite den Bildschirm, und verankerte Elemente wandern an die Ränder.
 * Lange Seiten (`page.height`) werden im selben Maßstab wie normale Seiten gezeigt – der Rest wird gescrollt.
 */
export function pageLayout(
  orientation: Orientation,
  screen?: { width: number; height: number },
  page?: Pick<Page, 'height'> | null,
) {
  const board = pageSize(page, orientation)
  const screenBoard = ARTBOARD[orientation]
  let extra = { x: 0, y: 0, scale: 1 }
  if (screen) {
    const scale = Math.min(screen.width / screenBoard.width, screen.height / screenBoard.height)
    extra = {
      x: screen.width / scale - board.width,
      y: Math.max(0, screen.height / scale - board.height),
      scale,
    }
  }
  return {
    board,
    extra,
    width: board.width + extra.x,
    height: board.height + extra.y,
    scale: extra.scale,
    /** true = Seite ist länger als der Bildschirm, im Spiel wird gescrollt */
    scrolls: board.height > screenBoard.height,
  }
}

/** Eine komplette Seite in Originalgröße. Skalieren übernimmt der Aufrufer (siehe `pageLayout`). */
export function PageView({
  page,
  context,
  screen,
}: {
  page: Page
  context: RenderContext
  /** Bildschirmgröße zum Füllen (Verankerung); weglassen = nur die Arbeitsfläche */
  screen?: { width: number; height: number }
}) {
  const { board, extra, width, height } = pageLayout(context.orientation, screen, page)
  return (
    <div
      style={{ position: 'relative', width, height, overflow: 'hidden', userSelect: 'none' }}
      // Im Spiel kein Rechtsklick-Menü – sonst ließen sich Bilder und Videos „speichern unter …“
      onContextMenu={context.mode === 'play' ? (e) => e.preventDefault() : undefined}
    >
      <PageBackgroundView page={page} context={context} />
      <div
        style={{
          position: 'absolute',
          left: extra.x / 2,
          top: extra.y / 2,
          width: board.width,
          height: board.height,
        }}
      >
        {page.elements
          // Im Spiel: „Sichtbar nur wenn …“ und ausgeblendete gesperrte Buttons
          .filter(
            (el) => context.mode !== 'play' || !context.env || isElementVisible(el, context.env),
          )
          .map((el) => (
            <ElementView
              key={el.id}
              element={
                extra.x || extra.y
                  ? { ...el, frame: anchoredFrame(el.frame, el.anchor, extra) }
                  : el
              }
              context={context}
            />
          ))}
      </div>
    </div>
  )
}
