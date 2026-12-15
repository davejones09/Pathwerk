import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

/**
 * Kleines „?“ neben einer Einstellung. Klick (oder Maus drüber) zeigt eine kurze Erklärung.
 * Texte stehen in den Sprachdateien unter `help.*`.
 */
export function Help({ text }: { text: string }): React.JSX.Element {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const pop = useRef<HTMLSpanElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const id = useId()

  // Die Blase liegt über allem (nicht im scrollenden Bereich) und bleibt im Fenster
  useLayoutEffect(() => {
    if (!open || !ref.current) {
      setPos(null)
      return
    }
    const anchor = ref.current.getBoundingClientRect()
    const width = pop.current?.offsetWidth ?? 280
    const height = pop.current?.offsetHeight ?? 120
    let left = anchor.left + anchor.width / 2 - width / 2
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
    let top = anchor.bottom + 6
    if (top + height > window.innerHeight - 8) top = anchor.top - height - 6
    setPos({ left, top })
  }, [open])

  useEffect(() => {
    if (!pinned) return
    const close = (e: PointerEvent): void => {
      if (!ref.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) {
        setPinned(false)
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        // Esc schließt nur die Erklärung – nicht auch noch die Auswahl auf der Seite
        e.stopPropagation()
        setPinned(false)
        setOpen(false)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [pinned])

  return (
    <span
      className="help"
      ref={ref}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => !pinned && setOpen(false)}
    >
      {/* Kein <button>: In einem <label> würde sonst jeder Klick auf die Zeile das „?“ auslösen */}
      <span
        role="button"
        tabIndex={0}
        className="help-button"
        aria-label={t('help.what')}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        data-testid="help"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            setPinned((v) => !v)
            setOpen(true)
          }
        }}
        onClick={(e) => {
          // Klick im Feld-Beschriftungstext soll nicht das Feld aktivieren
          e.preventDefault()
          e.stopPropagation()
          setPinned((v) => !v)
          setOpen(true)
        }}
      >
        ?
      </span>
      {open &&
        createPortal(
          <span
            ref={pop}
            className="help-pop"
            role="tooltip"
            id={id}
            data-testid="help-text"
            style={
              pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden', left: 0, top: 0 }
            }
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  )
}

/** Beschriftung eines Feldes, optional mit „?“. */
export function FieldLabel({ text, help }: { text: string; help?: string }): React.JSX.Element {
  return (
    <span className="field-label">
      {text}
      {help && <Help text={help} />}
    </span>
  )
}
