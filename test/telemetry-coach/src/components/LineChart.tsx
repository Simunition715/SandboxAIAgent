import { useMemo, useRef, useState, type PointerEvent } from 'react'
import './LineChart.css'

export interface ChartSeries {
  id: string
  label: string
  color: string
  points: [number, number][]
}

interface LineChartProps {
  series: ChartSeries[]
  xDomain: [number, number]
  yDomain?: [number, number]
  xTickFormat?: (v: number) => string
  yTickFormat?: (v: number) => string
  yLabel?: string
  height?: number
}

const PAD = { top: 12, right: 16, bottom: 26, left: 44 }
const WIDTH = 640
const Y_TICK_COUNT = 4
const X_TICK_COUNT = 5

function nearestPoint(points: [number, number][], x: number): [number, number] | null {
  if (points.length === 0) return null
  let best = points[0]
  let bestDist = Math.abs(points[0][0] - x)
  for (const p of points) {
    const d = Math.abs(p[0] - x)
    if (d < bestDist) {
      best = p
      bestDist = d
    }
  }
  return best
}

export function LineChart({
  series,
  xDomain,
  yDomain,
  xTickFormat = (v) => v.toFixed(0),
  yTickFormat = (v) => v.toFixed(0),
  yLabel,
  height = 200,
}: LineChartProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hoverX, setHoverX] = useState<number | null>(null)

  const [xMin, xMax] = xDomain
  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = height - PAD.top - PAD.bottom

  const [yMin, yMax] = useMemo<[number, number]>(() => {
    if (yDomain) return yDomain
    let lo = Infinity
    let hi = -Infinity
    for (const s of series) {
      for (const [, y] of s.points) {
        if (y < lo) lo = y
        if (y > hi) hi = y
      }
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1]
    if (lo === hi) return [lo - 1, hi + 1]
    const pad = (hi - lo) * 0.08
    return [lo - pad, hi + pad]
  }, [series, yDomain])

  const xScale = useMemo(
    () => (x: number) => PAD.left + ((x - xMin) / (xMax - xMin || 1)) * plotW,
    [xMin, xMax, plotW],
  )
  const yScale = useMemo(
    () => (y: number) => PAD.top + plotH - ((y - yMin) / (yMax - yMin || 1)) * plotH,
    [yMin, yMax, plotH],
  )

  const paths = useMemo(
    () =>
      series.map((s) => ({
        id: s.id,
        color: s.color,
        d: s.points
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${xScale(p[0]).toFixed(2)},${yScale(p[1]).toFixed(2)}`)
          .join(' '),
      })),
    [series, xScale, yScale],
  )

  const yTicks = useMemo(
    () => Array.from({ length: Y_TICK_COUNT + 1 }, (_, i) => yMin + ((yMax - yMin) * i) / Y_TICK_COUNT),
    [yMin, yMax],
  )
  const xTicks = useMemo(
    () => Array.from({ length: X_TICK_COUNT + 1 }, (_, i) => xMin + ((xMax - xMin) * i) / X_TICK_COUNT),
    [xMin, xMax],
  )

  function handleMove(e: PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * WIDTH
    const x = xMin + ((px - PAD.left) / plotW) * (xMax - xMin)
    if (x < xMin || x > xMax) {
      setHoverX(null)
      return
    }
    setHoverX(x)
  }

  const hoverPoints =
    hoverX === null ? null : series.map((s) => ({ series: s, point: nearestPoint(s.points, hoverX) }))

  return (
    <div className="line-chart">
      {yLabel && <div className="line-chart__ylabel">{yLabel}</div>}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="line-chart__svg"
        onPointerMove={handleMove}
        onPointerLeave={() => setHoverX(null)}
        role="img"
        aria-label={yLabel ?? 'telemetry chart'}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={yScale(t)} y2={yScale(t)} className="line-chart__grid" />
            <text x={PAD.left - 8} y={yScale(t)} className="line-chart__tick line-chart__tick--y">
              {yTickFormat(t)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={xScale(t)} y={height - PAD.bottom + 18} className="line-chart__tick line-chart__tick--x">
            {xTickFormat(t)}
          </text>
        ))}
        <line
          x1={PAD.left}
          x2={WIDTH - PAD.right}
          y1={height - PAD.bottom}
          y2={height - PAD.bottom}
          className="line-chart__axis"
        />
        {paths.map((p) => (
          <path key={p.id} d={p.d} fill="none" stroke={p.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {hoverX !== null && (
          <line
            x1={xScale(hoverX)}
            x2={xScale(hoverX)}
            y1={PAD.top}
            y2={height - PAD.bottom}
            className="line-chart__crosshair"
          />
        )}
        {hoverPoints?.map(
          ({ series: s, point }) =>
            point && (
              <circle
                key={s.id}
                cx={xScale(point[0])}
                cy={yScale(point[1])}
                r={4}
                fill={s.color}
                className="line-chart__dot"
              />
            ),
        )}
      </svg>
      {hoverPoints && (
        <div className="line-chart__tooltip">
          {hoverPoints.map(
            ({ series: s, point }) =>
              point && (
                <div key={s.id} className="line-chart__tooltip-row">
                  <span className="line-chart__swatch" style={{ background: s.color }} />
                  <span className="line-chart__tooltip-label">{s.label}</span>
                  <span className="line-chart__tooltip-value">{yTickFormat(point[1])}</span>
                </div>
              ),
          )}
        </div>
      )}
    </div>
  )
}
