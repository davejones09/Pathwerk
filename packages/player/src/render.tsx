import {
  elementClickSteps,
  hideAfterMs,
  hideClickStep,
  dialogBoxGone,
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
  type EffectProps,
  type RandomMediaProps,
  effectValue,
  evaluateValue,
  pickRandom,
  pickWeighted,
  chanceHits,
  parseTextLinks,
  stripTextLinks,
  textLinkButtons,
  clickStep,
  mediaWeights,
  subtitleAt,
  type SubtitleCue,
  type SliderProps,
  type InputProps,
  type ToggleProps,
  type RepeatedElement,
  type RepeaterProps,
  type ChartPoint,
  type ChartProps,
  type LevelImageProps,
  levelFor,
  type ProjectData,
  type GameValues,
} from '@pathwerk/core'
import { holdMusic } from './sounds'
import { animationStyle } from './motion'
import { useEffect, useRef, useState, type CSSProperties, type ComponentType } from 'react'

/**
 * Zeichnet Seiten und Elemente. Wird im Editor, in der Vorschau und im exportierten Spiel benutzt –
 * damit sieht alles überall gleich aus (Grundregel 1).
 */

export interface RenderContext {
  /** Im Spiel: wie viele Klick-Schritte auf dieser Seite schon gezeigt sind (Dialogbox-Zeilen) */
  revealed?: number
  /** Prüfstein: Seite schon besucht → Klick-Schritte bis hierhin gleich zeigen */
  revisitStart?: number
  /** Prüfstein: dieses Element verschwindet gerade (Ausblenden in ms) */
  vanishing?: number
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
  placeholders?: {
    text: string
    image: string
    video: string
    button: string
    randomMedia?: string
    objectImage?: string
    repeater?: string
    achievements?: string
    hintOk?: string
    input?: string
  }
  /** Ist dieses Medium ein Video? (für das Zufalls-Medium) */
  isVideo?: (id: string) => boolean
  /** Etappe 5f: Schieberegler/Schalter ändern einen Wert (nur im Spiel) */
  onSetValue?: (name: string, value: number | boolean | string) => void
  /** Etappe 5f: Untertitel eines Videos in der Spielsprache (nur wenn eingeschaltet) */
  subtitles?: (assetId: string) => SubtitleCue[] | undefined
  /** Etappe 5f: Lautstärke für Videos auf der Seite (0 … 1) */
  videoVolume?: number
  /** Editor: Button-Zustand, der gerade angesehen wird (Element-ID → Zustand) */
  previewStates?: Record<string, ButtonState>
  /** Spiel: ein Button wurde angeklickt */
  onButtonClick?: (element: PageElement) => void
  /** Spiel: aktuelle Werte – `{geld}` in Texten wird damit gefüllt (im Editor bleibt `{geld}` sichtbar) */
  env?: FormulaEnvironment
  /** „Gilt für“: Werte aus Sicht eines Objekts (`{preis}` = Preis dieses Objekts) */
  envFor?: (objectId: string | null | undefined) => FormulaEnvironment
  /** Aktuelles Objekt (Seite bzw. zuletzt angeklickt) – für Bilder aus Objekten */
  objectId?: string | null
  /** Spiel: Seite mit aufgelösten Wiederholern (je Objekt eine Kopie der Zelle) */
  expandPage?: (page: Page) => RepeatedElement[]
  /** Etappe 6f: aktuelle Werte (Erfolgsliste, Tutorial-Hinweise) */
  gameValues?: GameValues
  /** Etappe 6f: Tutorial-Hinweis weggeklickt */
  onDismissHint?: (elementId: string) => void
  /** Etappe 6e: Figuren für Dialogboxen */
  dialogData?: () => Pick<ProjectData, 'variables'> & Partial<ProjectData>
  /** Etappe 6e: Textgeschwindigkeit 0 … 100 (Einstellung des Spielers) */
  dialogSpeed?: number
  /** Etappe 6b: Werte für Balken/Diagramme im Editor und in der Vorschau (Startwerte) */
  previewEnv?: FormulaEnvironment
  /** Etappe 6b: Daten eines Diagramms (Spiel: aktuelle Werte, Editor: Startwerte) */
  chartData?: (props: ChartProps) => ChartPoint[]
  /** Bilder eines Objekts: Hauptbild (`folder: null`) oder ein Bilder-Ordner */
  objectImages?: (objectId: string | null | undefined, folder: string | null) => string[]
}

