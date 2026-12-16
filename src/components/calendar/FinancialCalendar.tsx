import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { formatMoney, toISODate } from '@/lib/format'
import type { Category, Transaction } from '@/lib/types'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface FinancialCalendarProps {
  /** Optional subset of transactions (e.g. a single card). Defaults to all. */
  transactions?: Transaction[]
  /** Called with yyyy-mm-dd when a day is clicked. */
  onDayClick?: (dateKey: string) => void
  compact?: boolean
}

const WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

interface DayItem {
  id: string
  name: string
  image?: string
  category?: Category
  kind: 'income' | 'expense' | 'transfer'
  amount: number
}

interface DayData {
  income: number
  expense: number
  count: number
  types: Set<string>
  items: Map<string, DayItem>
}

export function FinancialCalendar({ transactions, onDayClick, compact = false }: FinancialCalendarProps) {
  const data = useData()
  const source = transactions ?? data.transactions
  const { categories, payees, preferences } = data

  const [monthDate, setMonthDate] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()

  const daily = useMemo(() => {
    const map = new Map<string, DayData>()
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`

    source.forEach((tx) => {
      const key = tx.date.slice(0, 10)
      if (!key.startsWith(monthPrefix)) return

      const entry: DayData =
        map.get(key) ?? { income: 0, expense: 0, count: 0, types: new Set(), items: new Map() }
      entry.count += 1
      entry.types.add(tx.type)

      const pushItem = (id: string, name: string, image: string | undefined, category: Category | undefined, amount: number) => {
        const itemKey = `${tx.type}-${id}`
        const existing = entry.items.get(itemKey)
        if (existing) existing.amount += amount
        else
          entry.items.set(itemKey, {
            id: itemKey,
            name,
            image,
            category,
            kind: tx.type === 'transfer' ? 'transfer' : tx.type === 'income' ? 'income' : 'expense',
            amount,
          })
      }

      if (tx.type === 'income' || tx.type === 'expense') {
        if (tx.type === 'income') entry.income += tx.amount
        else entry.expense += tx.amount

        const payee = payees.find((item) => item.id === tx.payeeId)
        if (tx.splits && tx.splits.length > 0) {
          tx.splits.forEach((split) => {
            const category = categories.find((item) => item.id === split.categoryId)
            if (category) pushItem(category.id, category.name, category.image, category, split.amount)
          })
        } else if (payee) {
          pushItem(payee.id, payee.name, payee.image, undefined, tx.amount)
        } else {
          const category = categories.find((item) => item.id === tx.categoryId)
          if (category) pushItem(category.id, category.name, category.image, category, tx.amount)
        }
      } else {
        const account = data.accounts.find((item) => item.id === tx.accountId)
        pushItem(account?.id ?? 'transfer', tx.note || 'โอนเงิน', account?.image, undefined, tx.amount)
      }

      map.set(key, entry)
    })

    return map
  }, [source, year, month, categories, payees, data.accounts])

  const monthSummary = useMemo(() => {
    let income = 0
    let expense = 0
    let count = 0
    daily.forEach((entry) => {
      income += entry.income
      expense += entry.expense
      count += entry.count
    })
    return { income, expense, count }
  }, [daily])

  const firstDay = new Date(year, month, 1)
  const startWeekday = firstDay.getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const prevMonthDays = new Date(year, month, 0).getDate()
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7
  const trailing = totalCells - startWeekday - daysInMonth
  const todayKey = toISODate(new Date())
  const monthLabel = monthDate.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })

  const shiftMonth = (delta: number) => {
    setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  const maxIcons = compact ? 3 : 4

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-ios-gray-5 text-ios-label-secondary transition-colors hover:bg-ios-bg-secondary dark:border-gray-800 dark:hover:bg-gray-800"
          aria-label="เดือนก่อนหน้า"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold text-ios-label-primary">{monthLabel}</p>
          <p className="text-[11px] text-ios-label-tertiary">
            รายรับ {formatMoney(monthSummary.income, preferences)} • รายจ่าย{' '}
            {formatMoney(monthSummary.expense, preferences)} • {monthSummary.count} รายการ
          </p>
        </div>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-ios-gray-5 text-ios-label-secondary transition-colors hover:bg-ios-bg-secondary dark:border-gray-800 dark:hover:bg-gray-800"
          aria-label="เดือนถัดไป"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-1.5 flex justify-center">
        <button
          type="button"
          onClick={() => {
            const now = new Date()
            setMonthDate(new Date(now.getFullYear(), now.getMonth(), 1))
          }}
          className="text-[11px] font-medium text-ios-blue hover:underline"
        >
          กลับไปเดือนนี้
        </button>
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-ios-label-tertiary">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startWeekday }, (_, index) => {
          const dayNumber = prevMonthDays - startWeekday + index + 1
          return (
            <div
              key={`prev-${index}`}
              className={cn(
                'rounded-lg bg-ios-bg-secondary/40 text-[10px] text-ios-label-tertiary',
                compact ? 'min-h-[58px] p-1' : 'min-h-[86px] p-1.5',
                'dark:bg-gray-900/40'
              )}
            >
              <span className="opacity-50">{dayNumber}</span>
            </div>
          )
        })}

        {Array.from({ length: daysInMonth }, (_, index) => {
          const dayNumber = index + 1
          const key = toISODate(new Date(year, month, dayNumber))
          const entry = daily.get(key)
          const isToday = key === todayKey
          const items = entry ? [...entry.items.values()].sort((a, b) => b.amount - a.amount) : []
          const shown = items.slice(0, maxIcons)
          const extra = items.length - shown.length

          return (
            <button
              type="button"
              key={key}
              onClick={() => onDayClick?.(key)}
              disabled={!onDayClick}
              className={cn(
                'flex flex-col rounded-lg border text-left transition-colors',
                compact ? 'min-h-[58px] p-1' : 'min-h-[86px] p-1.5',
                isToday
                  ? 'border-ios-blue bg-ios-blue/5'
                  : 'border-ios-gray-5 bg-ios-card dark:border-gray-800',
                onDayClick && 'hover:border-ios-blue/50 hover:bg-ios-blue/5'
              )}
              title={
                entry
                  ? `${key} • ${entry.count} รายการ • รับ ${formatMoney(entry.income, preferences)} • จ่าย ${formatMoney(entry.expense, preferences)}`
                  : key
              }
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    'text-[11px] font-semibold',
                    isToday ? 'text-ios-blue' : 'text-ios-label-primary'
                  )}
                >
                  {dayNumber}
                </span>
                <span className="flex items-center gap-0.5">
                  {entry?.types.has('income') && <span className="h-1.5 w-1.5 rounded-full bg-ios-green" />}
                  {entry?.types.has('expense') && <span className="h-1.5 w-1.5 rounded-full bg-ios-red" />}
                  {entry?.types.has('transfer') && <span className="h-1.5 w-1.5 rounded-full bg-ios-blue" />}
                </span>
              </span>

              {shown.length > 0 && (
                <span className="mt-1 flex flex-wrap items-center gap-0.5">
                  {shown.map((item) =>
                    item.image ? (
                      <img
                        key={item.id}
                        src={item.image}
                        alt={item.name}
                        className={cn(
                          'h-[18px] w-[18px] rounded-full object-cover ring-2',
                          item.kind === 'income'
                            ? 'ring-ios-green/60'
                            : item.kind === 'expense'
                              ? 'ring-ios-red/60'
                              : 'ring-ios-blue/60'
                        )}
                      />
                    ) : item.kind === 'transfer' ? (
                      <CategoryAvatar
                        key={item.id}
                        category={null}
                        type="transfer"
                        size="xs"
                        className="h-[18px] w-[18px] text-[10px] ring-2 ring-ios-blue/60"
                      />
                    ) : item.category ? (
                      <CategoryAvatar
                        key={item.id}
                        category={item.category}
                        size="xs"
                        className={cn(
                          'h-[18px] w-[18px] text-[10px] ring-2',
                          item.kind === 'income'
                            ? 'ring-ios-green/60'
                            : item.kind === 'expense'
                              ? 'ring-ios-red/60'
                              : 'ring-ios-blue/60'
                        )}
                      />
                    ) : (
                      <EntityAvatar
                        key={item.id}
                        fallback="🏪"
                        color={
                          item.kind === 'income'
                            ? '#34c759'
                            : item.kind === 'expense'
                              ? '#ff3b30'
                              : '#007aff'
                        }
                        size="xs"
                        className="h-[18px] w-[18px] text-[10px] ring-2 ring-black/5"
                      />
                    )
                  )}
                  {extra > 0 && (
                    <span className="text-[9px] font-semibold text-ios-label-tertiary">+{extra}</span>
                  )}
                </span>
              )}

              <span className="mt-auto flex w-full flex-col items-end overflow-hidden pt-0.5">
                {entry && entry.income > 0 && (
                  <span className="w-full truncate text-right text-[10px] font-semibold leading-tight text-ios-green">
                    +{Math.round(entry.income).toLocaleString()}
                  </span>
                )}
                {entry && entry.expense > 0 && (
                  <span className="w-full truncate text-right text-[10px] font-semibold leading-tight text-ios-red">
                    -{Math.round(entry.expense).toLocaleString()}
                  </span>
                )}
              </span>
            </button>
          )
        })}

        {Array.from({ length: trailing }, (_, index) => (
          <div
            key={`next-${index}`}
            className={cn(
              'rounded-lg bg-ios-bg-secondary/40 text-[10px] text-ios-label-tertiary dark:bg-gray-900/40',
              compact ? 'min-h-[58px] p-1' : 'min-h-[86px] p-1.5'
            )}
          >
            <span className="opacity-50">{index + 1}</span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-center gap-3 text-[10px] text-ios-label-tertiary">
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-ios-green" />
          รายรับ
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-ios-red" />
          รายจ่าย
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-ios-blue" />
          โอนเงิน
        </span>
      </div>
    </div>
  )
}
