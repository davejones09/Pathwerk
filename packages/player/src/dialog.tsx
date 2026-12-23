import {
  findCharacter,
  fontStack,
  readSetting,
  resolveText,
  portraitFor,
  characterName,
  type DialogBoxProps,
  type ShownDialog,
  type ShownLine,
  type GameValues,
  dialogBoxLineIndex,
  dialogBoxLines,
} from '@pathwerk/core'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { playSound } from './sounds'
import { displayText, registerElementRenderer, type ElementRendererProps } from './render'

/**
 * Etappe 6e: Dialoge im Spiel. `DialogView` zeigt eine Zeile (Portrait, Name in der Figurenfarbe,
 * Text mit Schreibmaschinen-Effekt). Benutzt von der Dialogbox auf der Seite und vom Dialog-Kasten.
 */

/** Buchstaben pro Sekunde aus der Einstellung „Textgeschwindigkeit“ (0 … 100; 100 = sofort) */
export function charsPerSecond(speed: number): number {
  if (speed >= 100) return Infinity
  return 12 + Math.max(0, speed) * 1.5
}

/** Text Buchstabe für Buchstabe; `skip()` zeigt sofort alles */
function useTypewriter(
  text: string,
  cps: number,
  active: boolean,
): { shown: string; done: boolean; skip: () => void } {
  const [count, setCount] = useState(active && Number.isFinite(cps) ? 0 : text.length)
  useEffect(() => {
    if (!active || !Number.isFinite(cps)) {
      setCount(text.length)
      return
    }
    setCount(0)
    const start = performance.now()
    const id = window.setInterval(() => {
      const n = Math.min(text.length, Math.floor(((performance.now() - start) / 1000) * cps))
      setCount(n)
      if (n >= text.length) window.clearInterval(id)
    }, 30)
    return () => window.clearInterval(id)
  }, [text, cps, active])
  return {
    shown: text.slice(0, count),
    done: count >= text.length,
    skip: () => setCount(text.length),
  }
}

export interface DialogStyle {
  backColor: string
  textColor: string
  fontSize: number
  fontFamily: string
  borderRadius: number
  portraitSide: 'left' | 'right'
  showPortrait: boolean
  showName: boolean
}

export const DEFAULT_DIALOG_STYLE: DialogStyle = {
  backColor: '#000000cc',
  textColor: '#ffffff',
  fontSize: 36,
  fontFamily: 'Inter',
  borderRadius: 18,
  portraitSide: 'left',
  showPortrait: true,
  showName: true,
}

export function DialogView({
  line,
  style,
  portraitUrl,
  cps,
  typewriter,
  height,
  footer,
  onClick,
  skipStopsClick = false,
  grow,
  testId,
}: {
  line: ShownLine
  style: DialogStyle
  portraitUrl: string | null
  cps: number
  typewriter: boolean
  height: number
  footer?: React.ReactNode
  onClick?: (done: boolean, skip: () => void) => void
  /** Klick während der Schreibmaschine zeigt nur die ganze Zeile – geht nicht an die Seite weiter */
  skipStopsClick?: boolean
  /** Prüfstein: Box wächst mit, wenn der Text nicht passt (nach oben bzw. unten) */
  grow?: 'up' | 'down'
  testId?: string
}) {
  const tw = useTypewriter(line.text, cps, typewriter)
  const portrait = style.showPortrait && portraitUrl
  const img = portrait ? (
    <img
      src={portraitUrl}
      alt=""
      draggable={false}
      style={{
        height: grow ? height * 0.84 : '100%',
        aspectRatio: '1',
        objectFit: 'cover',
        borderRadius: style.borderRadius,
        flex: 'none',
      }}
    />
  ) : null
  const box: CSSProperties = {
    width: '100%',
    height: '100%',
    ...(grow
      ? {
          position: 'absolute',
          left: 0,
          [grow === 'up' ? 'bottom' : 'top']: 0,
          height: 'auto',
          minHeight: '100%',
          alignItems: 'flex-start',
        }
      : {}),
    display: 'flex',
    flexDirection: style.portraitSide === 'right' ? 'row-reverse' : 'row',
    gap: height * 0.08,
    padding: height * 0.08,
    boxSizing: 'border-box',
    background: style.backColor,
    color: style.textColor,
    borderRadius: style.borderRadius,
    fontFamily: fontStack(style.fontFamily),
    fontSize: style.fontSize,
    cursor: onClick ? 'pointer' : 'default',
    userSelect: 'none',
  }
  return (
    <div
      style={box}
      data-testid={testId}
      data-done={tw.done ? 'true' : 'false'}
      onClick={(e) => {
        if (skipStopsClick && !tw.done) e.stopPropagation()
        onClick?.(tw.done, tw.skip)
      }}
    >
      {img}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: style.fontSize * 0.3,
        }}
      >
        {style.showName && line.name && (
          <strong style={{ color: line.color, fontSize: style.fontSize * 1.05 }}>
            {line.name}
          </strong>
        )}
        <div
          style={{
            whiteSpace: 'pre-wrap',
            overflowWrap: 'break-word',
            lineHeight: 1.35,
            flex: 1,
            overflow: grow ? 'visible' : 'hidden',
          }}
        >
          {tw.shown}
        </div>
        {footer}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Dialogbox auf der Seite
