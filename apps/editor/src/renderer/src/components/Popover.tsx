import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

/**
 * Aufklapp-Fenster, das über allem liegt (nicht vom scrollenden Bereich abgeschnitten)
 * und sich bei Klick daneben oder Esc schließt.
 */
export function Popover({
  anchor,
  onClose,
  children,
  width = 280,
  testId,
}: {
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
  children: ReactNode
  width?: number
  testId?: string
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect()
    if (!a) return
    const height = ref.current?.offsetHeight ?? 200
    const left = Math.max(8, Math.min(a.left, window.innerWidth - width - 8))
    let top = a.bottom + 6
    if (top + height > window.innerHeight - 8) top = Math.max(8, a.top - height - 6)
    setPos({ left, top })
  }, [anchor, width])

  useEffect(() => {
    const close = (e: PointerEvent): void => {
      const target = e.target as Node
      if (!ref.current?.contains(target) && !anchor.current?.contains(target)) onClose()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [anchor, onClose])

  return createPortal(
    <div
      ref={ref}
      className="popover"
      data-testid={testId}
      style={{ width, ...(pos ?? { left: 0, top: 0, visibility: 'hidden' as const }) }}
    >
      {children}
    </div>,
    document.body,
  )
}
