import {
  initialValues,
  MAX_REPEATER_COLUMNS,
  repeaterItems,
  type ElementChange,
  type Id,
  type RepeaterProps,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'
import { NumberField, TextField } from './Fields'
import { FormulaField } from './FormulaField'
import { FieldLabel } from './Help'

/** Eigenschaften des Wiederholers: Art, Bedingung, Sortierung, Spalten, Abstände */
export function RepeaterFields({
  props: p,
  update,
}: {
  props: RepeaterProps
  update: (change: ElementChange, labelKey?: string) => void
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  if (!data) return null
  const set = (change: Partial<RepeaterProps>): void =>
    update({ props: change }, 'commands.formatRepeater')
  const type = data.objectTypes.find((x) => x.id === p.typeId)
  const count = repeaterItems(data, initialValues(data.variables.variables), p).length
  return (
    <>
      <label className="field">
        <FieldLabel text={t('inspector.repeaterType')} help={t('help.repeaterType')} />
        <select
          value={p.typeId ?? ''}
          onChange={(e) => set({ typeId: (e.target.value || null) as Id | null })}
          className={p.typeId ? '' : 'needs-target'}
          data-testid="repeater-type"
        >
          <option value="">{t('inspector.repeaterNoType')}</option>
          {data.objectTypes.map((ty) => (
            <option key={ty.id} value={ty.id}>
              {ty.icon} {ty.name}
            </option>
          ))}
        </select>
      </label>
      <FormulaField
        label={t('inspector.repeaterFilter')}
        help={t('help.repeaterFilter')}
        value={p.filter}
        kind="expression"
        placeholder="nicht besitzt"
        onCommit={(filter) => set({ filter })}
        testId="repeater-filter"
      />
      <TextField
        label={t('inspector.repeaterSort')}
        help={t('help.repeaterSort')}
        value={p.sortBy}
        list="repeater-sort-fields"
        onCommit={(sortBy) => set({ sortBy: sortBy.trim() })}
        testId="repeater-sort"
      />
      <datalist id="repeater-sort-fields">
        {['name', ...(type?.fields.map((f) => f.name) ?? [])].map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {p.sortBy && (
        <label className="check">
          <input
            type="checkbox"
            checked={p.descending}
            onChange={() => set({ descending: !p.descending })}
          />
          {t('inspector.repeaterDescending')}
        </label>
      )}
      <NumberField
        label={t('inspector.repeaterColumns')}
        help={t('help.repeaterColumns')}
        value={p.columns}
        min={1}
        max={MAX_REPEATER_COLUMNS}
        onCommit={(columns) => set({ columns: Math.round(columns) })}
        testId="repeater-columns"
      />
      <NumberField
        label={t('inspector.repeaterGapX')}
        help={t('help.repeaterGap')}
        value={p.gapX}
        min={0}
        max={2000}
        suffix="px"
        onCommit={(gapX) => set({ gapX: Math.round(gapX) })}
      />
      <NumberField
        label={t('inspector.repeaterGapY')}
        value={p.gapY}
        min={0}
        max={2000}
        suffix="px"
        onCommit={(gapY) => set({ gapY: Math.round(gapY) })}
      />
      <NumberField
        label={t('inspector.repeaterMax')}
        help={t('help.repeaterMax')}
        value={p.maxItems}
        min={0}
        max={1000}
        onCommit={(maxItems) => set({ maxItems: Math.round(maxItems) })}
      />
      <p className="muted small-text" data-testid="repeater-count">
        {t('inspector.repeaterCount', { count })}
      </p>
      <p className="muted small-text">{t('inspector.repeaterHint')}</p>
    </>
  )
}
