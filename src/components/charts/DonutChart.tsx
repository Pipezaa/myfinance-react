import { useId, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CachedImage } from '@/components/common/CachedImage'
import { formatMoney } from '@/lib/format'
import { DEFAULT_CATEGORY_ICONS, type Category, type Preferences } from '@/lib/types'

export interface DonutSlice {
  id: string
  name: string
  value: number
  color: string
  category?: Category
  /** Optional explicit master image (falls back to category.image) */
  image?: string
  /** Optional emoji fallback icon */
  icon?: string
  note?: string
}

interface DonutChartProps {
  data: DonutSlice[]
  preferences: Pick<Preferences, 'currency'>
  centerLabel?: string
  centerValue?: string
  onSelect?: (slice: DonutSlice) => void
  height?: number
  legendColumns?: 1 | 2
  /** Wrap the legend list in a collapsed disclosure (reduces page length). */
  collapsibleLegend?: boolean
  /** Label for the collapsible legend summary (defaults to หมวด). */
  legendLabel?: string
}

function sliceImage(slice: DonutSlice): string | undefined {
  return slice.image || slice.category?.image
}

function sliceIcon(slice: DonutSlice): string {
  return (
    slice.icon ||
    slice.category?.icon ||
    DEFAULT_CATEGORY_ICONS[slice.category?.name ?? ''] ||
    '📦'
  )
}

