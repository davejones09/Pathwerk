import {
  barState,
  chartMax,
  fontStack,
  type BarProps,
  type ChartPoint,
  type ChartProps,
} from '@pathwerk/core'
import { registerElementRenderer, type ElementRendererProps } from './render'

/**
 * Etappe 6b: Balken-Anzeige und Diagramme. Gezeichnet in der Größe des Elements (Seiten-Pixel),
 * der Player skaliert die ganze Seite. Im Editor ohne Spielwerte: Beispieldaten.
 */

const SAMPLE: ChartPoint[] = [3, 5, 4, 7, 6, 8].map((value, i) => ({ label: `${i + 1}`, value }))

function BarRenderer({ element, context }: ElementRendererProps<BarProps>) {
  const p = element.props
  const env = context.env ?? context.previewEnv ?? null
  const s = barState(p, env)
  const { width, height } = element.frame
  const transition = p.animate && context.mode === 'play' ? 'all 400ms ease' : 'none'
  const text = s.text ? (
    <span
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        color: p.textColor,
        fontFamily: fontStack(p.fontFamily),
        fontSize: p.fontSize,
        fontWeight: 700,
        textShadow: '0 1px 3px rgba(0,0,0,0.6)',
        pointerEvents: 'none',
      }}
    >
      {s.text}
    </span>
  ) : null

  if (p.shape === 'ring') {
    const size = Math.min(width, height)
    const stroke = Math.min(p.ringWidth, size / 2 - 1)
    const r = (size - stroke) / 2
    const c = 2 * Math.PI * r
    return (
      <div
        style={{ position: 'relative', width: '100%', height: '100%' }}
        data-testid="game-bar"
        data-fraction={s.fraction.toFixed(3)}
      >
        <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
          <g transform={`translate(${width / 2} ${height / 2}) rotate(-90)`}>
            <circle r={r} fill="none" stroke={p.backColor} strokeWidth={stroke} />
            <circle
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - s.fraction)}
              style={{ transition }}
            />
          </g>
        </svg>
        {text}
      </div>
    )
  }

  const vertical = p.shape === 'vertical'
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: p.backColor,
        borderRadius: p.borderRadius,
        overflow: 'hidden',
      }}
      data-testid="game-bar"
      data-fraction={s.fraction.toFixed(3)}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: vertical ? '100%' : `${s.fraction * 100}%`,
          height: vertical ? `${s.fraction * 100}%` : '100%',
          background: s.color,
          borderRadius: p.borderRadius,
          transition,
        }}
      />
      {text}
    </div>
  )
}