/** Text für die Anzeige: im Spiel mit eingesetzten Werten, sonst wie geschrieben. */
export function displayText(text: string, context: RenderContext): string {
  // Im Spiel die echten Werte, in der Vorschau die Startwerte (Prüfstein: `{geld}` stand dort roh)
  const env = context.env ?? context.previewEnv
  return env && context.mode === 'play' ? renderTemplate(text, env, context.language) : text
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
  const { fit, borderRadius, fromObject } = element.props
  // Bild aus einem Objekt: Hauptbild oder bei jedem Betreten zufällig aus einem Ordner
  const fromObj = fromObject
    ? (context.objectImages?.(element.context ?? context.objectId, fromObject.folder) ?? [])
    : null
  const [pick] = useState(() => (fromObj ? pickRandom(fromObj) : undefined))
  const assetId = fromObj
    ? context.mode === 'play' && pick && fromObj.includes(pick)
      ? pick
      : fromObj[0]
    : element.props.assetId
  const url = assetId ? context.resolveAsset(assetId) : null
  if (!url) {
    return context.mode === 'editor' ? (
      <div style={placeholderStyle()}>
        {fromObject
          ? (context.placeholders?.objectImage ?? '🖼')
          : (context.placeholders?.image ?? '🖼')}
      </div>
    ) : null
  }
  return (
    <Effects props={element.props} context={context}>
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
    </Effects>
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
  const raw = resolveText(p.text, context.language, context.fallbackLanguage)
  const parts = p.links && p.links.length > 0 ? parseTextLinks(raw) : null
  const value = displayText(parts ? stripTextLinks(raw) : raw, context)
  const empty = value.trim() === ''
  return (
    <div style={textBoxStyle(p)}>
      <div style={{ ...textStyle(p), opacity: empty && context.mode === 'editor' ? 0.35 : 1 }}>
        {empty && context.mode === 'editor'
          ? (context.placeholders?.text ?? 'Text')
          : parts
            ? parts.map((part, i) =>
                part.kind === 'text' ? (
                  <span key={i}>{displayText(part.text, context)}</span>
                ) : (
                  <TextLinkView
                    key={i}
                    element={element}
                    linkId={part.id}
                    label={displayText(part.label, context)}
                    context={context}
                  />
                ),
              )
            : value}
      </div>
    </div>
  )
}

/** Text-Button: im Spiel klickbar wie ein Button, sonst nur in Link-Farbe */
function TextLinkView({
  element,
  linkId,
  label,
  context,
}: {
  element: PageElement<TextProps>
  linkId: string
  label: string
  context: RenderContext
}) {
  const [hover, setHover] = useState(false)
  const link = element.props.links.find((l) => l.id === linkId)
  if (!link) return <span>{label}</span>
  const playing = context.mode === 'play'
  const button = playing
    ? textLinkButtons(element as unknown as PageElement).find((b) => b.id.endsWith(`~${linkId}`))
    : undefined
  const enabled =
    !playing ||
    !button ||
    !context.env ||
    isButtonEnabled(button as unknown as PageElement, context.env)
  return (
    <span
      role={playing ? 'button' : undefined}
      aria-disabled={playing && !enabled ? true : undefined}
      tabIndex={playing ? 0 : undefined}
      data-testid="game-text-link"
      style={{
        color: hover && enabled ? link.hoverColor : link.color,
        textDecoration: link.underline ? 'underline' : undefined,
        cursor: playing ? (enabled ? 'pointer' : 'not-allowed') : undefined,
        opacity: enabled ? 1 : 0.5,
      }}
      onPointerEnter={playing ? () => setHover(true) : undefined}
      onPointerLeave={playing ? () => setHover(false) : undefined}
      onClick={
        playing && button
          ? (e) => {
              e.stopPropagation()
              context.onButtonClick?.(button as unknown as PageElement)
            }
          : undefined
      }
      onKeyDown={
        playing && button
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ')
                context.onButtonClick?.(button as unknown as PageElement)
            }
          : undefined
      }
    >
      {label}
    </span>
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
  useVideoMusicHold(ref, playing, p.musicDuring ?? 'keep', url)

  // Etappe 5f: Lautstärke aus dem Einstellungsmenü
  const volume = context.videoVolume ?? 1
  useEffect(() => {
    if (ref.current && playing) ref.current.volume = Math.max(0, Math.min(1, volume))
  }, [volume, playing, url])

  // Etappe 5f: Untertitel
  const cues = playing && p.assetId ? context.subtitles?.(p.assetId) : undefined
  const [subtitle, setSubtitle] = useState<string | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !cues || cues.length === 0) return
    const update = (): void => setSubtitle(subtitleAt(cues, el.currentTime * 1000))
    el.addEventListener('timeupdate', update)
    el.addEventListener('seeked', update)
    return () => {
      el.removeEventListener('timeupdate', update)
      el.removeEventListener('seeked', update)
    }
  }, [cues, url])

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
    <Effects props={p} context={context}>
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
          borderRadius: p.borderRadius ?? 0,
        }}
      />
      {cues && subtitle && <SubtitleLine text={subtitle} />}
    </Effects>
  )
}

