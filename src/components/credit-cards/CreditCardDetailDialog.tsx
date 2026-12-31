import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { useDrilldown, type DrilldownFilter } from '@/components/reports/DrilldownProvider'
import {
  categoryBreakdown,
  creditCardSummary,
  rangeFromKey,
} from '@/lib/analytics'
import { daysUntilDate, formatDate, formatMoney, formatShortDate, toISODate } from '@/lib/format'
import type { Account, Transaction } from '@/lib/types'
import { primaryCategoryForTx } from '@/lib/types'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { useSpecialDrilldown, type SpecialDrilldownRow } from '@/components/common/SpecialDrilldownProvider'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { DonutChart, type DonutSlice } from '@/components/charts/DonutChart'
import { FinancialCalendar } from '@/components/calendar/FinancialCalendar'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CalendarClock, CreditCard as CardIcon, History, Wallet } from 'lucide-react'

interface CreditCardDetailDialogProps {
  card: Account | null
  onClose: () => void
  onPay: (card: Account) => void
}

export function CreditCardDetailDialog({ card, onClose, onPay }: CreditCardDetailDialogProps) {
  const data = useData()
  const { transactions, categories, accounts, payees, preferences } = data
  const { openDrilldown } = useDrilldown()
  const { openSpecialDrilldown } = useSpecialDrilldown()
  const [tab, setTab] = useState('overview')
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const [listLimit, setListLimit] = useState(100)

  useEffect(() => {
    setListLimit(100)
  }, [tab, card?.id])

  const drill = (filter: DrilldownFilter) => {
    onClose()
    window.setTimeout(() => openDrilldown(filter), 80)
  }

  const summary = useMemo(
    () => (card ? creditCardSummary(data, card) : null),
    [data, card]
  )
  const used = summary?.currentUsage ?? 0
  const limit = summary?.creditLimit ?? card?.creditLimit ?? 0
  const available = summary?.remainingLimit ?? 0
  const percent = limit > 0 ? Math.min(100, (used / limit) * 100) : 0
  const dueIn = summary ? daysUntilDate(summary.dueDate) : 0

  const cardTx = useMemo(() => {
    if (!card) return []
    return transactions
      .filter((tx) => tx.accountId === card.id || tx.toAccountId === card.id)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions, card])

  const cardExpenses = cardTx.filter((tx) => tx.type === 'expense')
  const unpaid = useMemo(
    () => (summary?.outstandingTransactions ?? []).filter((tx) => !tx.isPaid),
    [summary]
  )
  const paid = useMemo(
    () => (summary?.outstandingTransactions ?? []).filter((tx) => tx.isPaid),
    [summary]
  )
  const unbilled = summary?.unbilledTransactions ?? []
  const payments = cardTx.filter((tx) => tx.type === 'transfer' && tx.toAccountId === card?.id)

  const openPaymentHistory = () => {
    if (!card) return
    const rows: SpecialDrilldownRow[] = payments.map((payment) => {
      const from = accounts.find((account) => account.id === payment.accountId)
      return {
        id: payment.id,
        date: payment.date,
        title: plainNote(payment.note) || 'ชำระบัตรเครดิต',
        subtitle: `${from?.name ?? 'บัญชี'} → ${card.name}`,
        meta: payment.image || (payment.images?.length ?? 0) > 0 ? ['มีไฟล์แนบ'] : [],
        amount: payment.amount,
        image: card.image ?? from?.image,
        fallback: '💳',
        tone: 'transfer',
        transactionId: payment.id,
      }
    })
    rows.sort((a, b) => b.date.localeCompare(a.date))
    openSpecialDrilldown({
      title: `ประวัติการชำระ: ${card.name}`,
      description: `${rows.length} รายการ`,
      totalLabel: 'รวมชำระ',
      total: payments.reduce((sum, payment) => sum + payment.amount, 0),
      totalTone: 'transfer',
      rows,
      emptyText: 'ยังไม่มีประวัติการชำระ',
    })
  }

  const cycleBreakdown = useMemo(() => {
    if (!summary) return []
    const expenseTx = summary.outstandingTransactions.filter((tx) => tx.type === 'expense')
    const rows = categoryBreakdown(expenseTx, categories, 'expense').map((row) => ({
      id: row.categoryId,
      name: row.name,
      value: row.amount,
      color: row.color,
      image: row.image,
      icon: row.icon,
      category: categories.find((item) => item.id === row.categoryId),
    }))
    const transferTotal = summary.outstandingTransactions
      .filter((tx) => tx.type === 'transfer')
      .reduce((sum, tx) => sum + tx.amount, 0)
    if (transferTotal > 0) {
      rows.push({
        id: '__transfer__',
        name: 'การลงทุน/โอนเงิน',
        value: transferTotal,
        color: '#8e8e93',
        image: undefined,
        icon: '🔁',
        category: undefined,
      })
    }
    return rows.sort((a, b) => b.value - a.value).slice(0, 6)
  }, [summary, categories])

  const slices = useMemo<DonutSlice[]>(
    () =>
      cycleBreakdown.map((row) => ({
        id: row.id,
        name: row.name,
        value: row.value,
        color: row.color,
        image: row.image,
        icon: row.icon,
        category: row.category,
      })),
    [cycleBreakdown]
  )

  const installmentGroups = useMemo(() => {
    const groups = new Map<string, Transaction[]>()
    ;(summary?.activeInstallments ?? [])
      .filter((tx) => tx.installmentParentId)
      .forEach((tx) => {
        const key = tx.installmentParentId as string
        groups.set(key, [...(groups.get(key) ?? []), tx])
      })
    return [...groups.entries()]
      .map(([id, items]) => {
        const sorted = [...items].sort((a, b) => (a.installmentNo ?? 0) - (b.installmentNo ?? 0))
        const total = sorted[0]?.installmentTotal ?? sorted.length
        const paidCount = sorted.filter((tx) => tx.isPaid).length
        const remaining = sorted.filter((tx) => !tx.isPaid).reduce((sum, tx) => sum + tx.amount, 0)
        return {
          id,
          title: (sorted[0]?.note ?? 'ผ่อนชำระ').replace(/\s*\(\d+\/\d+\)$/, ''),
          items: sorted,
          total,
          paidCount,
          remaining,
          perInstallment: sorted[0]?.amount ?? 0,
        }
      })
      .filter((group) => group.paidCount < group.total)
  }, [summary])

  const renderTxList = (list: Transaction[]) => {
    if (list.length === 0) {
      return <p className="py-8 text-center text-sm text-ios-label-tertiary">ไม่มีรายการ</p>
    }
    const visible = list.slice(0, listLimit)
    return (
      <>
      <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
        {visible.map((tx) => {
          const category = primaryCategoryForTx(tx, categories)
          const payee = tx.payeeId ? payees.find((item) => item.id === tx.payeeId) : undefined
          // Match the bill-payment picker: payee first, every split category as detail.
          const splitCategories = (tx.splits ?? []).flatMap((split) => {
            const entry = categories.find((item) => item.id === split.categoryId)
            return entry ? [entry] : []
          })
          const categoryNames =
            splitCategories.length > 0
              ? splitCategories.map((entry) => entry.name)
              : category
                ? [category.name]
                : []
          const label = payee?.name || plainNote(tx.note) || categoryNames.join(' • ') || 'รายการ'
          return (
            <li key={tx.id}>
              <button
                type="button"
                onClick={() => setDetailTx(tx)}
                title="คลิกเพื่อดูรายละเอียด"
                className="flex w-full items-center gap-2 py-2 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900 sm:gap-3 sm:py-2.5"
              >
                {payee ? (
                  <EntityAvatar
                    image={payee.image}
                    fallback="🏪"
                    size="sm"
                    shape="rounded"
                    className="h-7 w-7 sm:h-8 sm:w-8"
                    alt={payee.name}
                  />
                ) : (
                  <CategoryAvatar category={category} size="sm" type={tx.type} className="h-7 w-7 sm:h-8 sm:w-8" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-ios-label-primary sm:text-sm">{label}</p>
                  <p className="truncate text-[11px] text-ios-label-tertiary">
                    {formatShortDate(tx.date)}
                    {categoryNames.length > 0 ? ` • ${categoryNames.join(' • ')}` : ''}
                    {tx.installmentNo ? ` • งวด ${tx.installmentNo}/${tx.installmentTotal}` : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={cn(
                      'text-xs font-semibold sm:text-sm',
                      tx.type === 'transfer' ? 'text-ios-blue' : 'text-ios-red'
                    )}
                  >
                    {formatMoney(tx.amount, preferences)}
                  </p>
                  <p className="text-[10px] text-ios-label-tertiary">
                    {tx.isPaid ? 'ชำระแล้ว' : 'ยังไม่ชำระ'}
                  </p>
                </div>
              </button>
            </li>
          )
        })}
      </ul>
      {list.length > visible.length && (
        <div className="pt-2 text-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setListLimit((prev) => prev + 100)}
          >
            แสดงเพิ่มอีก {Math.min(100, list.length - visible.length)} รายการ (เหลือ{' '}
            {list.length - visible.length})
          </Button>
        </div>
      )}
      </>
    )
  }

  return (
    <>
    <Dialog open={Boolean(card)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <EntityAvatar
              image={card?.image}
              fallback={<CardIcon className="h-5 w-5 text-ios-blue" />}
              color="#007aff"
              size="lg"
              shape="rounded"
              alt={card?.name}
            />
            <div className="min-w-0">
              <DialogTitle className="truncate">{card?.name}</DialogTitle>
              <DialogDescription>
                {summary
                  ? `ตัดรอบวันที่ ${formatDate(toISODate(summary.statementDate), preferences)} • ครบกำหนดชำระวันที่ ${formatDate(toISODate(summary.dueDate), preferences)}`
                  : `ตัดรอบวันที่ ${card?.cutoffDay ?? '-'} • ครบกำหนดชำระวันที่ ${card?.dueDay ?? '-'}`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Highlight */}
        {card && (
          <div
            className={cn(
              'relative overflow-hidden rounded-ios-xl bg-gradient-to-br p-4 text-white',
              card.gradient ?? 'from-sky-600 to-indigo-800'
            )}
            style={{ viewTransitionName: 'credit-card-active' }}
          >
            <p className="text-xs text-white/70">ยอดที่ต้องชำระรอบบิลนี้</p>
            <p className="mt-1 text-3xl font-bold">
              {formatMoney(summary?.outstandingBalance ?? 0, preferences)}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs">
              <span className="text-white/75">ยอดที่จะต้องจ่ายรอบถัดไป</span>
              <span className="font-semibold">{formatMoney(summary?.unbilledBalance ?? 0, preferences)}</span>
            </div>
            {(summary?.relevantCashbacks.length ?? 0) > 0 && (
              <p className="mt-2 rounded-lg bg-emerald-500/20 px-2 py-1 text-center text-[11px]">
                เงินคืน (Cashback) รอหัก {' '}
                {formatMoney(
                  summary!.relevantCashbacks.reduce((sum, tx) => sum + tx.amount, 0),
                  preferences
                )}{' '}
                ในรอบบิลนี้
              </p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="min-w-0 rounded-xl bg-white/10 p-2.5">
                <p className="text-white/70">วงเงินคงเหลือ</p>
                <p className="truncate text-sm font-semibold">{formatMoney(available, preferences)}</p>
              </div>
              <div className="min-w-0 rounded-xl bg-white/10 p-2.5">
                <p className="text-white/70">ครบกำหนดชำระ</p>
                <p className="text-sm font-semibold">
                  {dueIn === 0 ? 'วันนี้' : dueIn > 0 ? `อีก ${dueIn} วัน` : `เลยกำหนด ${-dueIn} วัน`}
                </p>
              </div>
            </div>
            {summary && (
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-white/70">
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                ตัดรอบวันที่ {formatDate(toISODate(summary.statementDate), preferences)} • รอบบิลถัดไป{' '}
                {formatDate(toISODate(summary.nextStatementDate), preferences)}
              </p>
            )}
            <div className="mt-3">
              <div className="mb-1 flex justify-between gap-2 text-[11px] text-white/80">
                <span>ใช้วงเงิน {Math.round(percent)}%</span>
                <span className="truncate">
                  {formatMoney(used, preferences)} / {formatMoney(limit, preferences)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/20">
                <div
                  className={cn('h-full rounded-full', percent >= 80 ? 'bg-ios-red' : 'bg-white')}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            className="flex-1 gap-2"
            disabled={used <= 0}
            onClick={() => {
              if (card) {
                onClose()
                onPay(card)
              }
            }}
          >
            <Wallet className="h-4 w-4" />
            ชำระเงิน
          </Button>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-ios bg-ios-bg-secondary px-3 text-xs dark:bg-gray-900">
            <span className="text-ios-label-tertiary">ต้องชำระรอบนี้</span>
            <span className="truncate font-semibold text-ios-red">
              {formatMoney(summary?.outstandingBalance ?? 0, preferences)}
            </span>
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="min-w-0">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-3 lg:grid-cols-6">
            <TabsTrigger value="overview" className="whitespace-normal px-2 py-1.5 text-[11px] leading-tight">ภาพรวม</TabsTrigger>
            <TabsTrigger value="unpaid" className="whitespace-normal px-2 py-1.5 text-[11px] leading-tight">ยังไม่ชำระ ({unpaid.length})</TabsTrigger>
            <TabsTrigger value="paid" className="whitespace-normal px-2 py-1.5 text-[11px] leading-tight">ชำระแล้ว ({paid.length})</TabsTrigger>
            <TabsTrigger value="unbilled" className="whitespace-normal px-2 py-1.5 text-[11px] leading-tight">รอบถัดไป ({unbilled.length})</TabsTrigger>
            <TabsTrigger value="installments" className="whitespace-normal px-2 py-1.5 text-[11px] leading-tight">ผ่อน ({installmentGroups.length})</TabsTrigger>
            <TabsTrigger value="history" className="whitespace-normal px-2 py-1.5 text-[11px] leading-tight">ประวัติชำระ</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-3 space-y-4">
            <div className="ios-card p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                ค่าใช้จ่ายตามหมวดในรอบบิลนี้
              </p>
              <DonutChart
                data={slices}
                preferences={preferences}
                height={170}
                centerLabel="รอบบิล"
                onSelect={(slice) => {
                  if (!card) return
                  drill({
                    title: `รายจ่าย ${slice.name}`,
                    type: 'expense',
                    categoryId: slice.id === '__transfer__' ? undefined : slice.id,
                    accountId: card.id,
                  })
                }}
              />
            </div>

            <div className="ios-card p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                ปฏิทินธุรกรรมบัตร
              </p>
              <FinancialCalendar
                compact
                showDueDates={false}
                allowQuickAdd={false}
                transactions={cardExpenses}
                onDayClick={(key) => {
                  if (!card) return
                  drill({
                    title: `รายการบัตร ${key}`,
                    type: 'expense',
                    accountId: card.id,
                    range: rangeFromKey(key),
                  })
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="ios-card min-w-0 p-3">
                <p className="text-ios-label-tertiary">ยอดใช้รวมทั้งบัตร</p>
                <p className="mt-0.5 truncate text-base font-bold text-ios-label-primary">
                  {formatMoney(used, preferences)}
                </p>
              </div>
              <div className="ios-card min-w-0 p-3">
                <p className="text-ios-label-tertiary">ยอดรวมรอบถัดไป</p>
                <p className="mt-0.5 truncate text-base font-bold text-ios-orange">
                  {formatMoney(summary?.unbilledBalance ?? 0, preferences)}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                <History className="h-3.5 w-3.5" />
                ประวัติการชำระล่าสุด
              </p>
              {payments.length === 0 ? (
                <p className="rounded-ios bg-ios-bg-secondary py-4 text-center text-xs text-ios-label-tertiary dark:bg-gray-900">
                  ยังไม่มีประวัติการชำระ
                </p>
              ) : (
                <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {payments.slice(0, 6).map((payment) => {
                    const from = accounts.find((account) => account.id === payment.accountId)
                    return (
                      <li key={payment.id}>
                        <button
                          type="button"
                          onClick={() => setDetailTx(payment)}
                          title="คลิกเพื่อดูรายละเอียดการชำระเงิน"
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-2 text-left text-xs transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <EntityAvatar
                              image={from?.image}
                              fallback="💳"
                              size="xs"
                              shape="rounded"
                              color="#34c759"
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-ios-label-primary">{plainNote(payment.note) || 'ชำระบัตร'}</span>
                              <span className="block truncate text-[10px] text-ios-label-tertiary">
                                {formatDate(payment.date, preferences)}
                                {from ? ` • ${from.name}` : ''}
                              </span>
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold text-ios-green">
                            {formatMoney(payment.amount, preferences)}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </TabsContent>

          <TabsContent value="unpaid" className="mt-3">
            {renderTxList(unpaid)}
          </TabsContent>

          <TabsContent value="paid" className="mt-3">
            {renderTxList(paid)}
          </TabsContent>

          <TabsContent value="unbilled" className="mt-3">
            {renderTxList(unbilled)}
          </TabsContent>

          <TabsContent value="installments" className="mt-3 space-y-2">
            {installmentGroups.length === 0 ? (
              <p className="py-8 text-center text-sm text-ios-label-tertiary">ไม่มีรายการผ่อนชำระ</p>
            ) : (
              installmentGroups.map((group) => (
                <div key={group.id} className="ios-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ios-label-primary">{group.title}</p>
                      <p className="text-[11px] text-ios-label-tertiary">
                        งวดละ {formatMoney(group.perInstallment, preferences)} • ชำระแล้ว {group.paidCount}/{group.total} งวด
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-ios-red">
                      {formatMoney(group.remaining, preferences)}
                    </p>
                  </div>
                  <Progress
                    value={group.total > 0 ? (group.paidCount / group.total) * 100 : 0}
                    indicatorClassName="bg-ios-green"
                    className="mt-2 h-1.5"
                  />
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-3">
            {payments.length === 0 ? (
              <p className="py-8 text-center text-sm text-ios-label-tertiary">ยังไม่มีประวัติการชำระ</p>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                    ประวัติการชำระ
                  </p>
                  <button
                    type="button"
                    onClick={openPaymentHistory}
                    className="text-xs font-medium text-ios-blue"
                  >
                    ดูทั้งหมด
                  </button>
                </div>
                <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {payments.slice(0, listLimit).map((payment) => {
                    const from = accounts.find((account) => account.id === payment.accountId)
                    return (
                      <li key={payment.id}>
                        <button
                          type="button"
                          onClick={() => setDetailTx(payment)}
                          title="คลิกเพื่อดูรายละเอียดการชำระเงิน"
                          className="flex w-full items-center justify-between rounded-lg px-1 py-2.5 text-left text-sm transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                        >
                          <span>
                            <span className="block text-ios-label-primary">{plainNote(payment.note) || 'ชำระบัตร'}</span>
                            <span className="text-[11px] text-ios-label-tertiary">
                              {new Date(payment.date).toLocaleDateString('th-TH', {
                                day: '2-digit',
                                month: 'short',
                                year: '2-digit',
                              })}
                              {from ? ` • ${from.name}` : ''}
                            </span>
                          </span>
                          <span className="font-semibold text-ios-green">
                            {formatMoney(payment.amount, preferences)}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {payments.length > listLimit && (
                  <div className="pt-2 text-center">
                    <Button variant="outline" size="sm" onClick={() => setListLimit((prev) => prev + 100)}>
                      แสดงเพิ่มอีก {Math.min(100, payments.length - listLimit)} รายการ (เหลือ{' '}
                      {payments.length - listLimit})
                    </Button>
                  </div>
                )}
              </>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
    <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
    </>
  )
}
