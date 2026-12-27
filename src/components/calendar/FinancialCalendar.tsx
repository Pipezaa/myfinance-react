import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { formatMoney, toISODate } from '@/lib/format'
import type { Account, Category, Liability, Transaction } from '@/lib/types'
import { monthDueEvents, type DueEvent } from '@/lib/calendar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { CachedImage } from '@/components/common/CachedImage'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import { LiabilityDetailDialog } from '@/components/liabilities/LiabilityDetailDialog'
import { ChevronLeft, ChevronRight, CreditCard, Landmark, Plus } from 'lucide-react'

const CreditCardDetailDialog = lazy(() =>
  import('@/components/credit-cards/CreditCardDetailDialog').then((module) => ({
    default: module.CreditCardDetailDialog,
  }))
)

interface FinancialCalendarProps {
  /** Optional subset of transactions (e.g. a single card). Defaults to all. */
  transactions?: Transaction[]
  /** Called with yyyy-mm-dd when a day is clicked. */
  onDayClick?: (dateKey: string) => void
  compact?: boolean
  /** Show card/loan due dates and the payment strip. Defaults to true. */
  showDueDates?: boolean
  /** Show the hover "+" button that adds a transaction for that day. Defaults to true. */
  allowQuickAdd?: boolean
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
  /** Portion of the expense that is still unpaid and dated in the future. */
  plannedExpense: number
  count: number
  types: Set<string>
  items: Map<string, DayItem>
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function FinancialCalendar({
  transactions,
  onDayClick,
  compact = false,
  showDueDates = true,
  allowQuickAdd = true,
}: FinancialCalendarProps) {
  const data = useData()
  const source = transactions ?? data.transactions
  const { categories, payees, preferences, accounts, liabilities } = data
  const { openAdd } = useTxDialog()
  const navigate = useNavigate()

  const [monthDate, setMonthDate] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const [cardDetail, setCardDetail] = useState<Account | null>(null)
  const [loanDetail, setLoanDetail] = useState<Liability | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const year = monthDate.getFullYear()
  const month = monthDate.getMonth()
  const today = new Date()
  const todayKey = toISODate(today)
  const todayMonthKey = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}`
  const monthKey = `${year}-${pad2(month + 1)}`
  const isCurrentMonth = monthKey === todayMonthKey

  const dues = useMemo<DueEvent[]>(
    () => (showDueDates ? monthDueEvents(accounts, liabilities, year, month) : []),
    [showDueDates, accounts, liabilities, year, month]
  )
  const duesByDay = useMemo(() => {
    const map = new Map<number, DueEvent[]>()
    dues.forEach((due) => {
      const list = map.get(due.day) ?? []
      list.push(due)
      map.set(due.day, list)
    })
    return map
  }, [dues])

  const daily = useMemo(() => {
    const map = new Map<string, DayData>()
    const monthPrefix = `${year}-${pad2(month + 1)}`

    source.forEach((tx) => {
      const key = tx.date.slice(0, 10)
      if (!key.startsWith(monthPrefix)) return

      const entry: DayData =
        map.get(key) ?? {
          income: 0,
          expense: 0,
          plannedExpense: 0,
          count: 0,
          types: new Set(),
          items: new Map(),
        }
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
        else {
          entry.expense += tx.amount
          // Future installments that have not been paid yet are shown as planned spending.
          if (!tx.isPaid && key > todayKey) entry.plannedExpense += tx.amount
        }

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
        const account = accounts.find((item) => item.id === tx.accountId)
        pushItem(account?.id ?? 'transfer', plainNote(tx.note) || 'โอนเงิน', account?.image, undefined, tx.amount)
      }

      map.set(key, entry)
    })

    return map
  }, [source, year, month, categories, payees, accounts, todayKey])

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
  const monthLabel = monthDate.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
  const monthShort = monthDate.toLocaleDateString('th-TH', { month: 'short' })

  const shiftMonth = (delta: number) => {
    setSlide(delta > 0 ? 'next' : 'prev')
    setMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))
  }

  const goToCurrentMonth = () => {
    const now = new Date()
    const current = new Date(now.getFullYear(), now.getMonth(), 1)
    setSlide(current > monthDate ? 'next' : 'prev')
    setMonthDate(current)
  }

  const openAddAtDay = (dateKey: string) => {
    const now = new Date()
    const time =
      dateKey === todayKey
        ? `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
        : '09:00'
    openAdd('expense', `${dateKey}T${time}`)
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