// ---------------------------------------------------------------------------

function DialogBoxRenderer({ element, context }: ElementRendererProps<DialogBoxProps>) {
  const p = element.props
  const data = context.dialogData?.()
  // Prüfstein: weitere Zeilen – jeder Klick auf die Seite zeigt die nächste
  const base =
    element.animation && element.animation.trigger === 'click' ? element.animation.step : 0
  const index = context.mode === 'play' ? dialogBoxLineIndex(p, base, context.revealed ?? 0) : 0
  const current = index === 0 ? p : dialogBoxLines(p)[index - 1]!
  const character = data ? findCharacter(data, current.characterId) : undefined
  const raw = resolveText(current.text, context.language, context.fallbackLanguage)
  const text = displayText(raw, context)
  const line: ShownLine = {
    id: index === 0 ? element.id : `${element.id}-${index}`,
    name: character ? displayText(characterName(data!, character), context) : '',
    color: character?.color ?? '#ffffff',
    portraitAssetId: character ? portraitFor(character, index === 0 ? p.mood : '') : null,
    voiceAssetId: character?.voiceAssetId ?? null,
    text: text || (context.mode === 'editor' ? (context.placeholders?.text ?? '…') : ''),
  }
  const portraitUrl = line.portraitAssetId ? context.resolveAsset(line.portraitAssetId) : null
  const speed = context.dialogSpeed ?? 50
  return (
    <DialogView
      line={line}
      style={p}
      portraitUrl={portraitUrl}
      cps={charsPerSecond(speed)}
      typewriter={p.typewriter && context.mode === 'play'}
      height={element.frame.height}
      onClick={context.mode === 'play' ? (done, skip) => !done && skip() : undefined}
      skipStopsClick
      grow={element.anchor?.vertical === 'start' ? 'down' : 'up'}
      testId="game-dialog-box"
    />
  )
}

registerElementRenderer('dialogBox', DialogBoxRenderer)

// ---------------------------------------------------------------------------
// Dialog-Kasten: liegt im Spiel über der Seite
// ---------------------------------------------------------------------------

export function DialogOverlay({
  dialog,
  resolveAsset,
  values,
  voiceVolume,
  width,
  height,
  onAnswer,
}: {
  dialog: ShownDialog
  resolveAsset: (id: string) => string | null
  values: GameValues
  voiceVolume: number
  width: number
  height: number
  onAnswer: (answerId: string | null) => void
}) {
  const [index, setIndex] = useState(0)
  const line = dialog.lines[index]
  const last = index >= dialog.lines.length - 1
  const speed = Number(readSetting(values, 'textgeschwindigkeit') ?? 50)
  const played = useRef<string | null>(null)
  // Stimmgeräusch am Anfang jeder Zeile
  useEffect(() => {
    const key = `${dialog.nodeId}:${index}`
    if (!line?.voiceAssetId || played.current === key) return
    played.current = key
    const url = resolveAsset(line.voiceAssetId)
    if (url) playSound(url, voiceVolume)
  }, [dialog.nodeId, index, line, resolveAsset, voiceVolume])
  // Neuer Dialog → wieder bei Zeile 1
  useEffect(() => setIndex(0), [dialog.nodeId])

  const boxHeight = Math.min(height * 0.32, 340)
  const fontSize = Math.max(16, Math.round(boxHeight * 0.11))
  const showAnswers = last && dialog.answers.length > 0
  const empty: ShownLine = {
    id: '',
    name: '',
    color: '#fff',
    portraitAssetId: null,
    voiceAssetId: null,
    text: '',
  }
  return (
    <div
      data-testid="game-dialog"
      style={{ position: 'absolute', inset: 0, zIndex: 9, background: 'rgba(0,0,0,0.25)' }}
    >
      <div
        style={{
          position: 'absolute',
          left: width * 0.05,
          right: width * 0.05,
          bottom: height * 0.04,
          height: boxHeight,
        }}
      >
        <DialogView
          key={`${dialog.nodeId}-${index}`}
          line={line ?? empty}
          style={{ ...DEFAULT_DIALOG_STYLE, fontSize }}
          portraitUrl={line?.portraitAssetId ? resolveAsset(line.portraitAssetId) : null}
          cps={charsPerSecond(speed)}
          typewriter
          height={boxHeight}
          testId="game-dialog-line"
          onClick={(done, skip) => {
            if (!done) return skip()
            if (!last) return setIndex(index + 1)
            if (dialog.answers.length === 0) onAnswer(null)
          }}
          footer={
            showAnswers ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: fontSize * 0.4 }}>
                {dialog.answers.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    data-testid="game-dialog-answer"
                    onClick={(e) => {
                      e.stopPropagation()
                      onAnswer(a.id)
                    }}
                    style={{
                      font: 'inherit',
                      fontSize: fontSize * 0.85,
                      padding: `${fontSize * 0.25}px ${fontSize * 0.7}px`,
                      borderRadius: 999,
                      border: 'none',
                      background: '#c25a12',
                      color: '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    {a.text}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ textAlign: 'right', opacity: 0.7, fontSize: fontSize * 0.7 }}>▼</div>
            )
          }
        />
      </div>
    </div>
  )
}
