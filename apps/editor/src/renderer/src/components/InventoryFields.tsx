import type { Id, InventoryAction, InventoryMode } from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { registerActionEditor } from './ActionsEditor'
import { FormulaField } from './FormulaField'
import { FieldLabel } from './Help'
import { ObjectSelect } from './ObjectSelect'
import { useProject } from '../store/project'

/** Etappe 6c: Aktion „Inventar“ – Objekt, Ins Inventar / Heraus / Anzahl setzen, Menge */
registerActionEditor('inventory', function InventoryActionEditor({ action, onChange, index }) {
  const { t } = useTranslation()
  const a = action as InventoryAction
  const hasObjects = useProject((s) => (s.data?.objects.length ?? 0) > 0)
  return (
    <div className="music-action" data-testid={`action-inventory-${index}`}>
      {!hasObjects && <small className="muted">{t('inventory.noObjects')}</small>}
      <ObjectSelect
        value={a.objectId}
        onChange={(objectId) => onChange({ ...a, objectId: objectId as Id | null })}
        label={t('inventory.object')}
        help={t('help.inventoryObject')}
        testId={`action-inventory-${index}-object`}
      />
      <label className="field">
        <FieldLabel text={t('inventory.mode')} help={t('help.inventoryMode')} />
        <select
          value={a.mode}
          onChange={(e) => onChange({ ...a, mode: e.target.value as InventoryMode })}
          data-testid={`action-inventory-${index}-mode`}
        >
          {(['add', 'remove', 'set'] as const).map((m) => (
            <option key={m} value={m}>
              {t(`inventory.mode_${m}`)}
            </option>
          ))}
        </select>
      </label>
      <FormulaField
        label={t('inventory.amount')}
        help={t('help.inventoryAmount')}
        value={a.amount}
        kind="expression"
        placeholder="1"
        onCommit={(amount) => onChange({ ...a, amount })}
        testId={`action-inventory-${index}-amount`}
      />
    </div>
  )
})
