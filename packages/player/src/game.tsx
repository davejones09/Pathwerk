import {
  createVariableFile,
  dismissMessage,
  followButton,
  gameEnvironment,
  isButtonEnabled,
  readMusic,
  readSounds,
  readVideos,
  clickSoundOf,
  type GameState,
  type Language,
  type PageElement,
  type ProjectData,
  type Page,
  type Transition,
  type TransitionKind,
  type ButtonTransition,
  transitionFor,
  readSetting,
  setValueByName,
  volumeOf,
  isLanguage,
  CONTEXT_KEY,
  objectImages,
  chartData,
  shownDialog,
  dismissHint,
  answerDialog,
  continueWait,
  visitCount,
  type PlayLanguage,
  expandRepeaters,
} from '@pathwerk/core'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PathwerkIntro } from './intro'
import { transitionStyles } from './motion'
import { MusicPlayer } from './music'
import { SoundPlayer, playSound } from './sounds'
import { VideoOverlay } from './video-overlay'
import { DialogOverlay } from './dialog'
import { AchievementToast } from './achievements'

const ACHIEVEMENT_LABEL: Record<string, string> = {
  de: 'Erfolg freigeschaltet',
  en: 'Achievement unlocked',
  es: 'Logro desbloqueado',
}
import { PageView, pageLayout, type RenderContext } from './render'

const EMPTY_VARIABLES = createVariableFile()

/**
 * Das laufende Spiel: zeigt die aktuelle Seite bildschirmfüllend und wechselt bei Button-Klicks.
 * Der Zustand (aktuelle Seite, Verlauf) liegt beim Aufrufer – so kann das Test-Fenster
 * „Zurück“ und „Neustart“ anbieten und der Export später Spielstände speichern.
 */