function ChartRenderer({ element, context }: ElementRendererProps<ChartProps>) {
  const p = element.props
  const real = context.chartData?.(p) ?? null
  const points = real && real.length > 0 ? real : SAMPLE
  const sample = points === SAMPLE
  const env = context.env ?? context.previewEnv ?? null
  const max = chartMax(p, points, env)
  const { width, height } = element.frame
  const fs = p.fontSize
  const font = fontStack(p.fontFamily)
  const horizontal = p.kind === 'bars'
  const labelSpace = p.showLabels ? (horizontal ? Math.min(width * 0.35, fs * 8) : fs * 1.6) : 0
  const valueSpace = p.showValues ? fs * 1.4 : 0
  const pad = fs * 0.4
  // Zeichenfläche
  const x0 = pad + (horizontal ? labelSpace : 0)
  const y0 = pad + (horizontal ? 0 : valueSpace)
  const w = Math.max(1, width - x0 - pad - (horizontal ? valueSpace * 2 : 0))
  const h = Math.max(1, height - y0 - pad - (horizontal ? 0 : labelSpace))
  const fmt = (v: number): string => String(Math.round(v * 10) / 10)
  const n = points.length
  const grid = [0.25, 0.5, 0.75, 1]
  const text = (x: number, y: number, s: string, anchor: 'start' | 'middle' | 'end' = 'middle') => (
    <text x={x} y={y} fill={p.textColor} fontSize={fs} fontFamily={font} textAnchor={anchor}>
      {s}
    </text>
  )

  let marks: React.ReactNode
  if (p.kind === 'columns') {
    const slot = w / Math.max(1, n)
    const bw = slot * 0.7
    marks = points.map((pt, i) => {
      const bh = (Math.max(0, pt.value) / max) * h
      const x = x0 + i * slot + (slot - bw) / 2
      return (
        <g key={i}>
          <rect
            x={x}
            y={y0 + h - bh}
            width={bw}
            height={bh}
            rx={Math.min(6, bw / 4)}
            fill={p.color}
          />
          {p.showValues && text(x + bw / 2, y0 + h - bh - fs * 0.3, fmt(pt.value))}
          {p.showLabels && text(x + bw / 2, y0 + h + fs * 1.2, pt.label)}
        </g>
      )
    })
  } else if (horizontal) {
    const slot = h / Math.max(1, n)
    const bh = slot * 0.7
    marks = points.map((pt, i) => {
      const bw = (Math.max(0, pt.value) / max) * w
      const y = y0 + i * slot + (slot - bh) / 2
      return (
        <g key={i}>
          <rect x={x0} y={y} width={bw} height={bh} rx={Math.min(6, bh / 4)} fill={p.color} />
          {p.showLabels && text(x0 - fs * 0.4, y + bh / 2 + fs * 0.35, pt.label, 'end')}
          {p.showValues && text(x0 + bw + fs * 0.3, y + bh / 2 + fs * 0.35, fmt(pt.value), 'start')}
        </g>
      )
    })
  } else {
    const step = n > 1 ? w / (n - 1) : 0
    const xy = points.map((pt, i) => ({
      x: x0 + (n > 1 ? i * step : w / 2),
      y: y0 + h - (Math.max(0, pt.value) / max) * h,
      pt,
    }))
    const dot = Math.max(3, fs * 0.22)
    marks = (
      <g>
        <polyline
          points={xy.map((q) => `${q.x},${q.y}`).join(' ')}
          fill="none"
          stroke={p.color}
          strokeWidth={Math.max(2, fs * 0.15)}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {xy.map((q, i) => (
          <circle key={i} cx={q.x} cy={q.y} r={dot} fill={p.color} />
        ))}
        {p.showValues &&
          n > 0 &&
          text(xy[n - 1]!.x, xy[n - 1]!.y - fs * 0.6, fmt(xy[n - 1]!.pt.value), 'end')}
        {p.showLabels && n > 0 && text(xy[0]!.x, y0 + h + fs * 1.2, xy[0]!.pt.label, 'start')}
        {p.showLabels && n > 1 && text(xy[n - 1]!.x, y0 + h + fs * 1.2, xy[n - 1]!.pt.label, 'end')}
      </g>
    )
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        opacity: sample && context.mode !== 'play' ? 0.75 : 1,
      }}
      data-testid="game-chart"
      data-points={sample ? 0 : n}
    >
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {grid.map((g) =>
          horizontal ? (
            <line
              key={g}
              x1={x0 + w * g}
              x2={x0 + w * g}
              y1={y0}
              y2={y0 + h}
              stroke={p.gridColor}
            />
          ) : (
            <line
              key={g}
              x1={x0}
              x2={x0 + w}
              y1={y0 + h * (1 - g)}
              y2={y0 + h * (1 - g)}
              stroke={p.gridColor}
            />
          ),
        )}
        {horizontal ? (
          <line x1={x0} x2={x0} y1={y0} y2={y0 + h} stroke={p.gridColor} strokeWidth={2} />
        ) : (
          <line x1={x0} x2={x0 + w} y1={y0 + h} y2={y0 + h} stroke={p.gridColor} strokeWidth={2} />
        )}
        {marks}
      </svg>
    </div>
  )
}

registerElementRenderer('bar', BarRenderer)
registerElementRenderer('chart', ChartRenderer)
