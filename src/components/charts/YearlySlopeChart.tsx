import { formatCompact } from '@/lib/format'
import type { Preferences } from '@/lib/types'

export interface SlopeRow {
  id: string
  name: string
  color: string
  previous: number
  current: number
}

/** Two-column slope chart comparing expense categories across two years. */
export function YearlySlopeChart({
  rows,
  previousYear,
  currentYear,
  preferences,
}: {
  rows: SlopeRow[]
  previousYear: number
  currentYear: number
  preferences: Pick<Preferences, 'currency'>
}) {
  const top = [...rows].sort((a, b) => Math.max(b.previous, b.current) - Math.max(a.previous, a.current)).slice(0, 7)
  const max = Math.max(1, ...top.flatMap((row) => [row.previous, row.current]))
  if (top.length === 0 || top.every((row) => row.previous === 0 && row.current === 0)) {
    return <p className="py-10 text-center text-sm text-ios-label-tertiary">ยังไม่มีข้อมูลรายจ่ายพอสำหรับเปรียบเทียบปีต่อปี</p>
  }
  const width = 560
  const height = 320
  const topPad = 22
  const bottomPad = 26
  const leftX = 126
  const rightX = width - 110
  const usable = height - topPad - bottomPad
  const y = (value: number) => topPad + usable - (value / max) * usable
  // Spread overlapping labels evenly so values crowded near the baseline stay readable.
  const spread = (positions: number[]): number[] => {
    const order = positions.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value)
    for (let i = 1; i < order.length; i += 1) {
      if (order[i].value - order[i - 1].value < 13) order[i].value = order[i - 1].value + 13
    }
    const overflow = (order[order.length - 1]?.value ?? 0) - (height - bottomPad)
    if (overflow > 0) order.forEach((item) => { item.value -= overflow })
    for (let i = order.length - 2; i >= 0; i -= 1) {
      if (order[i + 1].value - order[i].value < 13) order[i].value = order[i + 1].value - 13
    }
    const result = Array.from({ length: positions.length }, () => 0)
    order.forEach((item) => { result[item.index] = Math.max(topPad, item.value) })
    return result
  }
  const leftLabelY = spread(top.map((row) => y(row.previous)))
  const rightLabelY = spread(top.map((row) => y(row.current)))
  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto h-auto w-full min-w-[420px]" role="img" aria-label="กราฟเปรียบเทียบรายจ่ายปีต่อปี">
        <line x1={leftX} y1={topPad} x2={leftX} y2={height - bottomPad} stroke="var(--color-border)" strokeDasharray="3 4" />
        <line x1={rightX} y1={topPad} x2={rightX} y2={height - bottomPad} stroke="var(--color-border)" strokeDasharray="3 4" />
        <text x={leftX} y={height - 6} textAnchor="middle" fontSize={11} fill="var(--color-ios-label-tertiary)">{previousYear + 543}</text>
        <text x={rightX} y={height - 6} textAnchor="middle" fontSize={11} fill="var(--color-ios-label-tertiary)">{currentYear + 543}</text>
        {top.map((row, index) => {
          const up = row.current > row.previous
          const flat = row.current === row.previous
          return (
            <g key={row.id}>
              <line
                x1={leftX}
                y1={y(row.previous)}
                x2={rightX}
                y2={y(row.current)}
                stroke={row.color}
                strokeWidth={2.2}
                strokeLinecap="round"
                opacity={0.8}
              >
                <title>{`${row.name}: ${formatCompact(row.previous, preferences)} → ${formatCompact(row.current, preferences)}`}</title>
              </line>
              <circle cx={leftX} cy={y(row.previous)} r={4} fill={row.color} />
              <circle cx={rightX} cy={y(row.current)} r={4.5} fill={row.color} />
              <line x1={leftX - 4} y1={y(row.previous)} x2={leftX - 7} y2={leftLabelY[index]} stroke={row.color} strokeWidth={0.8} opacity={0.4} />
              <line x1={rightX + 4} y1={y(row.current)} x2={rightX + 7} y2={rightLabelY[index]} stroke={row.color} strokeWidth={0.8} opacity={0.4} />
              <text x={leftX - 10} y={leftLabelY[index] + 3.5} textAnchor="end" fontSize={10} fill="var(--color-ios-label-secondary)">
                {row.name.length > 12 ? `${row.name.slice(0, 12)}…` : row.name}
              </text>
              <text x={rightX + 10} y={rightLabelY[index] + 3.5} fontSize={10} fill={flat ? 'var(--color-ios-label-tertiary)' : up ? 'var(--color-ios-red)' : 'var(--color-ios-green)'} fontWeight={600}>
                {formatCompact(row.current, preferences)}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