export function GameView({
  data,
  state,
  onStateChange,
  resolveAsset,
  language,
  screen,
  onDeadEnd,
  intro = false,
}: {
  data: Pick<ProjectData, 'project' | 'pages'> & Partial<ProjectData>
  state: GameState
  onStateChange: (state: GameState) => void
  resolveAsset: (id: string) => string | null
  language?: Language
  /** Größe der Spielfläche in Pixeln */
  screen: { width: number; height: number }
  /** Button ohne (gültiges) Ziel wurde angeklickt */
  onDeadEnd?: (element: PageElement) => void
  /** Davids Wunsch: vor dem Spiel das Pathwerk-Intro zeigen */
  intro?: boolean
}) {
  const [introDone, setIntroDone] = useState(!intro)
  const page = data.pages.find((p) => p.id === state.pageId)

  // Etappe 5e: Seitenübergang – die alte Seite bleibt kurz darunter stehen
  const nextTransition = useRef<Transition | null>(null)
  const lastPage = useRef<Page | null>(null)
  const [leaving, setLeaving] = useState<{
    page: Page
    kind: TransitionKind
    duration: number
  } | null>(null)
  // Prüfstein: den Übergang schon im selben Durchgang festlegen, in dem die Seite wechselt –
  // sonst würde die alte Seite erst abgebaut und dann frisch (mit allem sichtbar) neu aufgebaut
  const [shownId, setShownId] = useState(page?.id)
  if (page && page.id !== shownId) {
    setShownId(page.id)
    const prev = lastPage.current
    const transition = nextTransition.current ?? data.project.transition
    nextTransition.current = null
    setLeaving(
      prev &&
        prev.id !== page.id &&
        transition &&
        transition.kind !== 'none' &&
        transition.duration > 0
        ? { page: prev, kind: transition.kind, duration: transition.duration }
        : null,
    )
  }
  useLayoutEffect(() => {
    lastPage.current = page ?? null
  })
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), leaving.duration)
    return () => clearTimeout(timer)
  }, [leaving])

  // Prüfstein: Kasten „Warten“ – nach der Zeit über seinen Ausgang weiter
  const latest = useRef({ data, state, onStateChange, lang: undefined as PlayLanguage | undefined })
  latest.current = { ...latest.current, data, state, onStateChange }
  const waitSeq = state.wait?.seq
  const waitMs = state.wait?.ms
  useEffect(() => {
    if (waitSeq === undefined || waitMs === undefined) return
    const timer = setTimeout(() => {
      const l = latest.current
      l.onStateChange(continueWait(l.data, l.state, l.lang))
    }, waitMs)
    return () => clearTimeout(timer)
  }, [waitSeq, waitMs])

  // Etappe 5f: Vollbild aus dem Einstellungsmenü
  const fullscreen = readSetting(state.values, 'vollbild') === true
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (fullscreen && !document.fullscreenElement)
      void document.documentElement.requestFullscreen?.().catch(() => undefined)
    if (!fullscreen && document.fullscreenElement)
      void document.exitFullscreen?.().catch(() => undefined)
  }, [fullscreen])

  if (!page) return null
  // Etappe 5f: Sprache aus dem Einstellungsmenü geht vor
  const chosen = state.values['$set.sprache']
  const playLanguage =
    isLanguage(chosen) && data.project.languages.includes(chosen)
      ? chosen
      : (language ?? data.project.mainLanguage)
  const lang = { language: playLanguage, fallbackLanguage: data.project.mainLanguage }
  latest.current.lang = lang
  const showSubtitles = readSetting(state.values, 'untertitel') === true
  const subtitles = (assetId: string) => {
    if (!showSubtitles) return undefined
    const subs = data.media?.assets.find((a) => a.id === assetId)?.subtitles
    return subs?.[playLanguage] ?? subs?.[data.project.mainLanguage]
  }
  const motion = leaving ? transitionStyles(leaving.kind, leaving.duration) : null
  const context: RenderContext = {
    language: playLanguage,
    fallbackLanguage: data.project.mainLanguage,
    orientation: data.project.orientation,
    mode: 'play',
    // Prüfstein: beim Wiederkommen gleich ab Klick Nr. … weitermachen
    revisitStart: visitCount(state.values, page.id) > 1 ? (page.revisitStep ?? 0) : 0,
    subtitles,
    videoVolume: volumeOf(state.values, 'video'),
    onSetValue: (name, value) => {
      if (state.messages.length > 0) return
      const next = setValueByName(data, state, name, value, lang)
      if (next !== state) onStateChange(next)
    },
    resolveAsset,
    isVideo: (id) => data.media?.assets.some((a) => a.id === id && a.kind === 'video') ?? false,
    env: gameEnvironment({ ...data, variables: data.variables ?? EMPTY_VARIABLES }, state.values),
    // „Gilt für“: Elemente eines Objekts rechnen mit dessen Feldern (`{preis}`)
    envFor: (objectId) =>
      gameEnvironment(
        { ...data, variables: data.variables ?? EMPTY_VARIABLES },
        state.values,
        objectId ?? undefined,
      ),
    objectId:
      typeof state.values[CONTEXT_KEY] === 'string' ? (state.values[CONTEXT_KEY] as string) : null,
    objectImages: (objectId, folder) => objectImages(data, objectId, folder),
    dialogData: () => ({ ...data, variables: data.variables ?? EMPTY_VARIABLES }),
    gameValues: state.values,
    onDismissHint: (id) => onStateChange({ ...state, values: dismissHint(state.values, id) }),
    dialogSpeed: Number(readSetting(state.values, 'textgeschwindigkeit') ?? 50),
    chartData: (props) =>
      chartData(
        { ...data, variables: data.variables ?? EMPTY_VARIABLES },
        state.values,
        props,
        playLanguage,
        data.project.mainLanguage,
      ),
    expandPage: (p) =>
      expandRepeaters({ ...data, variables: data.variables ?? EMPTY_VARIABLES }, state.values, p),
    onButtonClick: (element) => {
      const env = context.envFor?.(element.context) ?? context.env
      // Solange eine Meldung oder ein Dialog offen ist, reagieren Buttons dahinter nicht
      if (state.messages.length > 0 || state.dialog) return
      // Klicksound (Etappe 5c) – beeinflusst die Musik nie
      if (env && isButtonEnabled(element, env)) {
        const click = clickSoundOf(element, data.project)
        const url = click ? resolveAsset(click) : null
        if (url) playSound(url, volumeOf(state.values, 'effekte'))
      }
      const next = followButton(data, state, element, lang)
      // Nichts passiert und der Button ist frei → er hat weder Ziel noch Aktionen
      if (next === state) {
        if (env && isButtonEnabled(element, env)) onDeadEnd?.(element)
      } else {
        if (next.pageId !== state.pageId)
          nextTransition.current = transitionFor(
            (element.props as { transition?: ButtonTransition }).transition,
            data.project,
          )
        onStateChange(next)
      }
    },
  }
  const message = state.messages[0]
  const dialog = state.dialog
    ? shownDialog(
        { ...data, variables: data.variables ?? EMPTY_VARIABLES },
        state.values,
        state.dialog.nodeId,
        playLanguage,
        data.project.mainLanguage,
      )
    : null
  const layout = pageLayout(data.project.orientation, screen, page)
  // Pathwerk-Intro vor dem Spiel – Seite und Musik starten erst danach
  if (!introDone)
    return (
      <PathwerkIntro onDone={() => setIntroDone(true)} volume={volumeOf(state.values, 'video')} />
    )
  return (
    <div
      style={{
        position: 'relative',
        width: screen.width,
        height: screen.height,
        overflow: 'hidden',
      }}
    >
      {/* Etappe 5e + Prüfstein: beim Übergang bleibt die alte Seite als dieselbe Komponente
          stehen (gleicher Schlüssel) – so behält sie ihren letzten Spielzustand (Werte,
          gezeigte Dialogzeilen, ausgeblendete Elemente) statt kurz alles zu zeigen. */}
      {[...(leaving && motion && leaving.page.id !== page.id ? [leaving.page] : []), page].map(
        (p) => {
          const current = p.id === page.id
          const l = current ? layout : pageLayout(data.project.orientation, screen, p)
          return (
            <div
              // key: neue Seite beginnt oben, die alte behält ihren Zustand
              key={p.id}
              aria-hidden={current ? undefined : 'true'}
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: current ? 1 : 0,
                width: screen.width,
                height: screen.height,
                overflowX: 'hidden',
                overflowY: current && l.scrolls ? 'auto' : 'hidden',
                background: '#000',
                pointerEvents: current ? undefined : 'none',
                ...(current ? motion?.enter : motion?.leave),
              }}
              data-page-id={current ? p.id : undefined}
              data-testid={current ? 'game-scroll' : undefined}
            >
              <div
                style={{
                  width: l.width * l.scale,
                  height: l.height * l.scale,
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    width: l.width,
                    height: l.height,
                    transform: `scale(${l.scale})`,
                    transformOrigin: '0 0',
                  }}
                >
                  <PageView
                    page={p}
                    context={current ? context : { ...context, onButtonClick: undefined }}
                    screen={screen}
                  />
                </div>
              </div>
            </div>
          )
        },
      )}
      {/* Musik läuft außerhalb der Seite weiter (Etappe 5b) */}
      <MusicPlayer
        music={readMusic(state.values)}
        resolveAsset={resolveAsset}
        volume={volumeOf(state.values, 'musik')}
      />
      <SoundPlayer
        sounds={readSounds(state.values)}
        resolveAsset={resolveAsset}
        volume={volumeOf(state.values, 'effekte')}
      />
      <VideoOverlay
        videos={readVideos(state.values)}
        resolveAsset={resolveAsset}
        volume={volumeOf(state.values, 'video')}
        subtitles={subtitles}
      />
      {/* Etappe 6f: Erfolg freigeschaltet */}
      <AchievementToast
        values={state.values}
        achievements={data.achievements?.achievements ?? []}
        unlockSound={data.achievements?.unlockSound ?? null}
        resolveAsset={resolveAsset}
        volume={volumeOf(state.values, 'effekte')}
        language={playLanguage}
        fallbackLanguage={data.project.mainLanguage}
        label={ACHIEVEMENT_LABEL[playLanguage] ?? ACHIEVEMENT_LABEL.de!}
      />
      {/* Etappe 6e: Dialog-Kasten – erst nach den Meldungen */}
      {state.dialog && message === undefined && dialog && (
        <DialogOverlay
          dialog={dialog}
          resolveAsset={resolveAsset}
          values={state.values}
          voiceVolume={volumeOf(state.values, 'stimme')}
          width={screen.width}
          height={screen.height}
          onAnswer={(answerId) => onStateChange(answerDialog(data, state, answerId, lang))}
        />
      )}
      {/* Außerhalb des Scroll-Bereichs, damit die Meldung immer mittig im Bild steht */}
      {message !== undefined && (
        <MessageBox text={message} onOk={() => onStateChange(dismissMessage(state))} />
      )}
    </div>
  )
}

/**
 * Meldung im Spiel („Miete bezahlt“, „Zu wenig Geld“). Schlicht gehalten – eigene Gestaltung
 * kommt mit den Dialogboxen in Etappe 6.
 */
function MessageBox({ text, onOk }: { text: string; onOk: () => void }) {
  return (
    <div
      data-testid="game-message"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(0,0,0,0.45)',
        zIndex: 10,
      }}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOk()}
    >
      <div
        role="alertdialog"
        style={{
          maxWidth: 'min(80%, 640px)',
          background: '#202227',
          color: '#e8e6e3',
          borderRadius: 14,
          padding: '22px 26px',
          boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
          font: '20px/1.4 Inter, system-ui, sans-serif',
          whiteSpace: 'pre-wrap',
          textAlign: 'center',
        }}
      >
        <div>{text}</div>
        <button
          type="button"
          autoFocus
          onClick={onOk}
          data-testid="game-message-ok"
          style={{
            marginTop: 18,
            padding: '8px 28px',
            border: 0,
            borderRadius: 10,
            background: '#c25a12',
            color: '#fff',
            font: '600 18px Inter, system-ui, sans-serif',
            cursor: 'pointer',
          }}
        >
          OK
        </button>
      </div>
    </div>
  )
}
