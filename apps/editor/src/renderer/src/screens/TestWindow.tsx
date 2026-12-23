import {
  dayInfo,
  readTime,
  gameEnvironment,
  goBack,
  initialTimeValues,
  initialValues,
  startGame,
  type GameState,
  type ProjectData,
  pageDeadEnd,
} from '@pathwerk/core'
import { GameView, introWanted } from '@pathwerk/player'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TestSession } from '../../../preload/api'
import { clockLabel } from './CalendarPanels'
import { DEBUG_WIDTH, DebugPanel } from './DebugPanel'

const BAR_HEIGHT = 40

/** Sprache, in der der Test läuft (Meldungen aus Regeln beim Spielstart) */
const playLanguage = (data: ProjectData) => ({
  language: data.project.mainLanguage,
  fallbackLanguage: data.project.mainLanguage,
})

/** „Mo., 14.12.2026 · Morgen“ – damit man beim Testen sieht, wie die Zeit läuft */
function gameClock(data: ProjectData, state: GameState): string {
  const settings = data.calendar.settings
  const time = readTime(state.values, settings)
  const env = gameEnvironment(data, state.values)
  const date = clockLabel(settings, dayInfo(settings, time.day), data.project.mainLanguage)
  const extra =
    settings.unit === 'dayparts'
      ? env.get('tageszeit')
      : settings.unit === 'clock'
        ? env.get('uhrzeit')
        : undefined
  return [date, extra].filter((v) => v !== undefined && v !== '').join(' · ')
}

function useWindowSize(): { width: number; height: number } {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })
  useEffect(() => {
    const onResize = (): void => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

/** Das Test-Fenster: spielt das Projekt ab, oben eine schmale Leiste zum Steuern. */
const showIntro = introWanted()

export function TestWindow(): React.JSX.Element {
  const { t } = useTranslation()
  const [session, setSession] = useState<TestSession | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)
  const size = useWindowSize()
  const [debug, setDebug] = useState(false)

  const begin = useCallback((next: TestSession) => {
    setSession(next)
    setState(startGame(next.data, next.startPageId ?? undefined, playLanguage(next.data)))
  }, [])

  useEffect(() => {
    let alive = true
    void window.pathwerk?.test.init().then((s) => alive && s && begin(s))
    const offRestart = window.pathwerk?.test.onRestart(begin)
    // Änderungen im Editor kommen live an; die aktuelle Seite bleibt, solange es sie gibt
    const offData = window.pathwerk?.test.onData((data: ProjectData) => {
      setSession((s) => (s ? { ...s, data } : s))
      setState((current) => {
        if (current && data.pages.some((p) => p.id === current.pageId)) {
          return {
            ...current,
            history: current.history.filter((id) => data.pages.some((p) => p.id === id)),
            // Laufende Werte bleiben, neue Variablen starten mit ihrem Startwert
            values: {
              ...initialValues(data.variables.variables),
              ...initialTimeValues(data.calendar),
              ...current.values,
            },
          }
        }
        return startGame(data, undefined, playLanguage(data))
      })
    })
    return () => {
      alive = false
      offRestart?.()
      offData?.()
    }
  }, [begin])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'F11') {
        e.preventDefault()
        window.pathwerk?.test.toggleFullscreen()
      } else if (e.key === 'Escape') window.pathwerk?.test.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function showNotice(text: string): void {
    setNotice(text)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2500)
  }

  if (!session || !state) {
    return <div className="test-window loading muted">{t('test.loading')}</div>
  }
  const { data, dir } = session
  const page = data.pages.find((p) => p.id === state.pageId)
  const ids = new Set<string>(data.media.assets.map((a) => a.id))
  const screen = {
    width: Math.max(100, size.width - (debug ? DEBUG_WIDTH : 0)),
    height: Math.max(100, size.height - BAR_HEIGHT),
  }

  return (
    <div className="test-window" data-testid="test-window">
      <div className="test-bar" style={{ height: BAR_HEIGHT }}>
        <button
          type="button"
          className="tool"
          disabled={state.history.length === 0}
          onClick={() => setState(goBack(state))}
          title={t('test.backHint')}
          data-testid="test-back"
        >
          ← {t('test.back')}
        </button>
        <button
          type="button"
          className="tool"
          onClick={() =>
            setState(startGame(data, session.startPageId ?? undefined, playLanguage(data)))
          }
          title={t('test.restartHint')}
          data-testid="test-restart"
        >
          ↻ {t('test.restart')}
        </button>
        <span className="test-page" data-testid="test-page-name">
          {page ? page.name : t('test.noPage')}
        </span>
        {data.calendar.settings.enabled && (
          <span className="test-clock" data-testid="test-clock">
            {gameClock(data, state)}
          </span>
        )}
        <button
          type="button"
          className={debug ? 'tool active' : 'tool'}
          onClick={() => setDebug(!debug)}
          title={t('debug.toggleHint')}
          aria-pressed={debug}
          data-testid="test-debug"
        >
          🐞 {t('debug.toggle')}
        </button>
        <button
          type="button"
          className="tool"
          onClick={() => window.pathwerk?.test.toggleFullscreen()}
          title="F11"
        >
          ⛶ {t('test.fullscreen')}
        </button>
        <button
          type="button"
          className="tool"
          onClick={() => window.pathwerk?.test.close()}
          title="Esc"
          data-testid="test-close"
        >
          ✕ {t('test.close')}
        </button>
      </div>
      <div className="test-stage">
        {page ? (
          <GameView
            data={data}
            state={state}
            onStateChange={setState}
            screen={screen}
            resolveAsset={(id) =>
              ids.has(id) ? (window.pathwerk?.media.previewUrl(dir, id) ?? null) : null
            }
            onDeadEnd={() => showNotice(t('test.deadEnd'))}
            // Davids Wunsch: kein Intro bei „Ab dieser Seite testen“
            intro={showIntro && !session.startPageId}
          />
        ) : (
          <div className="test-empty muted">{t('test.noPage')}</div>
        )}
        {debug && <DebugPanel data={data} state={state} onChange={setState} />}
      </div>
      {pageDeadEnd(data, state) && (
        // Prüfstein: Festfahren sofort sehen (nur beim Testen, nie im fertigen Spiel)
        <div className="test-dead-end" role="status" data-testid="test-dead-end">
          {t('test.deadEndPage')}
        </div>
      )}
      {notice && (
        <div className="toast" role="status" data-testid="test-notice">
          {notice}
        </div>
      )}
    </div>
  )
}
