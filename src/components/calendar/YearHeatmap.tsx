import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { formatMoney, toISODate } from '@/lib/format'

interface YearHeatmapProps {
  year: number
  onDayClick?: (dateKey: string) => void
}

const THAI_MONTH_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

export function YearHeatmap({ year, onDayClick }: YearHeatmapProps) {
  const { transactions, preferences } = useData()

  const { daily, max } = useMemo(() => {
    const map = new Map<string, { expense: number; income: number }>()
    transactions.forEach((tx) => {
      if (!tx.date.startsWith(String(year))) return
      const key = tx.date.slice(0, 10)
      const entry = map.get(key) ?? { expense: 0, income: 0 }
      if (tx.type === 'expense') entry.expense += tx.amount
      if (tx.type === 'income') entry.income += tx.amount
      map.set(key, entry)
    })
    let maxValue = 1
    map.forEach((entry) => {
      if (entry.expense > maxValue) maxValue = entry.expense
    })
    return { daily: map, max: maxValue }
  }, [transactions, year])

  const todayKey = toISODate(new Date())

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 12 }, (_, month) => {
          const firstDay = new Date(year, month, 1)
          const startWeekday = firstDay.getDay()
          const daysInMonth = new Date(year, month + 1, 0).getDate()

          return (
            <div key={month} className="rounded-ios border border-ios-gray-5 p-2 dark:border-gray-800">
              <p className="mb-1.5 text-[11px] font-semibold text-ios-label-secondary">
                {THAI_MONTH_SHORT[month]}
              </p>
              <div className="grid grid-cols-7 gap-[3px]">
                {Array.from({ length: startWeekday }, (_, index) => (
                  <span key={`blank-${index}`} className="h-3.5 w-full" />
                ))}
                {Array.from({ length: daysInMonth }, (_, index) => {
                  const day = index + 1
                  const key = toISODate(new Date(year, month, day))
                  const entry = daily.get(key)
                  const expense = entry?.expense ?? 0
                  const level = expense > 0 ? Math.max(1, Math.min(4, Math.ceil((expense / max) * 4))) : 0
                  const isFuture = key > todayKey
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!onDayClick}
                      onClick={() => onDayClick?.(key)}
                      title={
                        entry
                          ? `${key} • ใช้จ่าย ${formatMoney(expense, preferences)} • รับ ${formatMoney(entry.income, preferences)}`
                          : `${key} • ไม่มีรายการ`
                      }
                      className={cn(
                        'h-3.5 w-full rounded-[3px] transition-transform',
                        onDayClick && 'hover:scale-125',
                        key === todayKey && 'ring-1 ring-ios-blue',
                        level === 0 && (isFuture ? 'bg-ios-gray-5/40 dark:bg-gray-800/40' : 'bg-ios-gray-5 dark:bg-gray-800')
                      )}
                      style={
                        level > 0
                          ? { backgroundColor: `rgba(255, 59, 48, ${0.18 + (level / 4) * 0.72})` }
                          : undefined
                      }
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-ios-label-tertiary">
        <span>เข้มมาก = ยอดใช้จ่ายสูง • คลิกช่องเพื่อดูรายการรายวัน</span>
        <span className="flex items-center gap-1">
          น้อย
          {[0.15, 0.32, 0.5, 0.68, 0.86].map((alpha) => (
            <span
              key={alpha}
              className="h-3 w-3 rounded-[3px]"
              style={{ backgroundColor: `rgba(255, 59, 48, ${alpha})` }}
            />
          ))}
          มาก
        </span>
      </div>
    </div>
  )
}
