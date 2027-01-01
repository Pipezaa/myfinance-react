import { useState } from 'react'
import { cn } from '@/lib/utils'

/** Shared state for clickable chart legends (click a legend item to hide/show that series). */
export function useSeriesVisibility() {
  const [hidden, setHidden] = useState<string[]>([])
  const isHidden = (key: string) => hidden.includes(key)
  const toggle = (entry: { value?: unknown; dataKey?: unknown; id?: unknown } | undefined) => {
    const key = String(entry?.value ?? entry?.dataKey ?? entry?.id ?? '')
    if (!key) return
    setHidden((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]))
  }
  return { hidden, isHidden, toggle }
}

interface LegendPayloadItem {
  value: string
  id: string
  type: 'square' | 'line' | 'circle'
  color: string
}

/** Legend payload that always lists every series (so hidden series can be toggled back). */
export function legendPayload(items: Array<{ value: string; label?: string; color: string; type?: 'square' | 'line' | 'circle' }>): LegendPayloadItem[] {
  return items.map((item) => ({
    value: item.value,
    id: item.value,
    type: item.type ?? 'square',
    color: item.color,
  }))
}

/** Strike-through + dim label for hidden series, pointer cursor for clickable legend. */
export function LegendToggleLabel({ label, hidden }: { label: string; hidden: boolean }) {
  return (
    <span
      className={cn(
        'cursor-pointer select-none transition-opacity',
        hidden && 'opacity-35 line-through'
      )}
    >
      {label}
    </span>
  )
}

export interface ClickableLegendItem {
  value: string
  label: string
  color: string
  type?: 'square' | 'line'
}

/** Custom clickable legend rendered inside Recharts `<Legend content={...} />`. */
export function ClickableLegend({
  items,
  isHidden,
  onToggle,
}: {
  items: ClickableLegendItem[]
  isHidden: (key: string) => boolean
  onToggle: (entry: { value: string }) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-2 pb-0.5 pt-1 text-[11px]">
      {items.map((item) => {
        const hidden = isHidden(item.value)
        return (
          <button
            key={item.value}
            type="button"
            aria-pressed={!hidden}
            title={hidden ? `แสดง ${item.label}` : `ซ่อน ${item.label}`}
            onClick={() => onToggle({ value: item.value })}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-medium transition-[opacity,background-color] hover:bg-ios-bg-secondary dark:hover:bg-gray-800',
              hidden ? 'opacity-40' : 'opacity-100'
            )}
          >
            {item.type === 'line' ? (
              <span
                className="h-[2px] w-4 rounded-full"
                style={{
                  backgroundImage: `repeating-linear-gradient(90deg, ${item.color} 0 4px, transparent 4px 7px)`,
                }}
              />
            ) : (
              <span
                className="h-2.5 w-2.5 rounded-[3px]"
                style={{ backgroundColor: item.color }}
              />
            )}
            <span className={cn('select-none text-ios-label-secondary', hidden && 'line-through')}>
              {item.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
