import { formatMoney } from '@/lib/format'
import { imageDisplayUrl } from '@/components/common/AttachmentThumb'
import type { DonutSlice } from '@/components/charts/DonutChart'
import type { Preferences } from '@/lib/types'

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Simple slice-and-dice treemap: alternating splits keep sizes readable without a lib. */
function layoutTreemap(values: number[], width: number, height: number): Rect[] {
  const rects: Rect[] = []
  const recurse = (indices: number[], x: number, y: number, w: number, h: number, horizontal: boolean) => {
    if (indices.length === 0) return
    if (indices.length === 1) {
      rects[indices[0]] = { x, y, w, h }
      return
    }
    const total = indices.reduce((sum, index) => sum + values[index], 0) || 1
    const half = total / 2
    let acc = 0
    let split = 1
    for (let i = 0; i < indices.length - 1; i += 1) {
      acc += values[indices[i]]
      split = i + 1
      if (acc >= half) break
    }
    const first = indices.slice(0, split)
    const second = indices.slice(split)
    const firstTotal = first.reduce((sum, index) => sum + values[index], 0)
    const ratio = firstTotal / total
    if (horizontal) {
      recurse(first, x, y, w * ratio, h, !horizontal)
      recurse(second, x + w * ratio, y, w * (1 - ratio), h, !horizontal)
    } else {
      recurse(first, x, y, w, h * ratio, !horizontal)
      recurse(second, x, y + h * ratio, w, h * (1 - ratio), !horizontal)
    }
  }
  recurse(
    values.map((_, index) => index),
    0,
    0,
    width,
    height,
    width >= height
  )
  return rects
}

export function ExpenseTreemap({
  data,
  preferences,
  onSelect,
}: {
  data: DonutSlice[]
  preferences: Pick<Preferences, 'currency'>
  onSelect?: (slice: DonutSlice) => void
}) {
  const sorted = [...data].filter((item) => item.value > 0).sort((a, b) => b.value - a.value)
  const top = sorted.slice(0, 12)
  if (top.length > 0 && sorted.length > 13) {
    const rest = sorted.slice(12).reduce((sum, item) => sum + item.value, 0)
    top.push({ id: '__other', name: 'อื่น ๆ', value: rest, color: '#8e8e93' })
  }
  const total = top.reduce((sum, item) => sum + item.value, 0)
  if (total <= 0) {
    return <p className="py-10 text-center text-sm text-ios-label-tertiary">ยังไม่มีรายจ่ายในช่วงนี้</p>
  }
  const rects = layoutTreemap(top.map((item) => item.value), 100, 100)
  return (
    <div>
      <div className="relative h-[290px] w-full overflow-hidden rounded-ios bg-ios-bg-secondary/60 dark:bg-gray-900">
        {top.map((item, index) => {
          const rect = rects[index]
          if (!rect) return null
          const percent = (item.value / total) * 100
          const image = item.image || item.category?.image
          const showLabel = rect.w * rect.h > 55 && rect.w > 12 && rect.h > 10
          return (
            <button
              key={item.id}
              type="button"
              disabled={!onSelect || item.id === '__other' || item.id === 'unknown'}
              onClick={() => onSelect?.(item)}
              title={`${item.name}: ${formatMoney(item.value, preferences)} (${percent.toFixed(1)}%)`}
              className="absolute overflow-hidden border border-white/25 p-1.5 text-left text-white transition-[filter] hover:brightness-110 disabled:cursor-default"
              style={{
                left: `${rect.x}%`,
                top: `${rect.y}%`,
                width: `${rect.w}%`,
                height: `${rect.h}%`,
                backgroundColor: item.color,
                borderRadius: 10,
              }}
            >
              {showLabel && (
                <span className="flex min-w-0 items-start gap-1.5">
                  {image && rect.w > 18 && rect.h > 15 && (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/25 p-0.5 shadow-sm backdrop-blur-sm">
                      <img
                        src={imageDisplayUrl(image)}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-contain"
                        draggable={false}
                      />
                    </span>
                  )}
                  <span className="block min-w-0">
                    <span className="block truncate text-[11px] font-semibold leading-tight drop-shadow-sm">{item.name}</span>
                    <span className="block truncate text-[10px] font-medium opacity-90">{percent.toFixed(0)}%</span>
                    {rect.h > 22 && (
                      <span className="block truncate text-[10px] opacity-80">{formatMoney(item.value, preferences)}</span>
                    )}
                  </span>
                </span>
              )}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[10px] text-ios-label-tertiary">คลิกช่องเพื่อเปิดรายการในช่วงนั้น</p>
    </div>
  )
}
