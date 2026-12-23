import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const KEY = 'pathwerk.bottomHeight'
const SMALL = 260
const MIN = 120

const maxHeight = (): number => Math.max(MIN, window.innerHeight - 220)
const clamp = (h: number): number => Math.round(Math.max(MIN, Math.min(maxHeight(), h)))

/** Prüfstein: Höhe des unteren Bereichs (Medien, Variablen, Figuren …) – gemerkt für alle Projekte */
export function useBottomHeight(): [number, (h: number) => void] {
  const [height, setHeight] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(KEY))
      return saved > 0 ? clamp(saved) : SMALL
    } catch {
      return SMALL
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(KEY, String(height))
    } catch {
      // ohne Speicher eben nur für diese Sitzung
    }
  }, [height])
  return [height, (h) => setHeight(clamp(h))]
}

/** Trennlinie über dem unteren Bereich: ziehen = Höhe ändern, Doppelklick = groß/klein */
export function BottomSplitter({
  height,
  onChange,
}: {
  height: number
  onChange: (h: number) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <div
      className="bottom-splitter"
      role="separator"
      aria-orientation="horizontal"
      title={t('editor.bottomSplitter')}
      data-testid="bottom-splitter"
      onDoubleClick={() => onChange(height > SMALL + 40 ? SMALL : window.innerHeight * 0.6)}
      onPointerDown={(e) => {
        e.preventDefault()
        const startY = e.clientY
        const startH = height
        const move = (ev: PointerEvent): void => onChange(startH + (startY - ev.clientY))
        const up = (): void => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
      }}
    />
  )
}