// ---------------------------------------------------------------------------
// Etappe 5d: Effekte (Verwacklung, Qualität) und Zufalls-Medium
// ---------------------------------------------------------------------------

const SHAKE_STYLE_ID = 'pathwerk-shake-keyframes'

/** Die Verwacklungs-Bewegung einmal ins Dokument legen */
function ensureShakeKeyframes(): void {
  if (typeof document === 'undefined' || document.getElementById(SHAKE_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = SHAKE_STYLE_ID
  style.textContent = `@keyframes pathwerk-shake {
  0% { transform: translate(0, 0) rotate(0deg); }
  20% { transform: translate(calc(var(--pw-shake) * -1px), calc(var(--pw-shake) * 0.6px)) rotate(calc(var(--pw-shake) * -0.05deg)); }
  40% { transform: translate(calc(var(--pw-shake) * 0.8px), calc(var(--pw-shake) * -0.9px)) rotate(calc(var(--pw-shake) * 0.04deg)); }
  60% { transform: translate(calc(var(--pw-shake) * -0.5px), calc(var(--pw-shake) * -0.4px)) rotate(calc(var(--pw-shake) * 0.03deg)); }
  80% { transform: translate(calc(var(--pw-shake) * 0.9px), calc(var(--pw-shake) * 0.7px)) rotate(calc(var(--pw-shake) * -0.04deg)); }
  100% { transform: translate(0, 0) rotate(0deg); }
}`
  document.head.appendChild(style)
}

const NOISE_STYLE_ID = 'pathwerk-noise-keyframes'

/** Körnung: graues Rauschen als kachelbares SVG (feTurbulence), springt mehrmals pro Sekunde */
const NOISE_IMAGE = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">' +
    '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>' +
    '<feColorMatrix type="saturate" values="0"/></filter>' +
    '<rect width="100%" height="100%" filter="url(#n)"/></svg>',
)}")`

