import { getNodeType, nodeTitle, targetId, type FlowTarget, type Id } from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'

/** Auswahl eines Ziels: eine Seite oder ein Logik-Kasten (Landepunkte erreicht man nur per Absprung). */
export function TargetSelect({
  value,
  onChange,
  emptyLabel,
  highlightEmpty,
  excludeNodeId,
  testId,
}: {
  value: FlowTarget
  onChange: (id: Id | null) => void
  emptyLabel: string
  /** Rot umranden, wenn kein Ziel gewählt ist */
  highlightEmpty: boolean
  excludeNodeId?: Id
  testId: string
}): React.JSX.Element {
  const { t } = useTranslation()
  const pages = useProject((s) => s.data?.pages ?? [])
  const nodes = useProject((s) => s.data?.nodes ?? [])
  const id = targetId(value)
  const exists = !id || pages.some((p) => p.id === id) || nodes.some((n) => n.id === id)
  const choosable = nodes.filter((n) => n.type !== 'landing' && n.id !== excludeNodeId)
  return (
    <>
      <select
        value={id ?? ''}
        onChange={(e) => onChange((e.target.value || null) as Id | null)}
        className={!exists || (!id && highlightEmpty) ? 'needs-target' : ''}
        data-testid={testId}
      >
        <option value="">{emptyLabel}</option>
        <optgroup label={t('flow.pagesGroup')}>
          {pages.map((pg) => (
            <option key={pg.id} value={pg.id}>
              {pg.folder ? `${pg.folder} / ${pg.name}` : pg.name}
            </option>
          ))}
        </optgroup>
        {choosable.length > 0 && (
          <optgroup label={t('flow.nodesGroup')}>
            {choosable.map((n) => (
              <option key={n.id} value={n.id}>
                {`${getNodeType(n.type)?.icon ?? ''} ${
                  n.type === 'jump'
                    ? `${t('nodes.jump')}: ${nodeTitle(n, nodes) || t('nodes.noLanding')}`
                    : n.name
                }`}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {!exists && <small className="message warning small">{t('inspector.targetMissing')}</small>}
    </>
  )
}
