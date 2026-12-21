import { cn } from '@/lib/utils'
import { formatCompact, formatMoney } from '@/lib/format'
import type { Preferences } from '@/lib/types'

export interface WaterfallStep {
  label: string
  /** Optional shorter label for narrow screens. */
  shortLabel?: string
  value: number
  /** `total` bars start at zero (opening/closing balance), `change` bars stack. */
  kind: 'total' | 'change'
  detail?: string
}

interface WaterfallChartProps {
  steps: WaterfallStep[]
  preferences: Pick<Preferences, 'currency'>
  height?: number
}

interface WaterfallBar extends WaterfallStep {
  start: number
  end: number
}

const TOTAL_COLOR = '#007aff'

function barColor(bar: WaterfallBar): string {
  if (bar.kind === 'total') return TOTAL_COLOR
  return bar.value >= 0 ? '#34c759' : '#ff3b30'
}

function buildBars(steps: WaterfallStep[]): WaterfallBar[] {
  let cumulative = 0
  return steps.map((step) => {
    if (step.kind === 'total') {
      cumulative = step.value
      return { ...step, start: 0, end: step.value }
    }
    const start = cumulative
    cumulative += step.value
    return { ...step, start, end: cumulative }
  })
}

/**
 * Compact waterfall chart (range bars) matching the original Reports cash-flow chart.
 * Built with plain divs so it always fits the card width on mobile and desktop.
 */
export function WaterfallChart({ steps, preferences, height = 320 }: WaterfallChartProps) {
  if (steps.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-ios bg-ios-bg-secondary text-sm text-ios-label-tertiary dark:bg-gray-900"
        style={{ height }}
      >
        ยังไม่มีข้อมูลสำหรับแสดงกราฟ
      </div>
    )
  }

  const bars: WaterfallBar[] = buildBars(steps)

  const values = bars.flatMap((bar) => [bar.start, bar.end])
  const rawMin = Math.min(0, ...values)
  const rawMax = Math.max(0, ...values)
  const span = rawMax - rawMin || Math.max(1, Math.abs(rawMax))
  const min = rawMin < 0 ? rawMin - span * 0.08 : 0
  const max = rawMax + span * 0.08
  const total = max - min
  const scale = (value: number) => ((value - min) / total) * 100

  const tickCount = 4
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => {
    const ratio = index / tickCount
    return { ratio, value: min + total * ratio }
  })

  return (
    <div className="w-full">
      <div className="relative" style={{ height }}>
        {/* Grid + y-axis labels */}
        <div className="pointer-events-none absolute inset-y-0 left-10 right-0 sm:left-14">
          {ticks.map((tick) => (
            <div
              key={tick.ratio}
              className="absolute inset-x-0 border-t border-dashed border-ios-gray-4/70 dark:border-gray-800"
              style={{ bottom: `${tick.ratio * 100}%` }}
            >
              <span className="absolute right-full top-0 mr-1.5 -translate-y-1/2 whitespace-nowrap text-[9px] text-ios-label-tertiary sm:text-[10px]">
                {formatCompact(tick.value, preferences)}
              </span>
            </div>
          ))}
          {rawMin < 0 && (
            <div
              className="absolute inset-x-0 border-t border-ios-gray-4 dark:border-gray-700"
              style={{ bottom: `${scale(0)}%` }}
            />
          )}
        </div>

        {/* Bars */}
        <div className="absolute inset-y-0 left-10 right-0 flex items-stretch gap-1 sm:left-14 sm:gap-2">
          {bars.map((bar, index) => {
            const bottom = Math.min(scale(bar.start), scale(bar.end))
            const top = Math.max(scale(bar.start), scale(bar.end))
            const barHeight = Math.max(0.8, top - bottom)
            const color = barColor(bar)
            const signedChange =
              bar.kind === 'change'
                ? `${bar.value >= 0 ? '+' : '-'}${formatMoney(Math.abs(bar.value), preferences)}`
                : formatMoney(bar.value, preferences)
            // Full amounts overlap on a phone; show compact values there.
            const compactChange =
              bar.kind === 'change'
                ? `${bar.value >= 0 ? '+' : '-'}${formatCompact(Math.abs(bar.value), preferences)}`
                : formatCompact(bar.value, preferences)
            return (
              <div key={`${bar.label}-${index}`} className="relative min-w-0 flex-1">
                <div
                  className="waterfall-bar absolute inset-x-[12%] rounded-md transition-[height,bottom] duration-500 sm:inset-x-[18%]"
                  style={{
                    bottom: `${bottom}%`,
                    height: `${barHeight}%`,
                    backgroundColor: color,
                    animationDelay: `${index * 55}ms`,
                  }}
                  title={`${bar.label}: ${signedChange}${bar.detail ? ` (${bar.detail})` : ''}`}
                />
                <span
                  className={cn(
                    'absolute inset-x-0 -translate-y-full break-words pb-0.5 text-center text-[8px] font-semibold leading-tight sm:text-[10px]'
                  )}
                  style={{ bottom: `${Math.min(94, top + 1)}%`, color }}
                >
                  <span className="hidden sm:inline">{signedChange}</span>
                  <span className="sm:hidden">{compactChange}</span>
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* X-axis labels */}
      <div className="mt-1 flex gap-1 pl-10 sm:gap-2 sm:pl-14">
        {bars.map((bar, index) => (
          <div
            key={`label-${bar.label}-${index}`}
            className="min-w-0 flex-1 text-center text-[9px] leading-tight text-ios-label-tertiary sm:text-[11px]"
            title={bar.label}
          >
            <span className="hidden sm:inline">{bar.label}</span>
            <span className="sm:hidden">{bar.shortLabel ?? bar.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