function ensureNoiseKeyframes(): void {
  if (typeof document === 'undefined' || document.getElementById(NOISE_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = NOISE_STYLE_ID
  style.textContent = `@keyframes pathwerk-noise {
  0% { background-position: 0 0; }
  25% { background-position: -73px 41px; }
  50% { background-position: 37px -89px; }
  75% { background-position: -101px -23px; }
  100% { background-position: 59px 67px; }
}`
  document.head.appendChild(style)
}

/**
 * Stärke der Effekte: Formeln werden nur im Spiel mit echten Werten ausgerechnet.
 * Im Editor zeigt eine Zahl (z. B. „40“) die Wirkung schon an, Formeln mit Variablen nicht.
 */
export function effectStrengths(
  p: EffectProps,
  context: RenderContext,
): { shake: number; quality: number; noise: number } {
  if (context.mode === 'thumbnail') return { shake: 0, quality: 100, noise: 0 }
  const env: FormulaEnvironment = context.env ?? { get: () => undefined, names: () => [] }
  const value = (src: string): unknown => evaluateValue(src, env)
  return {
    shake: effectValue(value(p.shake ?? ''), 'shake', !!p.shakeInvert),
    quality: effectValue(value(p.quality ?? ''), 'quality', !!p.qualityInvert),
    noise: effectValue(value(p.noise ?? ''), 'noise', !!p.noiseInvert),
  }
}

/** Hülle um Bild/Video: Verwacklung als Bewegung, Qualität als Weichzeichner */
function Effects({
  props,
  context,
  children,
}: {
  props: EffectProps
  context: RenderContext
  children: React.ReactNode
}) {
  const { shake, quality, noise } = effectStrengths(props, context)
  if (shake <= 0 && quality >= 100 && noise <= 0) return <>{children}</>
  if (shake > 0) ensureShakeKeyframes()
  if (noise > 0) ensureNoiseKeyframes()
  // Leichte Verwacklung = langsam und klein, starke = schnell und weit
  const amplitude = (shake / 100) * 14
  const duration = 0.9 - (shake / 100) * 0.6
  return (
    <div
      style={
        {
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          position: 'relative',
          '--pw-shake': amplitude,
        } as CSSProperties
      }
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          animation: shake > 0 ? `pathwerk-shake ${duration}s infinite linear` : undefined,
          filter: quality < 100 ? `blur(${((100 - quality) / 100) * 10}px)` : undefined,
          transform: shake > 0 ? 'scale(1.04)' : undefined,
        }}
      >
        {children}
      </div>
      {noise > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            backgroundImage: NOISE_IMAGE,
            backgroundSize: '240px 240px',
            mixBlendMode: 'overlay',
            // 100 % Rauschen = sehr deutlich, aber das Bild bleibt erkennbar
            opacity: Math.min(1, (noise / 100) * 0.95),
            animation:
              context.mode === 'play' ? 'pathwerk-noise 0.4s steps(1) infinite' : undefined,
          }}
        />
      )}
    </div>
  )
}

/** Musik leiser/anhalten, solange ein Video mit Ton im Spiel läuft (Etappe 5d) */
function useVideoMusicHold(
  ref: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
  mode: 'keep' | 'duck' | 'pause',
  url: string | null,
): void {
  useEffect(() => {
    const el = ref.current
    if (!el || !active || mode === 'keep') return
    let release: (() => void) | null = null
    const start = (): void => {
      if (!release && !el.muted) release = holdMusic(mode)
    }
    const stop = (): void => {
      release?.()
      release = null
    }
    el.addEventListener('playing', start)
    el.addEventListener('pause', stop)
    el.addEventListener('ended', stop)
    return () => {
      el.removeEventListener('playing', start)
      el.removeEventListener('pause', stop)
      el.removeEventListener('ended', stop)
      stop()
    }
  }, [ref, active, mode, url])
}

/** Etappe 6d: Bild mit Stufen – Stufe per Formel, Variante zufällig je Seitenbesuch */
function LevelImageRenderer({ element, context }: ElementRendererProps<LevelImageProps>) {
  const p = element.props
  const level = levelFor(p, context.env ?? context.previewEnv ?? null)
  const variants = level?.assetIds ?? []
  // Eine Zufallszahl je Seitenbesuch – passt zu jeder Stufe, auch wenn sie sich ändert
  const [roll] = useState(() => Math.random())
  const assetId =
    variants.length === 0
      ? null
      : context.mode === 'play'
        ? variants[Math.min(variants.length - 1, Math.floor(roll * variants.length))]!
        : variants[0]!
  return (
    <ImageRenderer
      element={{
        ...element,
        props: {
          assetId,
          fit: p.fit,
          borderRadius: p.borderRadius,
          lockRatio: p.lockRatio,
          fromObject: null,
          shake: p.shake,
          quality: p.quality,
          noise: p.noise,
          shakeInvert: p.shakeInvert,
          qualityInvert: p.qualityInvert,
          noiseInvert: p.noiseInvert,
        },
      }}
      context={context}
    />
  )
}