      <div className="mb-1 flex h-4 items-center justify-center">
        {!isCurrentMonth && (
          <button
            type="button"
            onClick={goToCurrentMonth}
            className="text-[11px] font-medium text-ios-blue hover:underline"
          >
            กลับไปเดือนนี้
          </button>
        )}
      </div>

      {/* Payment obligations for the displayed month */}
      {dues.length > 0 && (
        <div className="relative mb-2">
          <div className="no-scrollbar -mx-0.5 flex snap-x gap-1.5 overflow-x-auto px-0.5 pb-0.5">
            {dues.map((due) => {
              const overdue = due.dateKey < todayKey
              const Icon = due.kind === 'card' ? CreditCard : Landmark
              return (
                <button
                  key={due.id}
                  type="button"
                  onClick={() => {
                    if (due.kind === 'card' && due.account) setCardDetail(due.account)
                    if (due.kind === 'loan' && due.liability) setLoanDetail(due.liability)
                  }}
                  title={`${due.name} • ครบกำหนด ${due.day} ${monthShort}${
                    due.amount ? ` • ${formatMoney(due.amount, preferences)}` : ''
                  }`}
                  className={cn(
                    'flex shrink-0 snap-start items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-medium transition-colors',
                    overdue
                      ? 'border-ios-red/40 bg-ios-red/5 text-ios-red hover:bg-ios-red/10'
                      : 'border-ios-orange/40 bg-ios-orange/5 text-ios-orange hover:bg-ios-orange/10'
                  )}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="max-w-[96px] truncate">{due.name}</span>
                  <span className="text-ios-label-tertiary">
                    {due.day} {monthShort}
                  </span>
                  {due.amount !== undefined && (
                    <span className="font-semibold">{formatMoney(due.amount, preferences)}</span>
                  )}
                </button>
              )
            })}
          </div>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-ios-card to-transparent"
          />
        </div>
      )}

