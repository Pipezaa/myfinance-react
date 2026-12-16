import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { budgetStatuses } from '@/lib/analytics'
import { formatMoney } from '@/lib/format'
import type { Transaction } from '@/lib/types'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ArrowDownRight, ArrowUpRight, PieChart, TrendingUp, X } from 'lucide-react'

export interface BudgetDetailTarget {
  categoryId: string
  /** Budget month key (YYYY-MM). */
  period: string
}

interface BudgetDetailDialogProps {
  target: BudgetDetailTarget | null
  onClose: () => void
}

function previousMonthKey(key: string): string {
  const [year, month] = key.split('-').map(Number)
  const date = new Date(year ?? new Date().getFullYear(), (month ?? 1) - 2, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function thaiMonthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, 1).toLocaleDateString('th-TH', {
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Budget detail modal mirroring the original dashboard budget popup:
 * spent vs budget, trend against last month, top payees and the month's transactions.
 */
export function BudgetDetailDialog({ target, onClose }: BudgetDetailDialogProps) {
  const data = useData()
  const { transactions, categories, payees, accounts, preferences } = data
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)

  const status = useMemo(
    () =>
      target
        ? budgetStatuses(data, target.period).find((item) => item.budget.categoryId === target.categoryId) ?? null
        : null,
    [data, target]
  )

  const category = status?.category ?? categories.find((item) => item.id === target?.categoryId)

  const previousSpent = useMemo(() => {
    if (!target) return 0
    const prev = previousMonthKey(target.period)
    let spentTotal = 0
    transactions.forEach((tx) => {
      if (tx.date.slice(0, 7) !== prev || tx.type !== 'expense') return
      if (tx.splits && tx.splits.length > 0) {
        tx.splits.forEach((split) => {
          if (split.categoryId === target.categoryId) spentTotal += split.amount
        })
        return
      }
      if (tx.categoryId === target.categoryId) spentTotal += tx.amount
    })
    return spentTotal
  }, [transactions, target])

  // Split-category aware entries: only this category's portion of each transaction.
  const entries = useMemo(() => {
    if (!target) return []
    const list: Array<{ tx: Transaction; amount: number }> = []
    transactions.forEach((tx) => {
      if (tx.date.slice(0, 7) !== target.period || tx.type !== 'expense') return
      if (tx.splits && tx.splits.length > 0) {
        tx.splits.forEach((split) => {
          if (split.categoryId === target.categoryId) list.push({ tx, amount: split.amount })
        })
        return
      }
      if (tx.categoryId === target.categoryId) list.push({ tx, amount: tx.amount })
    })
    return list.sort((a, b) => b.tx.date.localeCompare(a.tx.date))
  }, [transactions, target])

  const topPayees = useMemo(() => {
    const totals = new Map<string, number>()
    entries.forEach(({ tx, amount }) => {
      const key = tx.payeeId ?? 'unknown'
      totals.set(key, (totals.get(key) ?? 0) + amount)
    })
    return [...totals.entries()]
      .map(([payeeId, amount]) => {
        const payee = payees.find((item) => item.id === payeeId)
        return { payeeId, name: payee?.name ?? 'ไม่ระบุผู้รับ/จ่าย', image: payee?.image, amount }
      })
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
  }, [entries, payees])

  const spent = status?.spent ?? entries.reduce((sum, entry) => sum + entry.amount, 0)
  const budgetAmount = status?.budget.amount ?? 0
  const remaining = budgetAmount - spent
  const overBudget = remaining < 0
  const percent = budgetAmount > 0 ? (spent / budgetAmount) * 100 : 0
  const trendAmount = spent - previousSpent
  const trendText =
    previousSpent > 0
      ? `${trendAmount >= 0 ? 'เพิ่มขึ้น' : 'ลดลง'} ${Math.abs((trendAmount / previousSpent) * 100).toFixed(1)}% จากเดือนก่อน`
      : 'ยังไม่มีข้อมูลเดือนก่อนสำหรับเปรียบเทียบ'

  return (
    <>
      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <CategoryAvatar category={category} size="lg" />
              <div className="min-w-0">
                <DialogTitle className="truncate">
                  {category?.name ?? 'รายละเอียดงบประมาณ'}
                </DialogTitle>
                <DialogDescription>
                  งบประมาณเดือน {target ? thaiMonthLabel(target.period) : '-'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {status ? (
            <>
              {/* Summary */}
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
                  <p className="text-ios-label-tertiary">ใช้ไปแล้ว</p>
                  <p className="mt-0.5 text-base font-bold text-ios-label-primary">{formatMoney(spent, preferences)}</p>
                </div>
                <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
                  <p className="text-ios-label-tertiary">งบประมาณ</p>
                  <p className="mt-0.5 text-base font-bold text-ios-label-primary">
                    {formatMoney(budgetAmount, preferences)}
                  </p>
                </div>
                <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
                  <p className="text-ios-label-tertiary">{overBudget ? 'เกินงบ' : 'คงเหลือ'}</p>
                  <p
                    className={cn(
                      'mt-0.5 text-base font-bold',
                      overBudget ? 'text-ios-red' : 'text-ios-green'
                    )}
                  >
                    {formatMoney(Math.abs(remaining), preferences)}
                  </p>
                </div>
                <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
                  <p className="text-ios-label-tertiary">ใช้ไป</p>
                  <p
                    className={cn(
                      'mt-0.5 text-base font-bold',
                      overBudget ? 'text-ios-red' : percent > 90 ? 'text-ios-orange' : 'text-ios-green'
                    )}
                  >
                    {percent.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="ios-card p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="text-ios-label-secondary">
                    {formatMoney(spent, preferences)} / {formatMoney(budgetAmount, preferences)}
                  </span>
                  <span className={cn('font-semibold', overBudget ? 'text-ios-red' : 'text-ios-label-tertiary')}>
                    {percent.toFixed(1)}%
                  </span>
                </div>
                <Progress
                  value={Math.min(100, Math.max(0, percent))}
                  label={`งบ ${category?.name ?? ''} ใช้ไป ${percent.toFixed(1)}%`}
                  indicatorClassName={
                    overBudget ? 'bg-ios-red' : percent > 90 ? 'bg-ios-orange' : 'bg-ios-green'
                  }
                  className="h-2"
                />
                <p className="mt-2 flex items-center gap-1 text-[11px] text-ios-label-tertiary">
                  {trendAmount >= 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5 text-ios-red" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5 text-ios-green" />
                  )}
                  {trendText}
                </p>
              </div>

              {/* Top payees */}
              <div className="ios-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-ios-gray-5 px-3 py-2 dark:border-gray-800">
                  <PieChart className="h-3.5 w-3.5 text-ios-purple" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                    ผู้รับ/จ่ายสูงสุด
                  </p>
                </div>
                {topPayees.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-ios-label-tertiary">ยังไม่มีรายการใช้จ่าย</p>
                ) : (
                  <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                    {topPayees.map((payee) => (
                      <li key={payee.payeeId} className="flex items-center gap-2 px-3 py-2">
                        <EntityAvatar
                          image={payee.image}
                          fallback="🏪"
                          size="xs"
                          className="h-6 w-6 text-[10px]"
                        />
                        <span className="min-w-0 flex-1 truncate text-xs text-ios-label-primary">{payee.name}</span>
                        <span className="shrink-0 text-xs font-semibold text-ios-label-primary">
                          {formatMoney(payee.amount, preferences)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Transactions */}
              <div className="ios-card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-ios-gray-5 px-3 py-2 dark:border-gray-800">
                  <TrendingUp className="h-3.5 w-3.5 text-ios-blue" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                    รายการใช้จ่ายในเดือนนี้ ({entries.length})
                  </p>
                </div>
                {entries.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-ios-label-tertiary">
                    ยังไม่มีรายการใช้จ่ายในเดือนนี้
                  </p>
                ) : (
                  <ul className="max-h-72 divide-y divide-ios-gray-5 overflow-y-auto dark:divide-gray-800">
                    {entries.slice(0, 20).map(({ tx, amount }, index) => {
                      const payee = payees.find((item) => item.id === tx.payeeId)
                      const account = accounts.find((item) => item.id === tx.accountId)
                      const isSplit = (tx.splits?.length ?? 0) > 1
                      return (
                        <li key={`${tx.id}-${index}`}>
                          <button
                            type="button"
                            onClick={() => setDetailTx(tx)}
                            className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                          >
                            <EntityAvatar
                              image={payee?.image ?? category?.image}
                              fallback={payee ? '🏪' : '🧾'}
                              color={payee ? undefined : '#ff3b30'}
                              size="xs"
                              className="mt-0.5 h-6 w-6 text-[10px]"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-[11px] text-ios-label-tertiary">
                                {new Date(tx.date).toLocaleDateString('th-TH', {
                                  day: '2-digit',
                                  month: 'short',
                                })}
                              </span>
                              <span className="block truncate text-xs font-medium text-ios-label-primary">
                                {payee?.name ?? 'ไม่ระบุผู้รับ/จ่าย'}
                                {isSplit ? ' · รายการแยกหมวด' : ''}
                              </span>
                              <span className="block truncate text-[11px] text-ios-label-tertiary">
                                {tx.note || 'ค่าใช้จ่าย'} · จ่ายจาก {account?.name ?? 'ไม่ระบุบัญชี'}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-ios-label-primary">
                              {formatMoney(amount, preferences)}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                {entries.length > 20 && (
                  <p className="border-t border-ios-gray-5 px-3 py-2 text-center text-[11px] text-ios-label-tertiary dark:border-gray-800">
                    แสดง 20 จาก {entries.length} รายการ
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-ios-label-tertiary">
              ไม่พบงบประมาณสำหรับหมวดนี้ในเดือนที่เลือก
            </p>
          )}

          <div className="flex justify-end">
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
