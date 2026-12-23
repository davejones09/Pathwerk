import { getNodeType, nodeTitle, updatePage, type Id, type Page } from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'
import { NumberField } from './Fields'
import { FieldLabel } from './Help'

/**
 * Prüfstein: „Beim Betreten: Logik-Kasten starten“ (z. B. ein Dialog-Kasten direkt auf dieser
 * Seite) und „Beim Wiederkommen: Text überspringen bis Klick Nr. …“.
 */
export function PageEnterFields({ page }: { page: Page }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const nodes = (data.nodes ?? []).filter((n) => getNodeType(n.type)?.hasInput)
  const set = (change: Parameters<typeof updatePage>[2]): void =>
    execute(updatePage(data, page.id, change, 'commands.updatePage'))
  return (
    <>
      <label className="field">
        <FieldLabel text={t('pages.onEnter')} help={t('help.pageOnEnter')} />
        <select
          value={page.onEnter?.nodeId ?? ''}
          onChange={(e) =>
            set({
              onEnter: e.target.value ? { kind: 'node', nodeId: e.target.value as Id } : null,
            })
          }
          data-testid="page-on-enter"
        >
          <option value="">{t('pages.onEnterNone')}</option>
          {nodes.map((n) => (
            <option key={n.id} value={n.id}>
              {getNodeType(n.type)?.icon}{' '}
              {nodeTitle(n, data.nodes ?? []) || t(getNodeType(n.type)!.labelKey)}
            </option>
          ))}
        </select>
      </label>
      <NumberField
        label={t('pages.revisitStep')}
        help={t('help.pageRevisitStep')}
        value={page.revisitStep ?? 0}
        min={0}
        max={99}
        onCommit={(n) => set({ revisitStep: Math.max(0, Math.min(99, Math.round(n))) })}
        testId="page-revisit-step"
      />
    </>
  )
}
