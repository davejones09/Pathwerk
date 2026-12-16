import {
  BUILTIN_FONTS,
  createChartRow,
  fontStack,
  type BarLabel,
  type BarProps,
  type BarShape,
  type ChartKind,
  type ChartProps,
  type ChartRow,
  type ChartSource,
  type ElementChange,
  type HistoryMode,
  type Id,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { useProject } from '../store/project'
import { ColorField, NumberField, Row, TextField, Toggles } from './Fields'
import { FormulaField } from './FormulaField'
import { FieldLabel } from './Help'

type Update = (change: ElementChange, labelKey?: string) => void

/** Schrift-Auswahl (wie bei Texten) */
function FontSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation()
  return (
    <label className="field">
      <FieldLabel text={t('inspector.font')} help={t('help.font')} />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ fontFamily: fontStack(value) }}
      >
        {BUILTIN_FONTS.map((f) => (
          <option key={f.family} value={f.family} style={{ fontFamily: fontStack(f.family) }}>
            {f.family}
          </option>
        ))}
      </select>
    </label>
  )
}

/** Etappe 6b: Balken-Anzeige (Lebenspunkte, Ausdauer, Ruf …) */
export function BarFields({ props: p, update }: { props: BarProps; update: Update }) {
  const { t } = useTranslation()
  const set = (change: Partial<BarProps>): void => update({ props: change }, 'commands.formatBar')
  return (
    <>
      <FormulaField
        label={t('bar.value')}
        help={t('help.barValue')}
        value={p.value}
        kind="expression"
        placeholder={t('bar.valuePlaceholder')}
        onCommit={(value) => set({ value })}
        testId="bar-value"
      />
      <FormulaField
        label={t('bar.max')}
        help={t('help.barMax')}
        value={p.max}
        kind="expression"
        placeholder="100"
        onCommit={(max) => set({ max })}
        testId="bar-max"
      />
      <Toggles<BarShape>
        label={t('bar.shape')}
        help={t('help.barShape')}
        options={(['horizontal', 'vertical', 'ring'] as const).map((v) => ({
          value: v,
          label: t(`bar.shape_${v}`),
        }))}
        value={p.shape}
        onChange={(shape) => set({ shape })}
      />
      <ColorField
        label={t('bar.fillColor')}
        value={p.fillColor}
        onCommit={(fillColor) => set({ fillColor })}
      />
      <ColorField
        label={t('bar.backColor')}
        value={p.backColor}
        alpha
        onCommit={(backColor) => set({ backColor })}
      />
      <FieldLabel text={t('bar.colorSteps')} help={t('help.barColorSteps')} />
      <Row>
        <NumberField
          label={t('bar.midBelow')}
          value={p.midBelow}
          min={0}
          suffix="%"
          onCommit={(midBelow) => set({ midBelow: Math.max(0, Math.min(100, midBelow)) })}
        />
        <NumberField
          label={t('bar.lowBelow')}
          value={p.lowBelow}
          min={0}
          suffix="%"
          onCommit={(lowBelow) => set({ lowBelow: Math.max(0, Math.min(100, lowBelow)) })}
        />
      </Row>
      {p.midBelow > 0 && (
        <ColorField
          label={t('bar.midColor')}
          value={p.midColor}
          onCommit={(midColor) => set({ midColor })}
        />
      )}
      {p.lowBelow > 0 && (
        <ColorField
          label={t('bar.lowColor')}
          value={p.lowColor}
          onCommit={(lowColor) => set({ lowColor })}
        />
      )}
      {p.shape === 'ring' ? (
        <NumberField
          label={t('bar.ringWidth')}
          value={p.ringWidth}
          min={2}
          suffix="px"
          onCommit={(ringWidth) => set({ ringWidth })}
        />
      ) : (
        <NumberField
          label={t('inspector.radius')}
          value={p.borderRadius}
          min={0}
          suffix="px"
          onCommit={(borderRadius) => set({ borderRadius })}
        />
      )}
      <label className="field">
        <FieldLabel text={t('bar.label')} help={t('help.barLabel')} />
        <select
          value={p.label}
          onChange={(e) => set({ label: e.target.value as BarLabel })}
          data-testid="bar-label"
        >
          {(['none', 'value', 'valueMax', 'percent'] as const).map((v) => (
            <option key={v} value={v}>
              {t(`bar.label_${v}`)}
            </option>
          ))}
        </select>
      </label>
      {p.label !== 'none' && (
        <>
          <ColorField
            label={t('inspector.color')}
            value={p.textColor}
            onCommit={(textColor) => set({ textColor })}
          />
          <Row>
            <NumberField
              label={t('inspector.fontSize')}
              value={p.fontSize}
              min={8}
              suffix="px"
              onCommit={(fontSize) => set({ fontSize })}
            />
          </Row>
          <FontSelect value={p.fontFamily} onChange={(fontFamily) => set({ fontFamily })} />
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={p.animate} onChange={() => set({ animate: !p.animate })} />
        {t('bar.animate')}
      </label>
    </>
  )
}

/** Etappe 6b: Diagramm aus Objekten, eigenen Werten oder einem Verlauf */
export function ChartFields({ props: p, update }: { props: ChartProps; update: Update }) {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const language = useProject((s) => s.project?.mainLanguage ?? 'de')
  if (!data) return null
  const set = (change: Partial<ChartProps>): void =>
    update({ props: change }, 'commands.formatChart')
  const setRow = (i: number, row: Partial<ChartRow>): void =>
    set({ rows: p.rows.map((r, j) => (j === i ? { ...r, ...row } : r)) })
  return (
    <>
      <Toggles<ChartKind>
        label={t('chart.kind')}
        help={t('help.chartKind')}
        options={(['columns', 'bars', 'line'] as const).map((v) => ({
          value: v,
          label: t(`chart.kind_${v}`),
        }))}
        value={p.kind}
        onChange={(kind) => set({ kind })}
      />
      <label className="field">
        <FieldLabel text={t('chart.source')} help={t('help.chartSource')} />
        <select
          value={p.source}
          onChange={(e) => set({ source: e.target.value as ChartSource })}
          data-testid="chart-source"
        >
          {(['values', 'objects', 'history'] as const).map((v) => (
            <option key={v} value={v}>
              {t(`chart.source_${v}`)}
            </option>
          ))}
        </select>
      </label>

      {p.source === 'values' && (
        <div className="node-cases">
          <FieldLabel text={t('chart.rows')} help={t('help.chartRows')} />
          {p.rows.length === 0 && <small className="muted">{t('chart.noRows')}</small>}
          {p.rows.map((row, i) => (
            <div key={row.id} className="node-case" data-testid="chart-row">
              <div className="node-case-head">
                <strong>{i + 1}.</strong>
                <span className="spacer" />
                <button
                  type="button"
                  className="icon-button small"
                  title={t('nodes.caseRemove')}
                  onClick={() => set({ rows: p.rows.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </div>
              <TextField
                label={t('chart.rowLabel')}
                value={row.label[language] ?? ''}
                placeholder={t('chart.rowLabelPlaceholder')}
                onCommit={(v) => setRow(i, { label: { ...row.label, [language]: v } })}
                testId={`chart-row-label-${i}`}
              />
              <FormulaField
                label={t('chart.rowFormula')}
                value={row.formula}
                kind="expression"
                placeholder={t('chart.rowFormulaPlaceholder')}
                onCommit={(formula) => setRow(i, { formula })}
                testId={`chart-row-formula-${i}`}
              />
            </div>
          ))}
          <button
            type="button"
            className="btn small"
            onClick={() => set({ rows: [...p.rows, createChartRow(p.rows.length + 1)] })}
            data-testid="chart-row-add"
          >
            + {t('chart.rowAdd')}
          </button>
        </div>
      )}

      {p.source === 'objects' && (
        <>
          <label className="field">
            <FieldLabel text={t('inspector.repeaterType')} help={t('help.chartType')} />
            <select
              value={p.typeId ?? ''}
              onChange={(e) => set({ typeId: (e.target.value || null) as Id | null })}
              className={p.typeId ? '' : 'needs-target'}
              data-testid="chart-type"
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
            label={t('chart.field')}
            help={t('help.chartField')}
            value={p.field}
            kind="expression"
            placeholder={t('chart.fieldPlaceholder')}
            onCommit={(field) => set({ field })}
            testId="chart-field"
          />
          <FormulaField
            label={t('inspector.repeaterFilter')}
            help={t('help.repeaterFilter')}
            value={p.filter}
            kind="expression"
            placeholder={t('chart.filterPlaceholder')}
            onCommit={(filter) => set({ filter })}
          />
          <TextField
            label={t('inspector.repeaterSort')}
            help={t('help.repeaterSort')}
            value={p.sortBy}
            placeholder="foto"
            onCommit={(sortBy) => set({ sortBy: sortBy.trim() })}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={p.descending}
              onChange={() => set({ descending: !p.descending })}
            />
            {t('inspector.repeaterDescending')}
          </label>
          <NumberField
            label={t('inspector.repeaterMax')}
            help={t('help.repeaterMax')}
            value={p.maxItems}
            min={0}
            onCommit={(maxItems) => set({ maxItems: Math.max(0, Math.round(maxItems)) })}
          />
        </>
      )}

      {p.source === 'history' && (
        <>
          <FormulaField
            label={t('chart.history')}
            help={t('help.chartHistory')}
            value={p.history}
            kind="expression"
            placeholder="geld"
            onCommit={(history) => set({ history: history.trim() })}
            testId="chart-history"
          />
          <Toggles<HistoryMode>
            label={t('chart.record')}
            help={t('help.chartRecord')}
            options={(['day', 'change'] as const).map((v) => ({
              value: v,
              label: t(`chart.record_${v}`),
            }))}
            value={p.record}
            onChange={(record) => set({ record })}
          />
          <NumberField
            label={t('chart.points')}
            help={t('help.chartPoints')}
            value={p.points}
            min={0}
            onCommit={(points) => set({ points: Math.max(0, Math.round(points)) })}
          />
        </>
      )}

      <FormulaField
        label={t('chart.max')}
        help={t('help.chartMax')}
        value={p.max}
        kind="expression"
        placeholder={t('chart.maxAuto')}
        onCommit={(max) => set({ max })}
      />
      <ColorField label={t('chart.color')} value={p.color} onCommit={(color) => set({ color })} />
      <ColorField
        label={t('chart.gridColor')}
        value={p.gridColor}
        alpha
        onCommit={(gridColor) => set({ gridColor })}
      />
      <ColorField
        label={t('inspector.color')}
        value={p.textColor}
        onCommit={(textColor) => set({ textColor })}
      />
      <Row>
        <NumberField
          label={t('inspector.fontSize')}
          value={p.fontSize}
          min={8}
          suffix="px"
          onCommit={(fontSize) => set({ fontSize })}
        />
      </Row>
      <FontSelect value={p.fontFamily} onChange={(fontFamily) => set({ fontFamily })} />
      <label className="check">
        <input
          type="checkbox"
          checked={p.showValues}
          onChange={() => set({ showValues: !p.showValues })}
        />
        {t('chart.showValues')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={p.showLabels}
          onChange={() => set({ showLabels: !p.showLabels })}
        />
        {t('chart.showLabels')}
      </label>
    </>
  )
}
