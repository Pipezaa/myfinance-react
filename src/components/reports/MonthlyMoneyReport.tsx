import { useMemo, useState } from 'react'
import { CalendarClock, CheckCircle2, Sparkles, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useData } from '@/lib/store'
import {
  accountBalance,
  budgetStatuses,
  creditCardSummary,
  creditUsed,
} from '@/lib/analytics'
import { formatMoney, monthLabel } from '@/lib/format'
import { BudgetPeriodPicker } from '@/components/common/BudgetPeriodPicker'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { RecurringTransactions } from '@/components/reports/RecurringTransactions'

function prevMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month) return monthKey
  const date = new Date(year, month - 2, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function txCategoryTotals(transactions: ReturnType<typeof useData>['transactions'], monthKey: string): Map<string, number> {
  const totals = new Map<string, number>()
  transactions.forEach((tx) => {
    if (tx.type !== 'expense' || !tx.date.startsWith(monthKey)) return
    const add = (categoryId: string | undefined, amount: number) => {
      if (!categoryId) return
      totals.set(categoryId, (totals.get(categoryId) ?? 0) + amount)
    }
    if (tx.splits?.length) tx.splits.forEach((split) => add(split.categoryId, split.amount))
    else add(tx.categoryId, tx.amount)
  })
  return totals
}

/** Monthly money report: financial health score, top category moves, due bills, near-limit budgets. */
export function MonthlyMoneyReport() {
  const data = useData()
  const { transactions, accounts, categories, liabilities, preferences, budgets } = data
  const [monthKey, setMonthKey] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })

  const report = useMemo(() => {
    const monthTx = transactions.filter((tx) => tx.date.startsWith(monthKey))
    const income = monthTx.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0)
    const expense = monthTx.filter((tx) => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0)
    const net = income - expense
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0

    const prev = prevMonthKey(monthKey)
    const prevTotals = txCategoryTotals(transactions, prev)
    const currentTotals = txCategoryTotals(transactions, monthKey)
    const changes = [...currentTotals.entries()]
      .map(([categoryId, amount]) => {
        const previous = prevTotals.get(categoryId) ?? 0
        return {
          categoryId,
          name: categories.find((item) => item.id === categoryId)?.name ?? 'อื่น ๆ',
          color: categories.find((item) => item.id === categoryId)?.color || '#8e8e93',
          current: amount,
          previous,
          diff: amount - previous,
        }
      })
      .filter((item) => item.previous > 0 && Math.abs(item.diff) > 1)
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
      .slice(0, 4)

    const goals = budgetStatuses(data, monthKey)
    const overBudgets = goals.filter((goal) => goal.percent > 100)
    const nearBudgets = goals.filter((goal) => goal.percent >= 80)

    const cash = accounts
      .filter((account) => account.status === 'Active' && account.type !== 'credit' && account.type !== 'investment')
      .reduce((sum, account) => sum + accountBalance(data, account.id), 0)
    const cashMonths = expense > 0 ? cash / expense : cash > 0 ? 6 : 0

    const cards = accounts.filter((account) => account.type === 'credit' && account.status === 'Active')
    let maxUtilization = 0
    const dueBills: Array<{ id: string; name: string; amount: number; day: number; kind: string }> = []
    cards.forEach((card) => {
      const limit = card.creditLimit ?? 0
      const used = creditUsed(data, card.id)
      if (limit > 0) maxUtilization = Math.max(maxUtilization, (used / limit) * 100)
      const summary = creditCardSummary(data, card)
      if (summary.outstandingBalance > 0.005) {
        dueBills.push({
          id: `card-${card.id}`,
          name: card.name,
          amount: summary.outstandingBalance,
          day: summary.dueDate.getDate(),
          kind: 'บัตรเครดิต',
        })
      }
    })
    liabilities
      .filter((item) => item.status === 'Active' && item.remaining > 0.005)
      .forEach((item) => {
        dueBills.push({
          id: `loan-${item.id}`,
          name: item.name,
          amount: Math.min(item.remaining, item.monthly || item.remaining),
          day: item.dueDay || 1,
          kind: 'หนี้สิน',
        })
      })
    dueBills.sort((a, b) => a.day - b.day)

    const savingsScore = Math.max(0, Math.min(35, (savingsRate / Math.max(10, preferences.savingsGoal || 20)) * 35))
    const budgetScore = Math.max(0, 25 - overBudgets.length * 9 - goals.filter((goal) => goal.percent >= 80 && goal.percent <= 100).length * 2)
    const creditScore = maxUtilization <= 30 ? 20 : maxUtilization <= 50 ? 15 : maxUtilization <= 80 ? 8 : 0
    const bufferScore = Math.min(20, cashMonths * 5)
    const score = Math.round(savingsScore + budgetScore + creditScore + bufferScore)
    const grade = score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D'
    const gradeText =
      grade === 'A' ? 'การเงินแข็งแรงมาก' : grade === 'B' ? 'โดยรวมดี ยังมีจุดปรับได้' : grade === 'C' ? 'ควรวางแผนรายจ่ายเพิ่ม' : 'ต้องดูแลการเงินเร่งด่วน'

    return {
      monthTx,
      income,
      expense,
      net,
      savingsRate,
      changes,
      goals,
      overBudgets,
      nearBudgets,
      cash,
      cashMonths,
      maxUtilization,
      dueBills,
      score,
      grade,
      gradeText,
      prev,
    }
  }, [data, transactions, accounts, categories, liabilities, preferences, budgets, monthKey])

  const scoreColor = report.score >= 80 ? 'text-ios-green' : report.score >= 65 ? 'text-ios-blue' : report.score >= 50 ? 'text-ios-orange' : 'text-ios-red'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BudgetPeriodPicker value={monthKey} onChange={setMonthKey} />
          <span className="text-xs text-ios-label-tertiary">เปรียบเทียบกับ {monthLabel(report.prev)}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="ios-card p-4 lg:col-span-1">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
              <Sparkles className="h-4 w-4 text-ios-purple" />
              สุขภาพการเงิน
            </h3>
            <span className="text-[10px] text-ios-label-tertiary">จากข้อมูลเดือน {monthLabel(monthKey)}</span>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <div className={cn('flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-current text-3xl font-black', scoreColor)}>
              {report.grade}
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-bold text-ios-label-primary">{report.score}<span className="text-sm font-medium text-ios-label-tertiary">/100</span></p>
              <p className="mt-0.5 text-xs font-medium text-ios-label-secondary">{report.gradeText}</p>
            </div>
          </div>
          <ul className="mt-3 space-y-1.5 text-[11px] text-ios-label-secondary">
            <li className="flex justify-between gap-2"><span>อัตราการออม</span><span className="font-semibold text-ios-label-primary">{report.savingsRate}% (เป้า {preferences.savingsGoal}%)</span></li>
            <li className="flex justify-between gap-2"><span>งบประมาณเกิน</span><span className={report.overBudgets.length ? 'font-semibold text-ios-red' : 'font-semibold text-ios-green'}>{report.overBudgets.length} หมวด</span></li>
            <li className="flex justify-between gap-2"><span>ใช้เครดิตสูงสุด</span><span className="font-semibold text-ios-label-primary">{report.maxUtilization.toFixed(0)}%</span></li>
            <li className="flex justify-between gap-2"><span>เงินสดสำรอง</span><span className="font-semibold text-ios-label-primary">{report.cashMonths >= 12 ? '12+' : report.cashMonths.toFixed(1)} เดือน</span></li>
          </ul>
        </div>

        <div className="ios-card p-4 lg:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
            <Wallet className="h-4 w-4 text-ios-blue" />
            สรุปรายรับ–รายจ่าย
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'รายรับ', value: formatMoney(report.income, preferences), tone: 'text-ios-green' },
              { label: 'รายจ่าย', value: formatMoney(report.expense, preferences), tone: 'text-ios-red' },
              { label: 'สุทธิ', value: formatMoney(report.net, preferences, { sign: true }), tone: report.net >= 0 ? 'text-ios-blue' : 'text-ios-red' },
              { label: 'ออม', value: `${report.savingsRate}%`, tone: 'text-ios-purple' },
            ].map((item) => (
              <div key={item.label} className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
                <p className="text-[10px] text-ios-label-tertiary">{item.label}</p>
                <p className={cn('mt-0.5 truncate text-base font-bold', item.tone)}>{item.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs font-medium text-ios-label-secondary">หมวดที่เปลี่ยนมากที่สุดเทียบเดือนก่อน</p>
          {report.changes.length === 0 ? (
            <p className="mt-2 text-xs text-ios-label-tertiary">ยังไม่มีข้อมูลเดือนก่อนหน้าให้เปรียบเทียบ</p>
          ) : (
            <div className="mt-2 space-y-2">
              {report.changes.map((item) => {
                const up = item.diff > 0
                const width = Math.min(100, (Math.abs(item.diff) / Math.max(1, ...report.changes.map((row) => Math.abs(row.diff)))) * 100)
                return (
                  <div key={item.categoryId}>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-ios-label-primary">
                        {up ? <TrendingUp className="h-3.5 w-3.5 shrink-0 text-ios-red" /> : <TrendingDown className="h-3.5 w-3.5 shrink-0 text-ios-green" />}
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className={up ? 'shrink-0 font-semibold text-ios-red' : 'shrink-0 font-semibold text-ios-green'}>
                        {up ? '+' : '−'}{formatMoney(Math.abs(item.diff), preferences)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ios-gray-5">
                      <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: up ? '#ff3b30' : '#34c759' }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="ios-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
            <CalendarClock className="h-4 w-4 text-ios-orange" />
            บิลและหนี้ที่ต้องจ่าย
          </h3>
          {report.dueBills.length === 0 ? (
            <p className="mt-3 flex items-center gap-2 text-xs text-ios-label-tertiary"><CheckCircle2 className="h-4 w-4 text-ios-green" /> ไม่มีบิลหรือหนี้ค้างชำระ</p>
          ) : (
            <ul className="mt-2 divide-y divide-ios-gray-5 dark:divide-gray-800">
              {report.dueBills.map((bill) => (
                <li key={bill.id} className="flex items-center gap-2.5 py-2">
                  <span className="flex h-8 w-8 shrink-0 flex-col items-center justify-center rounded-lg bg-ios-orange/10 text-[9px] font-bold text-ios-orange">
                    <span className="text-[11px] leading-none">{bill.day}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ios-label-primary">{bill.name}</p>
                    <p className="text-[10px] text-ios-label-tertiary">{bill.kind}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-ios-label-primary">{formatMoney(bill.amount, preferences)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="ios-card p-4">
          <h3 className="text-sm font-semibold text-ios-label-primary">งบประมาณใกล้เต็ม / เกินงบ</h3>
          {report.nearBudgets.length === 0 ? (
            <p className="mt-3 text-xs text-ios-label-tertiary">
              {report.goals.length === 0 ? 'ยังไม่มีงบประมาณในเดือนนี้' : 'ทุกงบยังใช้ไม่ถึง 80%'}
            </p>
          ) : (
            <div className="mt-2 space-y-2.5">
              {report.nearBudgets.slice(0, 5).map((goal) => (
                <div key={goal.budget.id}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-medium text-ios-label-primary">{goal.category?.name}</span>
                    <span className={goal.over ? 'font-semibold text-ios-red' : 'font-semibold text-ios-orange'}>
                      {formatMoney(goal.spent, preferences)} / {formatMoney(goal.budget.amount, preferences)} ({goal.percent.toFixed(0)}%)
                    </span>
                  </div>
                  <Progress
                    value={Math.min(100, goal.percent)}
                    indicatorClassName={goal.over ? 'bg-ios-red' : 'bg-ios-orange'}
                    className="mt-1 h-1.5"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <RecurringTransactions />
    </div>
  )
}
