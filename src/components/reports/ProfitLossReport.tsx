import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { useDrilldown } from './DrilldownProvider'
import {
  budgetForRange,
  categoryBreakdown,
  filterTransactions,
  sumTransactions,
  type DateRange,
} from '@/lib/analytics'
import { formatDate, formatMoney, monthLabel, toISODate } from '@/lib/format'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { Progress } from '@/components/ui/progress'
import { ArrowDownCircle, ArrowUpCircle, Wallet } from 'lucide-react'

interface ProfitLossReportProps {
  range: DateRange
}

interface PLRow {
  id: string
  name: string
  image: string | undefined
  amount: number
  count: number
  budget: number
  remaining: number
  percent: number
  over: boolean
}

export function ProfitLossReport({ range }: ProfitLossReportProps) {
  const data = useData()
  const { categories, preferences } = data
  const { openDrilldown } = useDrilldown()

  const periodTx = useMemo(() => filterTransactions(data.transactions, { range }), [data.transactions, range])
  const income = sumTransactions(periodTx, 'income')
  const expense = sumTransactions(periodTx, 'expense')
  const net = income - expense
  const budgetSummary = useMemo(() => budgetForRange(data, range), [data, range])
  const budgetPeriodLabel =
    budgetSummary.monthKeys.length === 1
      ? monthLabel(budgetSummary.monthKeys[0])
      : budgetSummary.monthKeys.length > 1
        ? `${monthLabel(budgetSummary.monthKeys[0])} – ${monthLabel(budgetSummary.monthKeys[budgetSummary.monthKeys.length - 1])}`
        : ''

  const incomeRows = useMemo<PLRow[]>(
    () =>
      categoryBreakdown(periodTx, categories, 'income').map((row) => ({
        id: row.categoryId,
        name: row.name,
        image: row.image,
        amount: row.amount,
        count: row.count,
        budget: 0,
        remaining: 0,
        percent: 0,
        over: false,
      })),
    [periodTx, categories]
  )

  const expenseRows = useMemo<PLRow[]>(() => {
    const actual = new Map(
      categoryBreakdown(periodTx, categories, 'expense').map((row) => [row.categoryId, row])
    )
    const ids = new Set<string>([...actual.keys(), ...budgetSummary.byCategory.keys()])
    return [...ids]
      .map((id) => {
        const category = categories.find((item) => item.id === id)
        if (!category || category.type !== 'expense') return null
        const row = actual.get(id)
        const budget = budgetSummary.byCategory.get(id) ?? 0
        const amount = row?.amount ?? 0
        const remaining = budget - amount
        return {
          id,
          name: category.name,
          image: category.image,
          amount,
          count: row?.count ?? 0,
          budget,
          remaining,
          percent: budget > 0 ? (amount / budget) * 100 : 0,
          over: budget > 0 && amount > budget,
        }
      })
      .filter((row): row is PLRow => Boolean(row))
      .sort((a, b) => b.budget - a.budget || b.amount - a.amount)
  }, [periodTx, categories, budgetSummary])

  const openRow = (row: PLRow, type: 'income' | 'expense') =>
    openDrilldown({
      title: `${type === 'income' ? 'รายรับ' : 'รายจ่าย'} ${row.name}`,
      type,
      categoryId: row.id,
      range,
    })

  const budgetVariance = budgetSummary.total - expense
  const budgetPercent = budgetSummary.total > 0 ? (expense / budgetSummary.total) * 100 : 0

  const summaryCards = [
    { label: 'รายรับรวม', value: formatMoney(income, preferences), tone: 'text-ios-green' },
    { label: 'รายจ่ายรวม', value: formatMoney(expense, preferences), tone: 'text-ios-red' },
    { label: 'กำไร/ขาดทุนสุทธิ', value: formatMoney(net, preferences, { sign: true }), tone: net >= 0 ? 'text-ios-green' : 'text-ios-red' },
    {
      label: 'งบประมาณรวม',
      value: budgetSummary.total > 0 ? formatMoney(budgetSummary.total, preferences) : '—',
      tone: 'text-ios-blue',
    },
  ]

  const renderRows = (rows: PLRow[], tone: 'income' | 'expense') => {
    if (rows.length === 0) {
      return <p className="py-8 text-center text-sm text-ios-label-tertiary">ไม่มีข้อมูลในช่วงนี้</p>
    }
    return (
      <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              onClick={() => openRow(row, tone)}
              className="w-full px-1 py-2.5 text-left transition-colors hover:bg-ios-bg-secondary/70 dark:hover:bg-gray-900/70"
            >
              <div className="flex items-center gap-2.5">
                <CategoryAvatar
                  category={categories.find((item) => item.id === row.id)}
                  size="sm"
                  className="h-7 w-7 sm:h-8 sm:w-8"
                />
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-ios-label-primary sm:text-sm">
                  {row.name}
                </span>
                <span
                  className={cn(
                    'shrink-0 text-xs font-semibold sm:text-sm',
                    tone === 'income' ? 'text-ios-green' : 'text-ios-red'
                  )}
                >
                  {formatMoney(row.amount, preferences)}
                </span>
              </div>

              {tone === 'expense' && row.budget > 0 && (
                <div className="mt-1.5 pl-[38px] sm:pl-[42px]">
                  <div className="flex items-center gap-2 text-[11px] text-ios-label-tertiary">
                    <span className="shrink-0">งบ {formatMoney(row.budget, preferences)}</span>
                    <Progress
                      value={Math.min(100, row.percent)}
                      indicatorClassName={row.over ? 'bg-ios-red' : row.percent >= 80 ? 'bg-ios-orange' : 'bg-ios-green'}
                      className="h-1.5 flex-1"
                    />
                    <span className={cn('shrink-0 font-medium', row.over ? 'text-ios-red' : 'text-ios-green')}>
                      {row.over ? 'เกิน' : 'เหลือ'} {formatMoney(Math.abs(row.remaining), preferences)}
                    </span>
                  </div>
                </div>
              )}
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-ios-label-primary">รายงานกำไรขาดทุน (P/L)</h3>
          <p className="text-xs text-ios-label-tertiary">
            {formatDate(toISODate(range.start), preferences)} – {formatDate(toISODate(range.end), preferences)}
            {budgetPeriodLabel ? ` • เทียบงบ ${budgetPeriodLabel}` : ''}
          </p>
        </div>
        {budgetSummary.total > 0 && (
          <span
            className={cn(
              'rounded-full px-3 py-1 text-xs font-medium',
              budgetVariance >= 0 ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-red/10 text-ios-red'
            )}
          >
            {budgetVariance >= 0 ? 'ต่ำกว่างบ ' : 'เกินงบ '}
            {formatMoney(Math.abs(budgetVariance), preferences)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="ios-card min-w-0 p-3">
            <p className="truncate text-[11px] font-medium text-ios-label-tertiary">{card.label}</p>
            <p className={cn('mt-0.5 truncate text-base font-bold sm:text-lg', card.tone)}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="ios-card p-3 sm:p-4">
        <div className="mb-2 flex items-center gap-2">
          <Wallet className="h-4 w-4 text-ios-blue" />
          <h4 className="text-sm font-semibold text-ios-label-primary">สรุปเปรียบเทียบภาพรวม</h4>
        </div>
        <div className="space-y-2 text-xs">
          {[
            { label: 'รายรับรวม', value: income, tone: 'text-ios-green' },
            { label: 'รายจ่ายรวม', value: -expense, tone: 'text-ios-red' },
            { label: 'กำไร/ขาดทุนสุทธิ', value: net, tone: net >= 0 ? 'text-ios-green' : 'text-ios-red' },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <span className="text-ios-label-secondary">{row.label}</span>
              <span className={cn('font-semibold', row.tone)}>
                {formatMoney(row.value, preferences, { sign: true })}
              </span>
            </div>
          ))}
          {budgetSummary.total > 0 && (
            <div className="rounded-ios bg-ios-bg-secondary/70 p-2.5 dark:bg-gray-900/70">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ios-label-secondary">รายจ่ายจริง / งบประมาณ</span>
                <span className={cn('font-semibold', budgetVariance >= 0 ? 'text-ios-green' : 'text-ios-red')}>
                  {formatMoney(expense, preferences)} / {formatMoney(budgetSummary.total, preferences)}
                </span>
              </div>
              <Progress
                value={Math.min(100, budgetPercent)}
                indicatorClassName={budgetVariance < 0 ? 'bg-ios-red' : budgetPercent >= 80 ? 'bg-ios-orange' : 'bg-ios-green'}
                className="mt-2 h-2"
              />
              <div className="mt-1 flex justify-between text-[11px] text-ios-label-tertiary">
                <span>ใช้ไป {budgetPercent.toFixed(1)}%</span>
                <span>{budgetVariance >= 0 ? 'เหลือ' : 'เกิน'} {formatMoney(Math.abs(budgetVariance), preferences)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="ios-card overflow-hidden p-3 sm:p-4">
          <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
            <ArrowDownCircle className="h-4 w-4 text-ios-green" />
            รายรับ
          </h4>
          {renderRows(incomeRows, 'income')}
          <div className="mt-2 flex items-center justify-between rounded-ios bg-ios-bg-secondary px-3 py-2.5 text-xs dark:bg-gray-900">
            <span className="font-semibold uppercase tracking-wide text-ios-label-secondary">รวมรายรับ</span>
            <span className="text-base font-bold text-ios-green">{formatMoney(income, preferences)}</span>
          </div>
        </div>

        <div className="ios-card overflow-hidden p-3 sm:p-4">
          <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
            <ArrowUpCircle className="h-4 w-4 text-ios-red" />
            รายจ่าย
          </h4>
          {renderRows(expenseRows, 'expense')}
          <div className="mt-2 flex items-center justify-between rounded-ios bg-ios-bg-secondary px-3 py-2.5 text-xs dark:bg-gray-900">
            <span className="font-semibold uppercase tracking-wide text-ios-label-secondary">รวมรายจ่าย</span>
            <span className="text-base font-bold text-ios-red">{formatMoney(expense, preferences)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
