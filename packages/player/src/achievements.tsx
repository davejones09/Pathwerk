import {
  fontStack,
  hintDismissed,
  isUnlocked,
  readAchievementQueue,
  readSetting,
  renderTemplate,
  resolveText,
  type Achievement,
  type AchievementListProps,
  type GameValues,
  type Language,
  type TutorialHintProps,
} from '@pathwerk/core'
import { useEffect, useRef, useState } from 'react'
import { playSound } from './sounds'
import { registerElementRenderer, type ElementRendererProps } from './render'

/** Etappe 6f: Erfolge (Einblendung, Liste) und Tutorial-Hinweise im Spiel. */

// ---------------------------------------------------------------------------
// Einblendung „Erfolg freigeschaltet“
// ---------------------------------------------------------------------------

export function AchievementToast({
  values,
  achievements,
  unlockSound,
  resolveAsset,
  volume,
  language,
  fallbackLanguage,
  label,
}: {
  values: GameValues
  achievements: readonly Achievement[]
  unlockSound: string | null
  resolveAsset: (id: string) => string | null
  volume: number
  language: Language
  fallbackLanguage: Language
  label: string
}) {
  const queue = readAchievementQueue(values)
  // Nur Neues zeigen – nichts Altes nach dem Laden oder beim ersten Aufbau
  const seen = useRef<number>(queue.at(-1)?.n ?? 0)
  const [shown, setShown] = useState<Achievement | null>(null)
  useEffect(() => {
    const fresh = queue.filter((c) => c.n > seen.current)
    if (fresh.length === 0) return
    seen.current = fresh.at(-1)!.n
    const a = achievements.find((x) => x.id === fresh.at(-1)!.id)
    if (!a) return
    setShown(a)
    const url = unlockSound ? resolveAsset(unlockSound) : null
    if (url) playSound(url, volume)
    const id = window.setTimeout(() => setShown(null), 3500)
    return () => window.clearTimeout(id)
  }, [queue, achievements, unlockSound, resolveAsset, volume])
  if (!shown) return null
  const icon = shown.iconAssetId ? resolveAsset(shown.iconAssetId) : null
  return (
    <div
      data-testid="game-achievement"
      style={{
        position: 'absolute',
        top: 24,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '12px 22px 12px 12px',
        borderRadius: 999,
        background: 'rgba(20,20,24,0.92)',
        color: '#fff',
        font: '600 18px Inter, sans-serif',
        boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
        pointerEvents: 'none',
      }}
    >
      <span
        style={{
          width: 48,
          height: 48,
          borderRadius: '50%',
          background: '#c25a12',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          fontSize: 26,
        }}
      >
        {icon ? (
          <img src={icon} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          '🏆'
        )}
      </span>
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <small style={{ opacity: 0.7, fontWeight: 400, fontSize: 13 }}>{label}</small>
        {resolveText(shown.name, language, fallbackLanguage)} · {shown.points}
      </span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Element „Erfolgsliste“
// ---------------------------------------------------------------------------

function AchievementListRenderer({ element, context }: ElementRendererProps<AchievementListProps>) {
  const p = element.props
  const data = context.dialogData?.()
  const list = data?.achievements?.achievements ?? []
  const values = context.gameValues ?? {}
  const shown = list.filter((a) => p.showLocked || isUnlocked(values, a.id))
  const fs = p.fontSize
  return (
    <div
      data-testid="game-achievement-list"
      style={{
        width: '100%',
        height: '100%',
        overflow: 'auto',
        background: p.backColor,
        color: p.textColor,
        fontFamily: fontStack(p.fontFamily),
        fontSize: fs,
        padding: fs * 0.6,
        boxSizing: 'border-box',
        borderRadius: fs * 0.5,
        display: 'flex',
        flexDirection: 'column',
        gap: fs * 0.5,
      }}
    >
      {shown.length === 0 && (
        <span style={{ opacity: 0.6 }}>{context.placeholders?.achievements ?? '🏆'}</span>
      )}
      {shown.map((a) => {
        const done = isUnlocked(values, a.id)
        const secret = a.hidden && !done
        const icon = a.iconAssetId ? context.resolveAsset(a.iconAssetId) : null
        return (
          <div
            key={a.id}
            style={{
              display: 'flex',
              gap: fs * 0.5,
              alignItems: 'center',
              opacity: done ? 1 : 0.45,
            }}
            data-testid="game-achievement-item"
            data-unlocked={done ? 'true' : 'false'}
          >
            <span
              style={{
                width: fs * 2,
                height: fs * 2,
                flex: 'none',
                borderRadius: '50%',
                background: done ? p.accentColor : 'rgba(255,255,255,0.15)',
                display: 'grid',
                placeItems: 'center',
                overflow: 'hidden',
                filter: done ? 'none' : 'grayscale(1)',
              }}
            >
              {icon && !secret ? (
                <img
                  src={icon}
                  alt=""
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : secret ? (
                '?'
              ) : (
                '🏆'
              )}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong>
                {secret ? '???' : resolveText(a.name, context.language, context.fallbackLanguage)}
              </strong>
              {!secret && (
                <div style={{ fontSize: fs * 0.75, opacity: 0.8 }}>
                  {resolveText(a.description, context.language, context.fallbackLanguage)}
                </div>
              )}
            </span>
            <span style={{ color: p.accentColor, fontWeight: 700 }}>{a.points}</span>
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Element „Tutorial-Hinweis“
// ---------------------------------------------------------------------------

const ARROW: Record<string, React.CSSProperties> = {
  down: {
    left: '50%',
    bottom: -18,
    transform: 'translateX(-50%)',
    borderTopColor: 'inherit',
    borderWidth: '18px 16px 0 16px',
  },
  up: {
    left: '50%',
    top: -18,
    transform: 'translateX(-50%)',
    borderBottomColor: 'inherit',
    borderWidth: '0 16px 18px 16px',
  },
  left: {
    top: '50%',
    left: -18,
    transform: 'translateY(-50%)',
    borderRightColor: 'inherit',
    borderWidth: '16px 18px 16px 0',
  },
  right: {
    top: '50%',
    right: -18,
    transform: 'translateY(-50%)',
    borderLeftColor: 'inherit',
    borderWidth: '16px 0 16px 18px',
  },
}

function TutorialHintRenderer({ element, context }: ElementRendererProps<TutorialHintProps>) {
  const p = element.props
  const values = context.gameValues ?? {}
  if (context.mode === 'play') {
    // Nur wenn Tutorials eingeschaltet sind und der Hinweis noch nicht weggeklickt wurde
    if (readSetting(values, 'tutorials') === false) return null
    if (hintDismissed(values, element.id)) return null
  }
  const raw = resolveText(p.text, context.language, context.fallbackLanguage)
  const text =
    context.env && context.mode === 'play'
      ? renderTemplate(raw, context.env, context.language)
      : raw
  return (
    <div
      data-testid="game-tutorial-hint"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: p.backColor,
        color: p.textColor,
        borderColor: p.backColor,
        borderRadius: p.fontSize * 0.6,
        fontFamily: fontStack(p.fontFamily),
        fontSize: p.fontSize,
        padding: p.fontSize * 0.6,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: p.fontSize * 0.4,
        cursor: context.mode === 'play' ? 'pointer' : 'default',
      }}
      onClick={() => context.mode === 'play' && context.onDismissHint?.(element.id)}
    >
      <div style={{ flex: 1, whiteSpace: 'pre-wrap' }}>
        {text || (context.placeholders?.text ?? '💡')}
      </div>
      <div style={{ textAlign: 'right', fontSize: p.fontSize * 0.75, fontWeight: 700 }}>
        {context.placeholders?.hintOk ?? 'OK'}
      </div>
      {p.arrow !== 'none' && (
        <span
          style={{
            position: 'absolute',
            width: 0,
            height: 0,
            borderStyle: 'solid',
            borderColor: 'transparent',
            ...ARROW[p.arrow],
            ...(p.arrow === 'down' && { borderTopColor: p.backColor }),
            ...(p.arrow === 'up' && { borderBottomColor: p.backColor }),
            ...(p.arrow === 'left' && { borderRightColor: p.backColor }),
            ...(p.arrow === 'right' && { borderLeftColor: p.backColor }),
          }}
        />
      )}
    </div>
  )
}

registerElementRenderer('achievementList', AchievementListRenderer)
registerElementRenderer('tutorialHint', TutorialHintRenderer)
