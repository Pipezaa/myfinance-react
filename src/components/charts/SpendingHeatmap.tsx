import { useMemo } from 'react'
import { formatCompact } from '@/lib/format'
import type { Category, Preferences, Transaction } from '@/lib/types'

const DAYS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']

/** Weekday × top-category spend heatmap. */
export function SpendingHeatmap({
  transactions,
  categories,
  preferences,
}: {
  transactions: Transaction[]
  categories: Category[]
  preferences: Pick<Preferences, 'currency'>
}) {
  const { cols, matrix, max, rowTotals } = useMemo(() => {
    const totalsByCat = new Map<string, number>()
    transactions.forEach((tx) => {
      if (tx.type !== 'expense') return
      const add = (categoryId: string | undefined, amount: number) => {
        if (categoryId) totalsByCat.set(categoryId, (totalsByCat.get(categoryId) ?? 0) + amount)
      }
      if (tx.splits?.length) tx.splits.forEach((split) => add(split.categoryId, split.amount))
      else add(tx.categoryId, tx.amount)
    })
    const top = [...totalsByCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id)
    const columns = top.map((id, index) => {
      const category = categories.find((item) => item.id === id)
      return { id, name: category?.name ?? 'อื่น ๆ', color: category?.color || '#8e8e93', index }
    })
    const grid = Array.from({ length: 7 }, () => Array.from({ length: columns.length }, () => 0))
    const dayTotals = Array.from({ length: 7 }, () => 0)
    transactions.forEach((tx) => {
      if (tx.type !== 'expense') return
      const dayDate = new Date(tx.date)
      if (Number.isNaN(dayDate.getTime())) return
      const weekday = (dayDate.getDay() + 6) % 7
      const add = (categoryId: string | undefined, amount: number) => {
        if (!categoryId) return
        const colIndex = columns.findIndex((col) => col.id === categoryId)
        if (colIndex >= 0) grid[weekday][colIndex] += amount
        dayTotals[weekday] += amount
      }
      if (tx.splits?.length) tx.splits.forEach((split) => add(split.categoryId, split.amount))
      else add(tx.categoryId, tx.amount)
    })
    let maxValue = 0
    grid.forEach((row) => row.forEach((value) => { if (value > maxValue) maxValue = value }))
    return { cols: columns, matrix: grid, max: maxValue || 1, rowTotals: dayTotals }
  }, [transactions, categories])

  if (cols.length === 0) {
    return <p className="py-8 text-center text-sm text-ios-label-tertiary">ยังไม่มีข้อมูลรายจ่ายสำหรับ heatmap</p>
  }

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]">
        <div className="grid gap-1 text-[10px] text-ios-label-tertiary" style={{ gridTemplateColumns: `44px repeat(${cols.length}, minmax(52px, 1fr)) 64px` }}>
          <span />
          {cols.map((col) => (
            <span key={col.id} className="truncate text-center font-medium">{col.name}</span>
          ))}
          <span className="text-right font-medium">รวม/วัน</span>
          {DAYS.map((day, dayIndex) => (
            <div key={day} className="contents">
              <span className="flex items-center text-xs font-semibold text-ios-label-secondary">{day}</span>
              {cols.map((col) => {
                const value = matrix[dayIndex][col.index]
                const intensity = value > 0 ? 0.14 + (value / max) * 0.76 : 0
                return (
                  <div
                    key={col.id}
                    title={value > 0 ? `${day} • ${col.name}: ${formatCompact(value, preferences)}` : undefined}
                    className="flex h-8 items-center justify-center rounded-md text-[10px] font-semibold"
                    style={{
                      backgroundColor: value > 0 ? `color-mix(in srgb, ${col.color} ${Math.round(intensity * 100)}%, transparent)` : 'var(--color-ios-bg-secondary)',
                      color: intensity > 0.55 ? '#fff' : 'var(--color-ios-label-secondary)',
                    }}
                  >
                    {value > 0 ? formatCompact(value, preferences) : '–'}
                  </div>
                )
              })}
              <span className="flex items-center justify-end pr-1 text-[10px] font-medium text-ios-label-secondary">
                {rowTotals[dayIndex] > 0 ? formatCompact(rowTotals[dayIndex], preferences) : '–'}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-ios-label-tertiary">สีเข้ม = ใช้จ่ายมากในช่วงที่เลือก (แยกตามวันในสัปดาห์)</p>
      </div>
    </div>
  )
}
