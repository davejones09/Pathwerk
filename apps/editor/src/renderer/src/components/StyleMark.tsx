import { createContext, useContext, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Etappe 4½: Felder, die direkt am Element geändert wurden und deshalb nicht mehr dem Stil folgen,
 * bekommen einen orangen Strich links (wie „direkte Formatierung“ in Word).
 */
export const StyleOverridesContext = createContext<readonly string[] | null>(null)

export function StyleMark({
  k,
  children,
}: {
  /** Stil-Eigenschaft(en), die das Feld bearbeitet */
  k: string | string[]
  children: ReactNode
}): React.JSX.Element {
  const { t } = useTranslation()
  const overrides = useContext(StyleOverridesContext)
  const keys = Array.isArray(k) ? k : [k]
  const marked = overrides !== null && keys.some((key) => overrides.includes(key))
  return (
    <div
      className={marked ? 'style-mark overridden' : 'style-mark'}
      title={marked ? t('styles.overriddenField') : undefined}
      data-overridden={marked || undefined}
    >
      {children}
    </div>
  )
}
