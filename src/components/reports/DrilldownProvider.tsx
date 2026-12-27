import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CachedImage } from '@/components/common/CachedImage'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { DonutChart, type DonutSlice } from '@/components/charts/DonutChart'
import { TrendChart, type TrendPoint } from '@/components/charts/TrendChart'
import { useData } from '@/lib/store'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import {
  categoryBreakdown,
  customDateRange,
  filterTransactions,
  rangeDayCount,
  resolveTrendRange,
  trendTotals,
  type DateRange,
  type TrendBucket,
} from '@/lib/analytics'
import { formatMoney, formatShortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { categoryColor, type Transaction } from '@/lib/types'
import { Edit, Eye, Filter, Link2, Paperclip, X } from 'lucide-react'

export interface DrilldownFilter {
  title: string
  type?: 'income' | 'expense' | 'all'
  categoryId?: string
  accountId?: string
  payeeId?: string
  tagId?: string
  /** Explicit contributing transaction ids (cash-flow lines need exact totals). */
  transactionIds?: string[]
  range?: DateRange
  search?: string
}

type SubField = 'category' | 'account' | 'payee' | 'tag'

interface SubFilter {
  field: SubField
  id: string
  label: string
}

interface DrilldownContextValue {
  openDrilldown: (filter: DrilldownFilter) => void
}

const DrilldownContext = createContext<DrilldownContextValue | null>(null)

export function DrilldownProvider({ children }: { children: ReactNode }) {
  const [filter, setFilter] = useState<DrilldownFilter | null>(null)
  const openDrilldown = useCallback((next: DrilldownFilter) => setFilter(next), [])
  const value = useMemo(() => ({ openDrilldown }), [openDrilldown])

  return (
    <DrilldownContext.Provider value={value}>
      {children}
      <DrilldownDialog filter={filter} onClose={() => setFilter(null)} />
    </DrilldownContext.Provider>
  )
}

export function useDrilldown(): DrilldownContextValue {
  const ctx = useContext(DrilldownContext)
  if (!ctx) throw new Error('useDrilldown must be used inside DrilldownProvider')
  return ctx
}

const TREND_PERIODS: Array<{ value: TrendBucket; label: string }> = [
  { value: 'day', label: 'วัน' },
  { value: 'week', label: 'สัปดาห์' },
  { value: 'month', label: 'เดือน' },
  { value: 'year', label: 'ปี' },
]

/** Stable color palette for payee slices. */
const PAYEE_COLORS = [
  '#007aff', '#34c759', '#ff9f0a', '#af52de', '#ff3b30',
  '#5ac8fa', '#5856d6', '#ffcc00', '#ff2d55', '#8e8e93',
]

/**
 * One row in the drilldown table. A split transaction is expanded into one row per
 * split so each category can be filtered/summed independently (like the original app),
 * while `tx` still points at the full transaction for the detail/edit dialogs.
 */
interface DrillRow {
  key: string
  tx: Transaction
  amount: number
  categoryId?: string
  split?: { categoryId: string; amount: number }
  splitIndex?: number
  splitCount?: number
  splitTotal: number
}

function buildRows(transactions: Transaction[]): DrillRow[] {
  return transactions.flatMap((tx) => {
    const splits = tx.splits ?? []
    if (splits.length === 0) {
      return [
        {
          key: tx.id,
          tx,
          amount: tx.amount,
          categoryId: tx.categoryId,
          splitTotal: tx.amount,
        },
      ]
    }
    const splitTotal = splits.reduce((sum, split) => sum + split.amount, 0)
    return splits.map((split, index) => ({
      key: `${tx.id}:split:${index}`,
      tx,
      amount: split.amount,
      categoryId: split.categoryId,
      split,
      splitIndex: index,
      splitCount: splits.length,
      splitTotal,
    }))
  })
}

/** Row-level fake transactions so trend math follows the filtered split amounts. */
function rowsAsTransactions(rows: DrillRow[]): Transaction[] {
  return rows.map((row) => ({
    ...row.tx,
    id: row.key,
    amount: row.amount,
    categoryId: row.categoryId,
    splits: undefined,
  }))
}

function DrilldownDialog({ filter, onClose }: { filter: DrilldownFilter | null; onClose: () => void }) {
  const data = useData()
  const { transactions, categories, accounts, payees, tags, preferences } = data
  const { openEdit } = useTxDialog()

  const [subFilter, setSubFilter] = useState<SubFilter | null>(null)
  const [dateFilter, setDateFilter] = useState<{ startKey: string; endKey: string; label: string } | null>(null)
  const [trendPeriod, setTrendPeriod] = useState<TrendBucket>('month')
  const [chartMetric, setChartMetric] = useState<'income' | 'expense' | null>(null)
  const [chartDimension, setChartDimension] = useState<'category' | 'payee'>('category')
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const [visibleCount, setVisibleCount] = useState(100)

  useEffect(() => {
    setSubFilter(null)
    setDateFilter(null)
    setTrendPeriod('month')
    setChartMetric(null)
    setChartDimension('category')
    setVisibleCount(100)
  }, [filter])

  useEffect(() => {
    setVisibleCount(100)
  }, [subFilter, dateFilter])

  // Split transactions are expanded first, then the category filter is applied per row.
  // This keeps filtering by one split category limited to that split's amount.
  const baseRows = useMemo(() => {
    if (!filter) return []
    const matched = filterTransactions(transactions, {
      range: filter.range,
      type: filter.type ?? 'all',
      categoryId: filter.categoryId,
      accountId: filter.accountId,
      payeeId: filter.payeeId,
      tagId: filter.tagId,
      search: filter.search,
    })
    const allowedIds = filter.transactionIds ? new Set(filter.transactionIds) : null
    const filteredBySource = allowedIds
      ? matched.filter((tx) => allowedIds.has(tx.id))
      : matched
    const rows = buildRows(filteredBySource.sort((a, b) => b.date.localeCompare(a.date)))
    if (!filter.categoryId) return rows
    return rows.filter((row) => row.categoryId === filter.categoryId)
  }, [transactions, filter])

  const subFilteredRows = useMemo(() => {
    if (!subFilter) return baseRows
    if (subFilter.field === 'category') {
      return baseRows.filter((row) => row.categoryId === subFilter.id)
    }
    if (subFilter.field === 'account') {
      return baseRows.filter(
        (row) => row.tx.accountId === subFilter.id || row.tx.toAccountId === subFilter.id
      )
    }
    if (subFilter.field === 'payee') {
      return baseRows.filter((row) => row.tx.payeeId === subFilter.id)
    }
    return baseRows.filter((row) => row.tx.tagIds?.includes(subFilter.id))
  }, [baseRows, subFilter])

  const rows = useMemo(() => {
    if (!dateFilter) return subFilteredRows
    return subFilteredRows.filter((row) => {
      const day = row.tx.date.slice(0, 10)
      return day >= dateFilter.startKey && day <= dateFilter.endKey
    })
  }, [subFilteredRows, dateFilter])

  const income = rows
    .filter((row) => row.tx.type === 'income')
    .reduce((sum, row) => sum + row.amount, 0)
  const expense = rows
    .filter((row) => row.tx.type === 'expense')
    .reduce((sum, row) => sum + row.amount, 0)
  const total = filter?.type === 'income' ? income : filter?.type === 'expense' ? expense : income - expense

  type DrillSortKey = 'date' | 'category' | 'note' | 'account' | 'amount'
  const categoryNameById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  )
  const accountNameById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts]
  )
  const payeeNameById = useMemo(
    () => new Map(payees.map((payee) => [payee.id, payee.name])),
    [payees]
  )
  const getDrillSortValue = useCallback(
    (row: DrillRow, key: DrillSortKey) => {
      switch (key) {
        case 'date':
          return row.tx.date
        case 'category':
          return row.categoryId ? categoryNameById.get(row.categoryId) ?? '' : 'โอนเงิน'
        case 'note':
          return `${payeeNameById.get(row.tx.payeeId ?? '') ?? ''} ${plainNote(row.tx.note)}`.trim()
        case 'account':
          return accountNameById.get(row.tx.accountId) ?? row.tx.accountId
        case 'amount':
          return row.amount
      }
    },
    [categoryNameById, accountNameById, payeeNameById]
  )
  const {
    sorted: sortedRows,
    sortKey: drillSortKey,
    sortDir: drillSortDir,
    toggleSort: toggleDrillSort,
  } = useTableSort<DrillRow, DrillSortKey>(rows, getDrillSortValue, 'date', 'desc')
  const visibleRows = sortedRows.slice(0, visibleCount)

  const breakdownDefault: 'income' | 'expense' =
    filter?.type === 'income' || (filter?.type !== 'expense' && income > expense) ? 'income' : 'expense'
  const activeChartType = chartMetric ?? breakdownDefault
  const canSwitchMetric = filter?.type !== 'income' && filter?.type !== 'expense'

  const slices = useMemo<DonutSlice[]>(() => {
    if (chartDimension === 'payee') {
      const totals = new Map<string, { name: string; value: number; image?: string }>()
      rows.forEach((row) => {
        if (row.tx.type !== activeChartType) return
        const id = row.tx.payeeId ?? 'unknown'
        const payee = row.tx.payeeId ? payees.find((item) => item.id === row.tx.payeeId) : undefined
        const current = totals.get(id) ?? {
          name: payee?.name ?? 'ไม่ระบุผู้รับ/จ่าย',
          value: 0,
          image: payee?.image,
        }
        current.value += row.amount
        totals.set(id, current)
      })
      return [...totals.entries()]
        .filter(([, item]) => item.value > 0.005)
        .sort((a, b) => b[1].value - a[1].value)
        .map(([id, item], index) => ({
          id,
          name: item.name,
          value: item.value,
          color: PAYEE_COLORS[index % PAYEE_COLORS.length],
          image: item.image,
          icon: '🏪',
        }))
    }

    return categoryBreakdown(rowsAsTransactions(rows), categories, activeChartType).map((row) => ({
      id: row.categoryId,
      name: row.name,
      value: row.amount,
      color: row.color || categoryColor(categories.find((item) => item.id === row.categoryId)),
      category: categories.find((item) => item.id === row.categoryId),
    }))
  }, [rows, categories, payees, activeChartType, chartDimension])

  const trend = useMemo<TrendPoint[]>(() => {
    // A bar click sets `dateFilter`; the chart must zoom into that span too,
    // otherwise only the pie/table below react to the selection.
    const range = dateFilter
      ? customDateRange(dateFilter.startKey, dateFilter.endKey)
      : filter?.range
    let bucket: TrendBucket = trendPeriod
    // Avoid rendering thousands of daily bars for multi-year ranges.
    if (bucket === 'day' && rangeDayCount(resolveTrendRange(rowsAsTransactions(rows), range)) > 400) {
      bucket = 'week'
    }
    return trendTotals(rowsAsTransactions(rows), bucket, range)
  }, [rows, trendPeriod, filter, dateFilter])

  const filterChips: string[] = []
  if (filter?.categoryId) {
    filterChips.push(`หมวด: ${categories.find((item) => item.id === filter.categoryId)?.name ?? '-'}`)
  }
  if (filter?.accountId) {
    filterChips.push(`บัญชี: ${accounts.find((item) => item.id === filter.accountId)?.name ?? '-'}`)
  }
  if (filter?.payeeId) {
    filterChips.push(`ผู้รับ: ${payees.find((item) => item.id === filter.payeeId)?.name ?? '-'}`)
  }
  if (filter?.tagId) {
    filterChips.push(`แท็ก: #${tags.find((item) => item.id === filter.tagId)?.name ?? '-'}`)
  }
  if (filter?.transactionIds) {
    filterChips.push('เฉพาะรายการที่กระทบเงินสด')
  }

  const applySubFilter = (field: SubField, id: string | undefined, label: string | undefined) => {
    if (!id || !label) return
    setSubFilter({ field, id, label })
  }

  return (
    <>
      <Dialog open={Boolean(filter)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{filter?.title ?? 'รายละเอียด'}</DialogTitle>
            <DialogDescription>
              {rows.length} รายการ • รวม {formatMoney(total, preferences, { sign: filter?.type !== 'expense' })}
            </DialogDescription>
          </DialogHeader>

          {/* Filter chips */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-ios-green/10 px-3 py-1 text-xs font-medium text-ios-green">
              รายรับ {formatMoney(income, preferences)}
            </span>
            <span className="rounded-full bg-ios-red/10 px-3 py-1 text-xs font-medium text-ios-red">
              รายจ่าย {formatMoney(expense, preferences)}
            </span>
            <span className="rounded-full bg-ios-blue/10 px-3 py-1 text-xs font-medium text-ios-blue">
              เฉลี่ย {formatMoney(rows.length ? Math.abs(total) / rows.length : 0, preferences)}
            </span>
            {filterChips.map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-ios-bg-secondary px-2.5 py-1 text-xs text-ios-label-secondary dark:bg-gray-800"
              >
                {chip}
              </span>
            ))}

            {subFilter && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ios-blue px-2.5 py-1 text-xs font-medium text-white">
                <Filter className="h-3 w-3" />
                {subFilter.label} ({rows.length})
              </span>
            )}
            {dateFilter && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ios-indigo px-2.5 py-1 text-xs font-medium text-white">
                <Filter className="h-3 w-3" />
                {dateFilter.label} ({rows.length})
              </span>
            )}
            {(subFilter || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSubFilter(null)
                  setDateFilter(null)
                }}
                className="inline-flex items-center gap-1 rounded-full border border-ios-gray-4 px-2.5 py-1 text-xs font-medium text-ios-label-secondary transition-colors hover:bg-ios-bg-secondary dark:border-gray-700 dark:hover:bg-gray-800"
              >
                <X className="h-3 w-3" />
                คืนค่าทั้งหมด
              </button>
            )}
          </div>

          {/* Analytics */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="ios-card p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">แนวโน้ม</p>
                <div className="flex rounded-full bg-ios-bg-secondary p-0.5 dark:bg-gray-900">
                  {TREND_PERIODS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setTrendPeriod(item.value)}
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                        trendPeriod === item.value
                          ? 'bg-ios-bg-primary text-ios-label-primary shadow-sm dark:bg-gray-800'
                          : 'text-ios-label-tertiary'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <TrendChart
                data={trend}
                preferences={preferences}
                height={190}
                onSelect={(key, point) => {
                  const startKey = point.startKey ?? key
                  const endKey = point.endKey ?? key
                  setDateFilter((previous) =>
                    previous && previous.startKey === startKey && previous.endKey === endKey
                      ? null
                      : {
                          startKey,
                          endKey,
                          label: point.fullLabel ?? point.label,
                        }
                  )
                }}
              />
            </div>

            <div className="ios-card p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                  สัดส่วน{activeChartType === 'income' ? 'รายรับ' : 'รายจ่าย'}
                </p>
                <div className="flex items-center gap-1">
                  {canSwitchMetric && (
                    <div className="flex rounded-full bg-ios-bg-secondary p-0.5 dark:bg-gray-900">
                      {(['income', 'expense'] as const).map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setChartMetric(item)}
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors',
                            activeChartType === item
                              ? 'bg-ios-bg-primary text-ios-label-primary shadow-sm dark:bg-gray-800'
                              : 'text-ios-label-tertiary'
                          )}
                        >
                          {item === 'income' ? 'รับ' : 'จ่าย'}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex rounded-full bg-ios-bg-secondary p-0.5 dark:bg-gray-900">
                    {(
                      [
                        { value: 'category', label: 'หมวด' },
                        { value: 'payee', label: 'ผู้รับ' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setChartDimension(item.value)}
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors',
                          chartDimension === item.value
                            ? 'bg-ios-bg-primary text-ios-label-primary shadow-sm dark:bg-gray-800'
                            : 'text-ios-label-tertiary'
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <DonutChart
                data={slices}
                preferences={preferences}
                height={150}
                legendLabel={chartDimension === 'payee' ? 'ผู้รับ/จ่าย' : 'หมวด'}
                onSelect={(slice) => {
                  if (slice.id === 'unknown') return
                  applySubFilter(chartDimension === 'payee' ? 'payee' : 'category', slice.id, slice.name)
                }}
              />
            </div>
          </div>

          {/* Rows: cards on phones (split-aware), table on larger screens */}
          <div className="ios-card overflow-hidden">
            <div className="sm:hidden">
              <div className="flex items-center justify-between gap-2 border-b border-ios-gray-5 px-3 py-2 dark:border-gray-800">
                <span className="text-[11px] text-ios-label-tertiary">เรียงตาม</span>
                <div className="flex gap-1">
                  {([
                    { key: 'date', label: 'วันที่' },
                    { key: 'amount', label: 'จำนวน' },
                    { key: 'note', label: 'บันทึก' },
                  ] as const).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleDrillSort(item.key)}
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                        drillSortKey === item.key
                          ? 'bg-ios-blue/10 text-ios-blue'
                          : 'text-ios-label-tertiary'
                      )}
                    >
                      {item.label}
                      {drillSortKey === item.key ? (drillSortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                    </button>
                  ))}
                </div>
              </div>

              <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                {sortedRows.length === 0 ? (
                  <li className="px-3 py-8 text-center text-sm text-ios-label-tertiary">ไม่พบรายการ</li>
                ) : (
                  visibleRows.map((row) => {
                    const tx = row.tx
                    const category = categories.find((item) => item.id === row.categoryId)
                    const account = accounts.find((item) => item.id === tx.accountId)
                    const toAccount = accounts.find((item) => item.id === tx.toAccountId)
                    const payee = payees.find((item) => item.id === tx.payeeId)
                    const txTags = tags.filter((tag) => tx.tagIds?.includes(tag.id))
                    const isSplit = (row.splitCount ?? 0) > 1
                    const timeLabel = tx.date.includes('T') ? tx.date.slice(11, 16) : ''
                    const attachmentCount = tx.images?.length ?? (tx.image ? 1 : 0)
                    const isCreditCardExpense = tx.type === 'expense' && account?.type === 'credit'
                    const paysCard = tx.type === 'transfer' && toAccount?.type === 'credit'
                    const amountTone =
                      tx.type === 'income'
                        ? 'text-ios-green'
                        : tx.type === 'transfer'
                          ? 'text-ios-blue'
                          : 'text-ios-red'
                    return (
                      <li key={row.key} className="stagger-row">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setDetailTx(tx)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault()
                              setDetailTx(tx)
                            }
                          }}
                          className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors active:bg-ios-bg-secondary dark:active:bg-gray-900"
                        >
                          <CategoryAvatar category={category} size="sm" type={tx.type} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="truncate text-sm font-medium text-ios-label-primary">
                                {plainNote(tx.note) || payee?.name || category?.name || 'โอนเงิน'}
                              </p>
                              <span className={cn('shrink-0 text-sm font-semibold', amountTone)}>
                                {formatMoney(row.amount, preferences, { sign: tx.type === 'income' })}
                              </span>
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-ios-label-tertiary">
                              <span>
                                {formatShortDate(tx.date)}
                                {timeLabel ? ` · ${timeLabel}` : ''}
                              </span>
                              {isSplit && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full bg-ios-purple/10 px-1.5 py-0.5 text-[10px] font-medium text-ios-purple"
                                  title={`รายการแยกหมวดหมู่ · จ่ายพร้อมกัน ${row.splitCount} ส่วน · รวม ${formatMoney(row.splitTotal, preferences)}`}
                                >
                                  <Link2 className="h-3 w-3" />
                                  {row.splitIndex !== undefined ? row.splitIndex + 1 : 1}/{row.splitCount} · รวม{' '}
                                  {formatMoney(row.splitTotal, preferences)}
                                </span>
                              )}
                              {tx.installmentParentId && (
                                <span className="text-ios-purple">
                                  ผ่อน {tx.installmentNo}/{tx.installmentTotal}
                                </span>
                              )}
                              {isCreditCardExpense && (
                                <span className={tx.isPaid ? 'text-ios-green' : 'text-ios-orange'}>
                                  {tx.isPaid ? 'ชำระแล้ว' : 'ค้างชำระ'}
                                </span>
                              )}
                              {paysCard && <span className="text-ios-blue">ชำระบัตร</span>}
                              {attachmentCount > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Paperclip className="h-3 w-3" />
                                  {attachmentCount}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {category && (
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    applySubFilter('category', category.id, category.name)
                                  }}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 text-[10px] text-ios-label-secondary dark:bg-gray-800"
                                >
                                  <CategoryAvatar
                                    category={category}
                                    size="xs"
                                    className="h-3.5 w-3.5 text-[9px]"
                                  />
                                  {category.name}
                                </button>
                              )}
                              {payee && (
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    applySubFilter('payee', payee.id, payee.name)
                                  }}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 text-[10px] text-ios-label-secondary dark:bg-gray-800"
                                >
                                  <EntityAvatar
                                    image={payee.image}
                                    fallback="🏪"
                                    size="xs"
                                    className="h-3.5 w-3.5 text-[9px]"
                                  />
                                  {payee.name}
                                </button>
                              )}
                              {account && (
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    applySubFilter('account', account.id, account.name)
                                  }}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 text-[10px] text-ios-label-secondary dark:bg-gray-800"
                                >
                                  <EntityAvatar
                                    image={account.image}
                                    fallback="💳"
                                    color="#007aff"
                                    size="xs"
                                    shape="rounded"
                                    className="h-3.5 w-3.5 text-[9px]"
                                  />
                                  {account.name}
                                  {tx.type === 'transfer' && toAccount && (
                                    <>
                                      <span className="mx-0.5">→</span>
                                      <EntityAvatar
                                        image={toAccount.image}
                                        fallback="💳"
                                        color="#34c759"
                                        size="xs"
                                        shape="rounded"
                                        className="h-3.5 w-3.5 text-[9px]"
                                      />
                                      {toAccount.name}
                                    </>
                                  )}
                                </button>
                              )}
                              {txTags.map((tag) => (
                                <button
                                  key={tag.id}
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    applySubFilter('tag', tag.id, `#${tag.name}`)
                                  }}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-ios-blue/10 px-1.5 py-0.5 text-[10px] text-ios-blue"
                                >
                                  {tag.image && (
                                    <CachedImage
                                      src={tag.image}
                                      alt=""
                                      className="h-3 w-3 rounded-[24%] object-contain"
                                    />
                                  )}
                                  #{tag.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </li>
                    )
                  })
                )}
              </ul>
            </div>

            <div className="hidden max-h-[42vh] overflow-auto sm:block">
              <table className="w-full min-w-0 sm:min-w-[720px]">
                <thead className="sticky top-0 z-10 bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="วันที่" columnKey="date" sortKey={drillSortKey} sortDir={drillSortDir} onSort={toggleDrillSort} className="w-[62px] px-2 sm:w-auto sm:px-3" />
                    <SortableTh label="หมวดหมู่" columnKey="category" sortKey={drillSortKey} sortDir={drillSortDir} onSort={toggleDrillSort} className="w-12 px-2 sm:w-auto sm:px-3" />
                    <SortableTh label="บันทึก / ผู้รับ" columnKey="note" sortKey={drillSortKey} sortDir={drillSortDir} onSort={toggleDrillSort} className="px-2 sm:px-3" />
                    <SortableTh label="บัญชี" columnKey="account" sortKey={drillSortKey} sortDir={drillSortDir} onSort={toggleDrillSort} className="hidden px-3 sm:table-cell" />
                    <SortableTh label="จำนวน" columnKey="amount" sortKey={drillSortKey} sortDir={drillSortDir} onSort={toggleDrillSort} align="right" className="px-2 sm:px-3" />
                    <th className="hidden px-2 py-2 sm:table-cell sm:px-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {sortedRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-sm text-ios-label-tertiary">
                        ไม่พบรายการ
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((row) => {
                      const tx = row.tx
                      const category = categories.find((item) => item.id === row.categoryId)
                      const account = accounts.find((item) => item.id === tx.accountId)
                      const toAccount = accounts.find((item) => item.id === tx.toAccountId)
                      const payee = payees.find((item) => item.id === tx.payeeId)
                      const txTags = tags.filter((tag) => tx.tagIds?.includes(tag.id))
                      const isSplit = (row.splitCount ?? 0) > 1
                      const tableTime = tx.date.includes('T') ? tx.date.slice(11, 16) : ''
                      return (
                        <tr
                          key={row.key}
                          className="cursor-pointer hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                          onClick={() => setDetailTx(tx)}
                        >
                          <td className="whitespace-nowrap px-2 py-2 text-xs text-ios-label-secondary sm:px-3">
                            <span className="block">
                              {new Date(tx.date).toLocaleDateString('th-TH', {
                                day: '2-digit',
                                month: 'short',
                                year: '2-digit',
                              })}
                            </span>
                            {tableTime && (
                              <span className="block text-[10px] text-ios-label-tertiary">{tableTime}</span>
                            )}
                          </td>
                          <td className="px-2 py-2 sm:px-3">
                            {category ? (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  applySubFilter('category', category.id, category.name)
                                }}
                                className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs text-ios-label-primary hover:bg-ios-blue/10"
                              >
                                <CategoryAvatar category={category} size="xs" type={tx.type} />
                                <span className="hidden truncate sm:inline">{category.name}</span>
                              </button>
                            ) : (
                              <span className="flex items-center gap-1 text-xs text-ios-label-tertiary">
                                <CategoryAvatar category={null} size="xs" type={tx.type} />
                                <span className="hidden sm:inline">โอนเงิน</span>
                              </span>
                            )}
                          </td>
                          <td className="max-w-[200px] px-2 py-2 sm:px-3">
                            <div className="flex items-center gap-1.5">
                              {payee && (
                                <span className="shrink-0 sm:hidden">
                                  <EntityAvatar
                                    image={payee.image}
                                    fallback="🏪"
                                    size="xs"
                                    className="h-5 w-5 text-[10px]"
                                  />
                                </span>
                              )}
                              <p className="min-w-0 flex-1 truncate text-xs text-ios-label-primary">{plainNote(tx.note)}</p>
                            </div>
                            {isSplit && (
                              <span
                                className="mt-1 inline-flex items-center gap-1 rounded-full bg-ios-purple/10 px-1.5 py-0.5 text-[10px] font-medium text-ios-purple"
                                title={`รายการแยกหมวดหมู่ · จ่ายพร้อมกัน ${row.splitCount} ส่วน · รวม ${formatMoney(row.splitTotal, preferences)}`}
                              >
                                <Link2 className="h-3 w-3" />
                                {row.splitIndex !== undefined ? row.splitIndex + 1 : 1}/{row.splitCount} · รวม{' '}
                                {formatMoney(row.splitTotal, preferences)}
                              </span>
                            )}
                            {(account || txTags.length > 0) && (
                              <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden">
                                {account && (
                                  <EntityAvatar
                                    image={account.image}
                                    fallback="💳"
                                    color="#007aff"
                                    size="xs"
                                    shape="rounded"
                                    className="h-5 w-5 text-[10px]"
                                    alt={account.name}
                                  />
                                )}
                                {txTags.map((tag) => (
                                  <span
                                    key={tag.id}
                                    title={`#${tag.name}`}
                                    className="inline-flex h-5 min-w-5 items-center justify-center overflow-hidden rounded-full bg-ios-blue/10 px-1 text-[10px] text-ios-blue"
                                  >
                                    {tag.image ? (
                                      <CachedImage src={tag.image} alt={tag.name} className="h-5 w-5 rounded-[24%] object-contain" />
                                    ) : (
                                      '#'
                                    )}
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="hidden flex-wrap items-center gap-1 sm:flex">
                              {payee && (
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    applySubFilter('payee', payee.id, payee.name)
                                  }}
                                  className="flex items-center gap-1 rounded text-[11px] text-ios-label-tertiary hover:text-ios-blue"
                                >
                                  <EntityAvatar
                                    image={payee.image}
                                    fallback="🏪"
                                    size="xs"
                                    className="h-4 w-4 text-[9px]"
                                  />
                                  {payee.name}
                                </button>
                              )}
                              {txTags.map((tag) => (
                                <button
                                  key={tag.id}
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    applySubFilter('tag', tag.id, `#${tag.name}`)
                                  }}
                                  className="flex items-center gap-0.5 rounded-full bg-ios-blue/10 px-1.5 text-[10px] text-ios-blue"
                                >
                                  {tag.image && <CachedImage src={tag.image} alt="" className="h-3 w-3 rounded-[24%] object-contain" />}
                                  #{tag.name}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="hidden px-3 py-2 sm:table-cell">
                            {account ? (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  applySubFilter('account', account.id, account.name)
                                }}
                                className="flex items-center gap-1.5 rounded text-left text-xs text-ios-label-secondary hover:text-ios-blue"
                                title={account.name}
                              >
                                <EntityAvatar
                                  image={account.image}
                                  fallback="💳"
                                  color="#007aff"
                                  size="xs"
                                  shape="rounded"
                                  className="h-5 w-5 shrink-0 text-[10px]"
                                  alt={account.name}
                                />
                                <span className="truncate">
                                  {account.name}
                                  {tx.type === 'transfer' ? ` → ${toAccount?.name ?? '-'}` : ''}
                                </span>
                              </button>
                            ) : (
                              <span className="text-xs text-ios-label-tertiary">-</span>
                            )}
                          </td>
                          <td
                            className={
                              tx.type === 'income'
                                ? 'whitespace-nowrap px-2 py-2 text-right text-xs font-semibold text-ios-green sm:px-3'
                                : tx.type === 'transfer'
                                  ? 'whitespace-nowrap px-2 py-2 text-right text-xs font-semibold text-ios-blue sm:px-3'
                                  : 'whitespace-nowrap px-2 py-2 text-right text-xs font-semibold text-ios-red sm:px-3'
                            }
                          >
                            {formatMoney(row.amount, preferences, { sign: tx.type === 'income' })}
                          </td>
                          <td className="hidden px-2 py-2 sm:table-cell sm:px-3">
                            <div className="flex justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label="ดูรายละเอียด"
                                onClick={() => setDetailTx(tx)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label="แก้ไข"
                                onClick={() => {
                                  onClose()
                                  openEdit(tx)
                                }}
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
            {sortedRows.length > visibleRows.length && (
              <div className="flex flex-wrap items-center justify-center gap-2 border-t border-ios-gray-5 p-2 dark:border-gray-800">
                <span className="text-[11px] text-ios-label-tertiary">
                  แสดง {visibleRows.length} จาก {sortedRows.length} รายการ
                </span>
                <Button variant="outline" size="sm" onClick={() => setVisibleCount((prev) => prev + 100)}>
                  แสดงเพิ่มอีก {Math.min(100, sortedRows.length - visibleRows.length)} รายการ
                </Button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-ios-label-tertiary">
              แตะหมวดหมู่ ผู้รับ หรือบัญชีในรายการเพื่อกรองต่อ (cross-filter)
            </span>
            <Button variant="outline" className="gap-2" onClick={onClose}>
              <X className="h-4 w-4" />
              ปิด
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
    </>
  )
}