function RandomMediaRenderer({ element, context }: ElementRendererProps<RandomMediaProps>) {
  const p = element.props
  // Bei jedem Betreten der Seite neu würfeln (die Seite wird dann neu aufgebaut) – nach Gewichten
  const [pick] = useState(() => {
    const env = context.env
    const weights = mediaWeights(p.weights ?? [], (src) =>
      env ? evaluateValue(src, env) : Number(src.replace(',', '.')),
    )
    const index = pickWeighted(weights)
    return index >= 0 ? p.assetIds[index] : pickRandom(p.assetIds)
  })
  const shown = context.mode === 'play' ? pick : p.assetIds[0]
  const url = shown ? context.resolveAsset(shown) : null
  if (!url || !shown) {
    return context.mode === 'editor' ? (
      <div style={placeholderStyle()}>{context.placeholders?.randomMedia ?? '🎲'}</div>
    ) : null
  }
  const isVideo = context.isVideo?.(shown) ?? false
  const badge =
    context.mode === 'editor' && p.assetIds.length > 1 ? (
      <div
        style={{
          position: 'absolute',
          right: 12,
          top: 12,
          padding: '4px 12px',
          borderRadius: 999,
          background: 'rgba(0,0,0,0.6)',
          color: '#fff',
          font: '28px Inter, sans-serif',
        }}
      >
        🎲 {p.assetIds.length}
      </div>
    ) : null
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        borderRadius: p.borderRadius,
        overflow: 'hidden',
      }}
    >
      {isVideo ? (
        <VideoRenderer
          element={{
            ...element,
            props: {
              assetId: shown,
              fit: p.fit,
              autoplay: p.autoplay,
              loop: p.loop,
              muted: p.muted,
              controls: false,
              lockRatio: p.lockRatio,
              musicDuring: p.musicDuring,
              borderRadius: 0,
              shake: p.shake,
              quality: p.quality,
              noise: p.noise,
              shakeInvert: p.shakeInvert,
              qualityInvert: p.qualityInvert,
              noiseInvert: p.noiseInvert,
            },
          }}
          context={context}
        />
      ) : (
        <ImageRenderer
          element={{
            ...element,
            props: {
              assetId: shown,
              fit: p.fit,
              borderRadius: 0,
              lockRatio: p.lockRatio,
              fromObject: null,
              shake: p.shake,
              quality: p.quality,
              noise: p.noise,
              shakeInvert: p.shakeInvert,
              qualityInvert: p.qualityInvert,
              noiseInvert: p.noiseInvert,
            },
          }}
          context={context}
        />
      )}
      {badge}
    </div>
  )
}