export function DonutChart({
  data,
  preferences,
  centerLabel,
  centerValue,
  onSelect,
  height = 224,
  legendColumns = 2,
  collapsibleLegend = true,
  legendLabel = 'หมวด',
}: DonutChartProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [hovered, setHovered] = useState<number | null>(null)
  const [legendOpen, setLegendOpen] = useState(!collapsibleLegend)

  const validData = useMemo(() => data.filter((item) => Number(item.value) > 0), [data])
  const total = validData.reduce((sum, item) => sum + item.value, 0)

  const arcs = useMemo(() => {
    if (total <= 0) return []
    const cx = 100
    const cy = 100
    const radius = 78
    const circumference = 2 * Math.PI * radius
    const gap = validData.length > 1 ? 2.2 : 0
    let cumulative = 0
    return validData.map((item, index) => {
      const fraction = item.value / total
      const start = cumulative
      cumulative += fraction
      const midAngle = (start + fraction / 2) * 360 - 90
      const rad = (midAngle * Math.PI) / 180
      const arcLength = Math.max(0.1, fraction * circumference - gap)
      return {
        item,
        index,
        fraction,
        percent: fraction * 100,
        arcLength,
        dashOffset: -start * circumference,
        x: cx + radius * Math.cos(rad),
        y: cy + radius * Math.sin(rad),
        circumference,
        cx,
        cy,
        radius,
        image: sliceImage(item),
        icon: sliceIcon(item),
      }
    })
  }, [validData, total])

  if (data.length === 0 || total <= 0) {
    return (
      <div
        className="flex items-center justify-center rounded-ios bg-ios-bg-secondary text-sm text-ios-label-tertiary dark:bg-gray-900"
        style={{ height }}
      >
        ยังไม่มีข้อมูลสำหรับแสดงกราฟ
      </div>
    )
  }

  const hoveredArc = hovered !== null ? arcs[hovered] : undefined
  const radius = 78
  const strokeWidth = 30
  const iconRadius = 12.5

  return (
    <div className="flex flex-col gap-4">
      <div
        className="relative mx-auto w-full"
        style={{ height }}
        onMouseLeave={() => setHovered(null)}
      >
        <svg
          key={validData.map((item) => item.id).join('|')}
          viewBox="0 0 200 200"
          preserveAspectRatio="xMidYMid meet"
          className="donut-enter ios-donut-svg h-full w-full overflow-visible"
          role="img"
          aria-label={centerLabel ?? 'กราฟสัดส่วน'}
        >
          <defs>
            {arcs.map((arc) =>
              arc.image ? (
                <clipPath key={`clip-${arc.item.id}-${arc.index}`} id={`${uid}-clip-${arc.index}`}>
                  <rect
                    x={-iconRadius}
                    y={-iconRadius}
                    width={iconRadius * 2}
                    height={iconRadius * 2}
                    rx={iconRadius * 0.35}
                  />
                </clipPath>
              ) : null
            )}
          </defs>

          <g className="ios-donut-arcs" transform={`rotate(-90 100 100)`}>
            {arcs.map((arc) => (
              <circle
                key={`arc-${arc.item.id}-${arc.index}`}
                cx={arc.cx}
                cy={arc.cy}
                r={radius}
                fill="none"
                stroke={arc.item.color}
                strokeWidth={hovered === arc.index ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${arc.arcLength} ${Math.max(0, arc.circumference - arc.arcLength)}`}
                strokeDashoffset={arc.dashOffset}
                opacity={hovered === null || hovered === arc.index ? 1 : 0.42}
                className={cn(
                  'donut-arc',
                  hovered === arc.index && 'is-hovered',
                  onSelect && 'cursor-pointer'
                )}
                onMouseEnter={() => setHovered(arc.index)}
                onClick={() => onSelect?.(arc.item)}
              >
                <title>
                  {`${arc.item.name}: ${formatMoney(arc.item.value, preferences)} (${arc.percent.toFixed(1)}%)`}
                </title>
              </circle>
            ))}
          </g>

          {/* Master images / icons on slices (like the original Apex/ECharts donut) */}
          {arcs.map((arc) => {
            const showOnSlice = arc.fraction >= 0.045 || hovered === arc.index
            if (!showOnSlice) return null
            return (
              <g
                key={`icon-${arc.item.id}-${arc.index}`}
                transform={`translate(${arc.x} ${arc.y})`}
                className={cn(onSelect && 'cursor-pointer')}
                onMouseEnter={() => setHovered(arc.index)}
                onClick={() => onSelect?.(arc.item)}
              >
                {arc.image ? (
                  <image
                    href={arc.image}
                    x={-iconRadius}
                    y={-iconRadius}
                    width={iconRadius * 2}
                    height={iconRadius * 2}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath={`url(#${uid}-clip-${arc.index})`}
                  />
                ) : (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="13"
                    opacity={hovered === null || hovered === arc.index ? 1 : 0.7}
                  >
                    {arc.icon}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        {/* Center: summary or hovered slice details with master image */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {hoveredArc ? (
            <div
              key={`hover-${hoveredArc.item.id}`}
              className="donut-center-pop flex flex-col items-center justify-center gap-0.5 px-1 text-center"
              style={{ maxWidth: Math.min(height * 0.56, 168) }}
            >
              {hoveredArc.image ? (
                <CachedImage
                  src={hoveredArc.image}
                  alt=""
                  className="h-5 w-5 rounded-md object-contain"
                />
              ) : (
                <span className="text-sm leading-none">{hoveredArc.icon}</span>
              )}
              <span className="max-w-full truncate text-[10px] font-medium text-ios-label-secondary">
                {hoveredArc.item.name}
              </span>
              <span className="text-xs font-bold text-ios-label-primary">
                {formatMoney(hoveredArc.item.value, preferences)}
              </span>
              <span className="text-[10px] leading-none text-ios-label-tertiary">
                {hoveredArc.percent.toFixed(1)}%
              </span>
            </div>
          ) : (
            <div className="donut-center-pop flex flex-col items-center justify-center px-1 text-center">
              <span className="text-[10px] text-ios-label-tertiary">{centerLabel ?? 'รวม'}</span>
              <span className="text-base font-bold text-ios-label-primary sm:text-lg">
                {centerValue ?? formatMoney(total, preferences)}
              </span>
            </div>
          )}
        </div>
      </div>

      {collapsibleLegend && (
        <button
          type="button"
          onClick={() => setLegendOpen((prev) => !prev)}
          aria-expanded={legendOpen}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-ios-gray-5 px-2.5 py-1.5 text-xs font-medium text-ios-label-secondary transition-colors hover:bg-ios-bg-secondary dark:border-gray-800 dark:hover:bg-gray-900"
        >
          <span>รายละเอียด{legendLabel} ({data.length})</span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform', legendOpen && 'rotate-180')}
          />
        </button>
      )}

      <ul
        className={cn(
          legendColumns === 1
            ? 'grid grid-cols-1 gap-1.5'
            : 'grid grid-cols-1 gap-1.5 sm:grid-cols-2',
          collapsibleLegend && !legendOpen && 'hidden'
        )}
      >
        {data.map((item) => {
          const image = sliceImage(item)
          const icon = sliceIcon(item)
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelect?.(item)}
                disabled={!onSelect}
                onMouseEnter={() => {
                  const index = arcs.findIndex((arc) => arc.item.id === item.id)
                  if (index >= 0) setHovered(index)
                }}
                onMouseLeave={() => setHovered(null)}
                className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm transition-colors enabled:hover:bg-ios-bg-secondary disabled:cursor-default dark:enabled:hover:bg-gray-900"
              >
                {image ? (
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-transparent">
                    <CachedImage src={image} alt={item.name} className="h-full w-full object-contain" loading="lazy" />
                  </span>
                ) : (
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm"
                    style={{ backgroundColor: `${item.color}1a` }}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-ios-label-secondary">
                  {item.name}
                  {item.note && (
                    <span className="block truncate text-[10px] text-ios-label-tertiary">{item.note}</span>
                  )}
                </span>
                <span className="shrink-0 font-medium text-ios-label-primary">
                  {formatMoney(item.value, preferences)}
                </span>
                <span className="w-9 shrink-0 text-right text-xs text-ios-label-tertiary">
                  {total > 0 ? `${Math.round((item.value / total) * 100)}%` : '0%'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