      {/* Weekday header */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-ios-label-tertiary">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
      </div>

      {/* Grid — swipe on touch, arrow keys when focused */}
      <div
        tabIndex={0}
        role="group"
        aria-label="ปฏิทินการเงิน"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault()
            shiftMonth(-1)
          } else if (event.key === 'ArrowRight') {
            event.preventDefault()
            shiftMonth(1)
          }
        }}
        onTouchStart={(event) => {
          const touch = event.touches[0]
          touchStart.current = { x: touch.clientX, y: touch.clientY }
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current
          touchStart.current = null
          if (!start) return
          const touch = event.changedTouches[0]
          const dx = touch.clientX - start.x
          const dy = touch.clientY - start.y
          if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return
          shiftMonth(dx < 0 ? 1 : -1)
        }}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ios-blue/40"
      >
        <div
          key={monthKey}
          className={cn(
            'grid grid-cols-7 gap-1',
            slide === 'next' && 'calendar-slide-next',
            slide === 'prev' && 'calendar-slide-prev'
          )}
        >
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
            const dayDues = duesByDay.get(dayNumber) ?? []
            const hasDue = dayDues.length > 0
            const allPlanned = Boolean(
              entry && entry.expense > 0 && entry.plannedExpense >= entry.expense - 0.005
            )

            const tooltipLines = [key]
            if (entry) {
              tooltipLines.push(
                `${entry.count} รายการ`,
                `รับ ${formatMoney(entry.income, preferences)}`,
                `จ่าย ${formatMoney(entry.expense, preferences)}`
              )
              if (entry.plannedExpense > 0) {
                tooltipLines.push(`รอชำระ ${formatMoney(entry.plannedExpense, preferences)}`)
              }
            }
            if (hasDue) {
              tooltipLines.push(`กำหนดชำระ: ${dayDues.map((due) => due.name).join(', ')}`)
            }

            return (
              <div key={key} className="group relative flex">
                <button
                  type="button"
                  onClick={() => onDayClick?.(key)}
                  disabled={!onDayClick}
                  className={cn(
                    'flex w-full flex-col rounded-lg border text-left transition-colors',
                    compact ? 'min-h-[58px] p-1' : 'min-h-[86px] p-1.5',
                    isToday
                      ? 'border-ios-blue bg-ios-blue/5'
                      : hasDue
                        ? 'border-ios-orange/50 bg-ios-orange/5'
                        : 'border-ios-gray-5 bg-ios-card dark:border-gray-800',
                    !isToday && !hasDue && allPlanned && 'border-dashed',
                    onDayClick && 'hover:border-ios-blue/50 hover:bg-ios-blue/5'
                  )}
                  title={tooltipLines.join(' • ')}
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
                      {hasDue && <span className="h-1.5 w-1.5 rounded-full bg-ios-orange" />}
                      {entry?.types.has('income') && <span className="h-1.5 w-1.5 rounded-full bg-ios-green" />}
                      {entry?.types.has('expense') && <span className="h-1.5 w-1.5 rounded-full bg-ios-red" />}
                      {entry?.types.has('transfer') && <span className="h-1.5 w-1.5 rounded-full bg-ios-blue" />}
                    </span>
                  </span>

                  {shown.length > 0 && (
                    <span className="mt-1 flex flex-wrap items-center gap-0.5">
                      {shown.map((item) =>
                        item.image ? (
                          <CachedImage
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
                            className="h-[18px] w-[18px] rounded-full text-[10px] ring-2 ring-ios-blue/60"
                          />
                        ) : item.category ? (
                          <CategoryAvatar
                            key={item.id}
                            category={item.category}
                            size="xs"
                            className={cn(
                              'h-[18px] w-[18px] rounded-full text-[10px] ring-2',
                              item.kind === 'income'
                                ? 'ring-ios-green/60'
                                : 'ring-ios-red/60'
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
                            className="h-[18px] w-[18px] rounded-full text-[10px] ring-2 ring-black/5"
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
                      <span
                        className={cn(
                          'w-full truncate text-right text-[10px] font-semibold leading-tight',
                          allPlanned ? 'text-ios-orange/90' : 'text-ios-red'
                        )}
                      >
                        -{Math.round(entry.expense).toLocaleString()}
                      </span>
                    )}
                  </span>
                </button>

                {/* Quick add — desktop hover only, so tapping a day still opens details */}
                {allowQuickAdd && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(event) => {
                      event.stopPropagation()
                      openAddAtDay(key)
                    }}
                    aria-label={`เพิ่มรายการวันที่ ${dayNumber}`}
                    title="เพิ่มรายการในวันนี้"
                    className="pointer-events-none absolute left-1/2 top-1/2 z-10 hidden h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ios-blue text-white opacity-0 shadow-md transition-opacity duration-150 hover:bg-ios-blue/90 group-hover:pointer-events-auto group-hover:opacity-100 sm:flex"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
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
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5 text-[10px] text-ios-label-tertiary">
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
        {dues.length > 0 && (
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-ios-orange" />
            กำหนดชำระ
          </span>
        )}
      </div>

      {showDueDates && (
        <Suspense fallback={null}>
          <CreditCardDetailDialog
            card={cardDetail}
            onClose={() => setCardDetail(null)}
            onPay={() => {
              setCardDetail(null)
              navigate('/credit-cards')
            }}
          />
        </Suspense>
      )}
      {showDueDates && (
        <LiabilityDetailDialog liability={loanDetail} onClose={() => setLoanDetail(null)} />
      )}
    </div>
  )
}