/** Untertitel-Zeile unten im Video */
export function SubtitleLine({ text, size = 40 }: { text: string; size?: number }) {
  return (
    <div
      data-testid="subtitle"
      style={{
        position: 'absolute',
        left: '5%',
        right: '5%',
        bottom: '6%',
        textAlign: 'center',
        pointerEvents: 'none',
      }}
    >
      <span
        style={{
          display: 'inline-block',
          padding: '4px 14px',
          borderRadius: 6,
          background: 'rgba(0,0,0,0.7)',
          color: '#fff',
          font: `${size}px/1.3 Inter, system-ui, sans-serif`,
          whiteSpace: 'pre-wrap',
        }}
      >
        {text}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Etappe 5f: Schieberegler und Schalter
// ---------------------------------------------------------------------------

function currentValue(context: RenderContext, target: string): unknown {
  return target && context.env ? context.env.get(target) : undefined
}

/** Eingabefeld: tippt der Spieler etwas, wird es mit Enter oder beim Verlassen gespeichert */
function InputRenderer({ element, context }: ElementRendererProps<InputProps>) {
  const p = element.props
  const live = context.mode === 'play' && !!p.target
  const stored = currentValue(context, p.target)
  const storedText = stored === undefined || stored === null ? '' : String(stored)
  const [draft, setDraft] = useState(storedText)
  const [focused, setFocused] = useState(false)
  // Ändert sich der Wert von außen (Aktion, Regel), zeigt das Feld ihn an – außer beim Tippen
  useEffect(() => {
    if (!focused) setDraft(storedText)
  }, [storedText, focused])
  const placeholder =
    resolveText(p.placeholder, context.language, context.fallbackLanguage) ||
    (context.mode === 'editor' ? (context.placeholders?.input ?? '') : '')
  const commit = (): void => {
    if (live && draft !== storedText) context.onSetValue?.(p.target, draft)
  }
  const style: CSSProperties = {
    width: '100%',
    height: '100%',
    boxSizing: 'border-box',
    padding: `0 ${p.padding}px`,
    fontFamily: fontStack(p.fontFamily),
    fontSize: p.fontSize,
    color: p.textColor,
    background: p.backgroundColor,
    border: `${p.borderWidth}px solid ${p.borderColor}`,
    borderRadius: p.borderRadius,
    outline: 'none',
  }
  return (
    <input
      type="text"
      data-testid="game-input"
      style={style}
      value={live ? draft : storedText}
      placeholder={placeholder}
      maxLength={p.maxLength}
      readOnly={!live}
      tabIndex={live ? 0 : -1}
      inputMode={typeof stored === 'number' ? 'decimal' : 'text'}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        commit()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      onPointerDown={(e) => live && e.stopPropagation()}
    />
  )
}

function SliderRenderer({ element, context }: ElementRendererProps<SliderProps>) {
  const p = element.props
  const raw = Number(currentValue(context, p.target))
  const value = Number.isFinite(raw) ? Math.max(p.min, Math.min(p.max, raw)) : p.min
  const pct = ((value - p.min) / (p.max - p.min)) * 100
  const live = context.mode === 'play' && !!p.target
  const set = (clientX: number, rect: DOMRect): void => {
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    const stepped = Math.round((p.min + ratio * (p.max - p.min)) / p.step) * p.step
    context.onSetValue?.(p.target, Math.max(p.min, Math.min(p.max, stepped)))
  }
  const h = element.frame.height
  const bar = (width: string, color: string) => (
    <div
      style={{
        position: 'absolute',
        left: 0,
        width,
        top: '50%',
        height: h * 0.25,
        transform: 'translateY(-50%)',
        borderRadius: h,
        background: color,
      }}
    />
  )
  return (
    <div
      style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', gap: h * 0.4 }}
      data-testid="game-slider"
    >
      <div
        role="slider"
        aria-valuemin={p.min}
        aria-valuemax={p.max}
        aria-valuenow={value}
        tabIndex={live ? 0 : -1}
        style={{
          position: 'relative',
          flex: 1,
          height: '100%',
          cursor: live ? 'pointer' : 'default',
        }}
        onPointerDown={(e) => {
          if (!live) return
          e.currentTarget.setPointerCapture(e.pointerId)
          set(e.clientX, e.currentTarget.getBoundingClientRect())
        }}
        onPointerMove={(e) => {
          if (!live || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          set(e.clientX, e.currentTarget.getBoundingClientRect())
        }}
        onKeyDown={(e) => {
          if (!live) return
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp')
            context.onSetValue?.(p.target, Math.min(p.max, value + p.step))
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown')
            context.onSetValue?.(p.target, Math.max(p.min, value - p.step))
        }}
      >
        {bar('100%', p.trackColor)}
        {bar(`${pct}%`, p.fillColor)}
        <div
          style={{
            position: 'absolute',
            left: `${pct}%`,
            top: '50%',
            width: h * 0.7,
            height: h * 0.7,
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            background: p.knobColor,
            boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
          }}
        />
      </div>
      {p.showValue && (
        <span
          style={{
            minWidth: p.fontSize * 2.2,
            textAlign: 'right',
            color: p.textColor,
            font: `600 ${p.fontSize}px Inter, system-ui, sans-serif`,
          }}
        >
          {Number.isInteger(p.step) ? Math.round(value) : value.toFixed(1)}
        </span>
      )}
    </div>
  )
}

function ToggleRenderer({ element, context }: ElementRendererProps<ToggleProps>) {
  const p = element.props
  const on = currentValue(context, p.target) === true
  const live = context.mode === 'play' && !!p.target
  const { width: w, height: h } = element.frame
  const knob = h * 0.8
  const flip = (): void => {
    if (live) context.onSetValue?.(p.target, !on)
  }
  return (
    <div
      role="switch"
      aria-checked={on}
      tabIndex={live ? 0 : -1}
      data-testid="game-toggle"
      onClick={flip}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && flip()}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        borderRadius: h,
        background: on ? p.onColor : p.offColor,
        cursor: live ? 'pointer' : 'default',
        transition: 'background 150ms',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: (h - knob) / 2,
          left: on ? w - knob - (h - knob) / 2 : (h - knob) / 2,
          width: knob,
          height: knob,
          borderRadius: '50%',
          background: p.knobColor,
          boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
          transition: 'left 150ms',
        }}
      />
    </div>
  )
}

