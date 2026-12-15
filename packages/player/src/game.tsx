import {
  createVariableFile,
  followButton,
  gameEnvironment,
  type GameState,
  type Language,
  type PageElement,
  type ProjectData,
} from '@pathwerk/core'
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
}: {
  data: Pick<ProjectData, 'project' | 'pages'> & Partial<Pick<ProjectData, 'variables'>>
  state: GameState
  onStateChange: (state: GameState) => void
  resolveAsset: (id: string) => string | null
  language?: Language
  /** Größe der Spielfläche in Pixeln */
  screen: { width: number; height: number }
  /** Button ohne (gültiges) Ziel wurde angeklickt */
  onDeadEnd?: (element: PageElement) => void
}) {
  const page = data.pages.find((p) => p.id === state.pageId)
  if (!page) return null
  const context: RenderContext = {
    language: language ?? data.project.mainLanguage,
    fallbackLanguage: data.project.mainLanguage,
    orientation: data.project.orientation,
    mode: 'play',
    resolveAsset,
    env: gameEnvironment({ ...data, variables: data.variables ?? EMPTY_VARIABLES }, state.values),
    onButtonClick: (element) => {
      const next = followButton(data, state, element)
      if (next === state) onDeadEnd?.(element)
      else onStateChange(next)
    },
  }
  const layout = pageLayout(data.project.orientation, screen, page)
  const scale = layout.scale
  return (
    <div
      // key: neue Seite beginnt oben
      key={page.id}
      style={{
        width: screen.width,
        height: screen.height,
        overflowX: 'hidden',
        overflowY: layout.scrolls ? 'auto' : 'hidden',
        background: '#000',
      }}
      data-page-id={page.id}
      data-testid="game-scroll"
    >
      <div
        style={{ width: layout.width * scale, height: layout.height * scale, position: 'relative' }}
      >
        <div
          style={{
            position: 'absolute',
            width: layout.width,
            height: layout.height,
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
          }}
        >
          {/* key: beim Seitenwechsel alles frisch aufbauen (Videos starten neu, Button-Zustände zurücksetzen) */}
          <PageView key={page.id} page={page} context={context} screen={screen} />
        </div>
      </div>
    </div>
  )
}