registerElementRenderer('slider', SliderRenderer)
registerElementRenderer('input', InputRenderer)
registerElementRenderer('toggle', ToggleRenderer)
registerElementRenderer('randomMedia', RandomMediaRenderer)
registerElementRenderer('repeater', RepeaterRenderer)
registerElementRenderer('levelImage', LevelImageRenderer)

/** Wiederholer: im Editor ein gestrichelter Rahmen (= eine Zelle), im Spiel unsichtbar */
function RepeaterRenderer({ context }: ElementRendererProps<RepeaterProps>) {
  if (context.mode === 'play') return null
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        border: '4px dashed rgba(194, 90, 18, 0.8)',
        borderRadius: 12,
        boxSizing: 'border-box',
        pointerEvents: 'none',
        position: 'relative',
      }}
    >
      <span
        style={{
          position: 'absolute',
          left: 12,
          top: 12,
          padding: '2px 12px',
          borderRadius: 999,
          background: 'rgba(194, 90, 18, 0.9)',
          color: '#fff',
          font: '600 24px Inter, sans-serif',
          whiteSpace: 'nowrap',
        }}
      >
        🔁 {context.placeholders?.repeater ?? ''}
      </span>
    </div>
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
        opacity: context.vanishing !== undefined ? 0 : element.opacity,
        transition:
          context.vanishing !== undefined ? `opacity ${context.vanishing}ms ease` : undefined,
        pointerEvents: context.vanishing !== undefined ? 'none' : undefined,
        // Davids Prüfstein-Meldung: das Auge in der Ebenenliste wirkt nur im Editor, nie im Spiel
        display: element.hidden && context.mode !== 'play' ? 'none' : undefined,
      }}
    >
      {children ??
        (Renderer ? (
          context.mode === 'play' && element.animation?.kind !== 'none' ? (
            // Etappe 5e: Element erscheint mit Animation (nur im Spiel)
            <div
              style={{
                width: '100%',
                height: autoHeight ? 'auto' : '100%',
                ...animationStyle(element.animation),
              }}
            >
              <Renderer element={element} context={context} />
            </div>
          ) : (
            <Renderer element={element} context={context} />
          )
        ) : null)}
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
/** Element mit „Gilt für“: eigene Formel-Umgebung und das Objekt am Element (für den Klick) */
function withObject(
  el: PageElement,
  objectId: string | null,
  context: RenderContext,
): { el: PageElement; ctx: RenderContext } {
  if (!objectId) return { el, ctx: context }
  return {
    el: el.context === objectId ? el : { ...el, context: objectId as PageElement['context'] },
    ctx: context.envFor ? { ...context, env: context.envFor(objectId) } : context,
  }
}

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
  // „Erscheint mit … %“: einmal je Seitenbesuch würfeln (die Seite wird beim Betreten neu aufgebaut)
  const rolls = useRef(new Map<string, boolean>())
  // Erscheinen per Klick: bis zu welchem Klick-Schritt ist schon alles sichtbar?
  const [revealed, setRevealed] = useState(context.revisitStart ?? 0)
  // Prüfstein: „Verschwinden nach Zeit“ – wann die Seite betreten bzw. welcher Klick-Schritt wann kam
  const enteredAt = useRef(Date.now())
  const stepAt = useRef(new Map<number, number>())
  const [, setTick] = useState(0)
  const advance = (step: number): void => {
    stepAt.current.set(step, Date.now())
    setRevealed(step)
  }
  const appears = (el: PageElement, key: string, env: FormulaEnvironment): boolean => {
    const src = (el.chance ?? '').trim()
    if (src === '') return true
    let hit = rolls.current.get(key)
    if (hit === undefined) {
      const v = evaluateValue(src, env)
      hit = chanceHits(typeof v === 'number' ? v : Number.NaN)
      rolls.current.set(key, hit)
    }
    return hit
  }
  const playing = context.mode === 'play'
  const shown = (
    context.expandPage
      ? context.expandPage(page)
      : page.elements.map((element) => ({ element, key: element.id }))
  )
    // „Gilt für“: Element → Seite → (sonst) aktuelles Objekt aus dem Spielstand
    .map(({ element: el, key }) => ({
      key,
      ...withObject(el, el.context ?? page.context ?? null, context),
    }))
    // Im Spiel: „Sichtbar nur wenn …“ und ausgeblendete gesperrte Buttons
    .filter(
      ({ el, ctx, key }) =>
        ctx.mode !== 'play' ||
        !ctx.env ||
        (isElementVisible(el, ctx.env) && appears(el, key, ctx.env)),
    )
  // Klick-Schritte: „Erscheinen beim Klick“ und weitere Zeilen von Dialogboxen
  const next = playing
    ? shown
        .flatMap(({ el }) => elementClickSteps(el))
        .reduce<number | null>((m, s) => (s > revealed && (m === null || s < m) ? s : m), null)
    : null
  // Prüfstein: Verschwinden – beim Klick Nr. … oder nach Zeit (ab Erscheinen)
  const now = Date.now()
  const appearedAt = (el: PageElement): number | null => {
    const step = clickStep(el.animation)
    if (step === null) return enteredAt.current + (el.animation?.delay ?? 0)
    if (step > revealed) return null
    return stepAt.current.get(step) ?? enteredAt.current
  }
  const vanishAt = (el: PageElement): number | null => {
    const after = hideAfterMs(el.animation)
    if (after === null) return null
    const start = appearedAt(el)
    return start === null ? null : start + after
  }
  const vanished = (el: PageElement): boolean => {
    const step = hideClickStep(el.animation)
    if (step !== null && revealed >= step) return true
    const at = vanishAt(el)
    return at !== null && now >= at
  }
  const nextVanish = playing
    ? shown
        .map(({ el }) => vanishAt(el))
        .filter((t): t is number => t !== null && t > now)
        .reduce<number | null>((m, t) => (m === null || t < m ? t : m), null)
    : null
  useEffect(() => {
    if (nextVanish === null) return
    const timer = setTimeout(() => setTick((n) => n + 1), Math.max(0, nextVanish - Date.now()) + 10)
    return () => clearTimeout(timer)
  }, [nextVanish])
  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        overflow: 'hidden',
        userSelect: 'none',
        cursor: next !== null ? 'pointer' : undefined,
      }}
      // Im Spiel kein Rechtsklick-Menü – sonst ließen sich Bilder und Videos „speichern unter …“
      onContextMenu={playing ? (e) => e.preventDefault() : undefined}
      // Erscheinen per Klick: Klick irgendwo (nicht auf Buttons/Felder) zeigt den nächsten Schritt
      onClick={
        next !== null
          ? (e) => {
              const target = e.target as HTMLElement
              if (target.closest('button,[role="button"],[role="slider"],input')) return
              advance(next)
            }
          : undefined
      }
      data-testid={next !== null ? 'page-click-more' : undefined}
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
        {shown
          // Noch nicht dran: Elemente, die erst bei einem späteren Klick erscheinen
          .filter(
            ({ el }) =>
              !playing ||
              ((clickStep(el.animation) ?? 0) <= revealed && !dialogBoxGone(el, revealed)),
          )
          .map(({ el, ctx, key }) => (
            <ElementView
              key={key}
              element={
                extra.x || extra.y
                  ? { ...el, frame: anchoredFrame(el.frame, el.anchor, extra) }
                  : el
              }
              context={
                playing
                  ? {
                      ...ctx,
                      revealed,
                      vanishing: vanished(el) ? (el.animation?.hideDuration ?? 500) : undefined,
                    }
                  : ctx
              }
            />
          ))}
      </div>
    </div>
  )
}
