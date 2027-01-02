import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import { useDrilldown } from '@/components/reports/DrilldownProvider'
import { useBudgetDetail } from '@/components/budgets/BudgetDetailProvider'
import { useSpecialDrilldown, type SpecialDrilldownRow } from '@/components/common/SpecialDrilldownProvider'
import { CountUp } from '@/components/common/CountUp'
import { Sparkline } from '@/components/common/Sparkline'
import { DeferMount } from '@/components/common/DeferMount'
import { BankSummaryCard } from '@/components/dashboard/BankSummaryCard'
import { ProgressRing } from '@/components/common/ProgressRing'
import { AnimatedSegmentedControl } from '@/components/common/AnimatedSegmentedControl'
import { useCelebration } from '@/components/common/CelebrationProvider'
import {
  accountBalance,
  accountBalanceAsOf,
  assetStats,
  autoTrendBucket,
  budgetStatuses,
  cardCycle,
  categoryBreakdown,
  creditCardSummary,
  creditUsed,
  customDateRange,
  dailyTotals,
  filterTransactions,
  latestRecordedTransactions,
  periodRange,
  rangeFromKey,
  sumTransactions,
  trendTotals,
  type Period,
} from '@/lib/analytics'
import { formatMoney, currentMonthKey, formatPrice, formatShortDate, toISODate, todayISO } from '@/lib/format'
import { buildCashFlowForecast } from '@/lib/forecast'
import { withViewTransition } from '@/lib/viewTransition'
import type { Transaction } from '@/lib/types'
import { categoryLabelForTx, primaryCategoryForTx, ACCOUNT_TYPE_LABELS } from '@/lib/types'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { DonutChart, type DonutSlice } from '@/components/charts/DonutChart'
import { TrendChart, type TrendPoint } from '@/components/charts/TrendChart'
import { WaterfallChart, type WaterfallStep } from '@/components/charts/WaterfallChart'
import { CreditDueCard } from '@/components/dashboard/CreditDueCard'
import { LiabilityDueCard } from '@/components/dashboard/LiabilityDueCard'
import { SafeToSpendCard } from '@/components/dashboard/SafeToSpendCard'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { CustomDateRangeFields } from '@/components/common/CustomDateRangeFields'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { InvestmentDialog } from '@/components/investments/InvestmentDialogs'
import { FinancialCalendar } from '@/components/calendar/FinancialCalendar'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CreditCard,
  GripVertical,
  Lightbulb,
  PiggyBank,
  Settings2,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react'

type DashboardPeriod = Period | 'custom'

const PERIODS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: 'day', label: 'วัน' },
  { value: 'week', label: 'สัปดาห์' },
  { value: 'month', label: 'เดือน' },
  { value: 'year', label: 'ปี' },
  { value: 'custom', label: 'กำหนดเอง' },
]

/** Responsive spans: 1 col mobile, 2 cols tablet, 12 cols desktop. */
const WIDGET_LAYOUT: Record<string, string> = {
  hero: 'md:col-span-2 lg:col-span-8',
  bank: 'md:col-span-2 lg:col-span-4',
  quick: 'md:col-span-2 lg:col-span-12',
  stats: 'md:col-span-2 lg:col-span-12',
  creditDue: 'lg:col-span-6',
  liabilityDue: 'lg:col-span-6',
  safeToSpend: 'lg:col-span-6',
  forecast: 'lg:col-span-6',
  budget: 'lg:col-span-12',
  charts: 'md:col-span-2 lg:col-span-12',
  waterfall: 'md:col-span-2 lg:col-span-12',
  calendar: 'lg:col-span-6',
  recent: 'lg:col-span-6',
  cards: 'lg:col-span-6',
}

const WIDGET_LABELS: Record<string, string> = {
  hero: 'ยอดคงเหลือ',
  bank: 'เงินในบัญชี',
  quick: 'เมนูด่วน',
  stats: 'สรุปช่วงเวลา',
  creditDue: 'บัตรครบกำหนด',
  liabilityDue: 'หนี้ถึงกำหนด',
  safeToSpend: 'เงินใช้ได้จริง',
  forecast: 'คาดการณ์เงินสด',
  budget: 'งบประมาณ',
  charts: 'กราฟ',
  waterfall: 'กระแสเงินสด (Waterfall)',
  calendar: 'ปฏิทินธุรกรรม',
  cards: 'บัตรเครดิต',
  recent: 'รายการล่าสุด',
}

/** Placeholder heights used until a below-the-fold widget mounts (avoids layout jumps). */
const WIDGET_MIN_HEIGHT: Record<string, number> = {
  bank: 280,
  budget: 300,
  charts: 420,
  waterfall: 380,
  calendar: 420,
  recent: 320,
  cards: 260,
  safeToSpend: 200,
  forecast: 200,
}

/** Current time; wrapped so renders stay pure for the compiler. */
function currentDate(): Date {
  return new Date()
}

/** Whole days until `to`; negative once the date has passed (overdue bills). */
function daysUntilDate(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / 86_400_000)
}

/** Next occurrence of a monthly due day (clamped to 28 so every month works). */
function nextDueDate(dueDay: number, now = new Date()): Date {
  const day = Math.min(Math.max(dueDay || 1, 1), 28)
  const due = new Date(now.getFullYear(), now.getMonth(), day, 23, 59, 59, 999)
  if (due.getTime() < now.getTime()) due.setMonth(due.getMonth() + 1)
  return due
}

export function Dashboard() {
  const navigate = useNavigate()
  const data = useData()
  const { transactions, categories, accounts, liabilities, preferences } = data
  const { openAdd } = useTxDialog()
  const { openDrilldown } = useDrilldown()
  const { openBudgetDetail } = useBudgetDetail()
  const { openSpecialDrilldown } = useSpecialDrilldown()
  const { celebrate } = useCelebration()

  const [period, setPeriod] = useState<DashboardPeriod>('month')
  const [customStart, setCustomStart] = useState(() => {
    const now = new Date()
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1))
  })
  const [customEnd, setCustomEnd] = useState(() => todayISO())
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)
  const widgetListRef = useRef<HTMLDivElement>(null)
  const [investmentOpen, setInvestmentOpen] = useState(false)
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  // Widgets only get a view-transition name while a reorder is being animated,
  // so the theme crossfade still treats the page as one snapshot.
  const [widgetTransitionNames, setWidgetTransitionNames] = useState(false)

  const animateOrder = (apply: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia('(min-width: 768px)').matches) {
      apply()
      return
    }
    flushSync(() => setWidgetTransitionNames(true))
    void withViewTransition(apply, 'widgets').finally(() => setWidgetTransitionNames(false))
  }

  const range = useMemo(
    () => (period === 'custom' ? customDateRange(customStart, customEnd) : periodRange(period)),
    [period, customStart, customEnd]
  )
  const periodTx = useMemo(
    () => filterTransactions(transactions, { range }).sort((a, b) => b.date.localeCompare(a.date)),
    [transactions, range]
  )

  const income = sumTransactions(periodTx, 'income')
  const expense = sumTransactions(periodTx, 'expense')
  const cash = accounts
    .filter((account) => account.type !== 'credit' && account.type !== 'investment')
    .reduce((sum, account) => sum + accountBalance(data, account.id), 0)
  const investmentValue = data.assets.reduce((sum, asset) => sum + assetStats(data, asset).value, 0)
  const cardDebt = accounts
    .filter((account) => account.type === 'credit')
    .reduce((sum, account) => sum + creditUsed(data, account.id), 0)
  const netWorth = cash + investmentValue - cardDebt
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : 0
  const savingsGoal = Math.min(100, Math.max(0, preferences.savingsGoal || 0))
  const goals = budgetStatuses(data)

  // Bills that must be paid on the card's upcoming due date.
  const creditDue = useMemo(() => {
    const now = currentDate()
    const rows = accounts
      .filter((account) => account.type === 'credit' && account.status === 'Active')
      .map((card) => {
        const summary = creditCardSummary(data, card, now)
        const cycle = cardCycle(card.cutoffDay ?? 0, card.dueDay ?? 0, now)
        return {
          id: card.id,
          name: card.name,
          image: card.image,
          amount: summary.outstandingBalance,
          unbilled: summary.unbilledBalance,
          dueDate: cycle.dueDate,
          daysLeft: daysUntilDate(now, cycle.dueDate),
          limit: summary.creditLimit,
        }
      })
      .filter((row) => row.amount > 0.005 || row.unbilled > 0.005)
      .sort((a, b) => a.daysLeft - b.daysLeft)
    return { rows, total: rows.reduce((sum, row) => sum + row.amount, 0) }
  }, [accounts, data])

  // Loan installments due within the next 30 days.
  const liabilityDue = useMemo(() => {
    const now = currentDate()
    const rows = liabilities
      .filter((item) => item.status === 'Active' && item.remaining > 0.005)
      .map((item) => {
        const dueDate = nextDueDate(item.dueDay, now)
        return {
          id: item.id,
          name: item.name,
          amount: item.monthly,
          remaining: item.remaining,
          rate: item.rate,
          dueDate,
          daysLeft: daysUntilDate(now, dueDate),
          paidPercent:
            item.principal > 0
              ? ((item.principal - item.remaining) / item.principal) * 100
              : 0,
        }
      })
      .filter((row) => row.daysLeft <= 30 && row.amount > 0.005)
      .sort((a, b) => a.daysLeft - b.daysLeft)
    return { rows, total: rows.reduce((sum, row) => sum + row.amount, 0) }
  }, [liabilities])

  const safeToSpend = cash - creditDue.total - liabilityDue.total

  const forecast = useMemo(() => buildCashFlowForecast(data, 30), [data])



  // Cash bridge for the selected period: start → income/expense/debt/investment → end.
  const waterfallSteps = useMemo<WaterfallStep[]>(() => {
    const cashAccounts = accounts.filter(
      (account) => account.type !== 'credit' && account.type !== 'investment'
    )
    const cashIds = new Set(cashAccounts.map((account) => account.id))
    const debtIds = new Set(liabilities.map((item) => `liability_${item.id}`))
    const investIds = new Set(
      accounts.filter((account) => account.type === 'investment').map((account) => account.id)
    )
    accounts.forEach((account) => {
      if (account.type === 'credit') debtIds.add(account.id)
    })

    const start = cashAccounts.reduce(
      (sum, account) =>
        sum + accountBalanceAsOf(data, account.id, new Date(range.start.getTime() - 1)),
      0
    )
    const end = cashAccounts.reduce(
      (sum, account) => sum + accountBalanceAsOf(data, account.id, range.end),
      0
    )

    let cashIncome = 0
    let cashExpense = 0
    let debtNet = 0
    let investNet = 0

    periodTx.forEach((tx) => {
      if (tx.type === 'income' && cashIds.has(tx.accountId)) cashIncome += tx.amount
      if (tx.type === 'expense' && cashIds.has(tx.accountId)) cashExpense += tx.amount
      if (tx.type !== 'transfer') return
      const from = tx.accountId
      const to = tx.toAccountId ?? ''
      if (cashIds.has(from) && debtIds.has(to)) debtNet += tx.amount
      else if (debtIds.has(from) && cashIds.has(to)) debtNet -= tx.amount
      else if (cashIds.has(from) && investIds.has(to)) investNet += tx.amount
      else if (investIds.has(from) && cashIds.has(to)) investNet -= tx.amount
    })

    // Anything that moves cash but is not income/expense/debt/investment
    // (transfers to receivables, corrections) keeps the bridge balanced.
    const other = end - start - cashIncome + cashExpense + debtNet + investNet

    const steps: WaterfallStep[] = []
    steps.push({
      label: 'เงินสดเริ่มต้น',
      shortLabel: 'เริ่มต้น',
      value: start,
      kind: 'total',
      detail: 'ยอดคงเหลือ ณ วันเริ่มช่วง',
    })

    if (Math.abs(cashIncome) > 0.005) {
      steps.push({
        label: 'รายรับเข้าเงินสด',
        shortLabel: 'รายรับ',
        value: cashIncome,
        kind: 'change',
      })
    }
    if (Math.abs(cashExpense) > 0.005) {
      steps.push({
        label: 'รายจ่ายจากเงินสด',
        shortLabel: 'รายจ่าย',
        value: -cashExpense,
        kind: 'change',
      })
    }
    if (Math.abs(debtNet) > 0.005) {
      steps.push({
        label: debtNet > 0 ? 'ชำระบัตรเครดิต/หนี้สิน' : 'รับเงินจากบัตร/หนี้',
        shortLabel: debtNet > 0 ? 'หนี้' : 'รับหนี้',
        value: -debtNet,
        kind: 'change',
      })
    }
    if (Math.abs(investNet) > 0.005) {
      steps.push({
        label: investNet > 0 ? 'ซื้อสินทรัพย์ลงทุน' : 'ขายสินทรัพย์ลงทุน',
        shortLabel: investNet > 0 ? 'ลงทุน' : 'ขายลงทุน',
        value: -investNet,
        kind: 'change',
      })
    }
    if (Math.abs(other) > 0.5) {
      steps.push({
        label: 'โอน/รายการอื่น ๆ',
        shortLabel: 'อื่น ๆ',
        value: other,
        kind: 'change',
        detail: 'รายการโอนที่เหลือในช่วงนี้',
      })
    }

    steps.push({
      label: 'เงินสดคงเหลือ',
      shortLabel: 'คงเหลือ',
      value: end,
      kind: 'total',
      detail: 'ยอดคงเหลือ ณ วันสิ้นช่วง',
    })

    return steps
  }, [accounts, liabilities, periodTx, range, data])

  // Compare this period's net cash flow with the previous equivalent period.
  const previousRange = useMemo(() => {
    if (period === 'all') return null
    if (period === 'custom') {
      const length = range.end.getTime() - range.start.getTime()
      return {
        start: new Date(range.start.getTime() - length - 86_400_000),
        end: new Date(range.start.getTime() - 1),
      }
    }
    const anchor = new Date(range.start)
    anchor.setDate(anchor.getDate() - 1)
    return periodRange(period as Period, anchor)
  }, [period, range])

  const previousFlow = useMemo(() => {
    if (!previousRange) return null
    const prevTx = filterTransactions(transactions, { range: previousRange })
    return sumTransactions(prevTx, 'income') - sumTransactions(prevTx, 'expense')
  }, [transactions, previousRange])

  const currentFlow = income - expense
  const flowChange = previousFlow === null ? null : currentFlow - previousFlow

  const previousSavingsRate = useRef(savingsRate)
  const celebratedSavingsKey = useRef<string | null>(null)
  useEffect(() => {
    const previous = previousSavingsRate.current
    previousSavingsRate.current = savingsRate
    if (savingsGoal <= 0 || income <= 0) return
    if (previous >= savingsGoal || savingsRate < savingsGoal) return

    const key = `${currentMonthKey()}:${savingsGoal}`
    if (celebratedSavingsKey.current === key) return
    celebratedSavingsKey.current = key
    celebrate('ถึงเป้าออมแล้ว! 🎉')
  }, [celebrate, income, savingsGoal, savingsRate])

  const expenseBreakdown = useMemo(
    () => categoryBreakdown(periodTx, categories, 'expense'),
    [periodTx, categories]
  )

  const donutData = useMemo<DonutSlice[]>(
    () =>
      expenseBreakdown.slice(0, 7).map((row) => ({
        id: row.categoryId,
        name: row.name,
        value: row.amount,
        color: row.color,
        category: categories.find((category) => category.id === row.categoryId),
      })),
    [expenseBreakdown, categories]
  )

  const trend = useMemo<TrendPoint[]>(() => {
    // The chart follows the selected period; day/week keep a 7-day context for readability.
    if (period === 'day' || period === 'week') {
      return dailyTotals(transactions, 7)
    }
    return trendTotals(transactions, autoTrendBucket(range), range)
  }, [transactions, period, range])

  const trendSubtitle =
    period === 'day' || period === 'week'
      ? '7 วันล่าสุด'
      : period === 'month'
        ? 'รายวันในเดือนนี้'
        : period === 'year'
          ? 'รายเดือนในปีนี้'
          : 'ตามช่วงที่เลือก'

  const recent = useMemo(
    // Order by when the row was saved on the server, not by the transaction date.
    () => latestRecordedTransactions(transactions, 6),
    [transactions]
  )

  const cards = accounts.filter((account) => account.type === 'credit' && account.status === 'Active')

  const openCategory = (categoryId: string, name: string) =>
    openDrilldown({
      title: `รายจ่าย ${name}`,
      type: 'expense',
      categoryId,
      range,
    })

  const openTx = (tx: Transaction) => setDetailTx(tx)

  const openInvestmentSummary = () => {
    const rows: SpecialDrilldownRow[] = []
    data.assets
      .filter((asset) => asset.status === 'Active')
      .forEach((asset) => {
        const stats = assetStats(data, asset)
        if (stats.value <= 0.005) return
        rows.push({
          id: asset.id,
          date: stats.latestDate ?? todayISO(),
          title: asset.name,
          subtitle: [asset.type, asset.symbol].filter(Boolean).join(' • '),
          meta: [
            `${stats.units.toLocaleString('en-US', { maximumFractionDigits: 4 })} หน่วย`,
            `@ ${formatPrice(stats.price, preferences)}`,
            `P/L ${stats.gain >= 0 ? '+' : '-'}${formatMoney(Math.abs(stats.gain), preferences)}`,
          ],
          amount: stats.value,
          image: asset.image,
          fallback: '📈',
          tone: 'neutral',
        })
      })
    rows.sort((a, b) => b.amount - a.amount)
    openSpecialDrilldown({
      title: 'สรุปการลงทุน',
      description: `มูลค่าตามราคาล่าสุด • ${rows.length} สินทรัพย์`,
      totalLabel: 'มูลค่าพอร์ต',
      total: investmentValue,
      totalTone: 'neutral',
      rows,
      emptyText: 'ยังไม่มีสินทรัพย์ในพอร์ต',
    })
  }

  const openCashSummary = () => {
    const rows: SpecialDrilldownRow[] = accounts
      .filter((account) => account.type !== 'credit' && account.type !== 'investment')
      .map((account) => ({
        id: account.id,
        date: '',
        title: account.name,
        subtitle: [ACCOUNT_TYPE_LABELS[account.type], account.status === 'Inactive' ? 'ปิดใช้งาน' : undefined]
          .filter(Boolean)
          .join(' • '),
        amount: accountBalance(data, account.id),
        image: account.image,
        fallback: account.type === 'cash' ? '💵' : account.type === 'savings' ? '🐷' : account.type === 'receivable' ? '🤝' : '🏦',
        tone: 'neutral' as SpecialDrilldownRow['tone'],
      }))
      .sort((a, b) => b.amount - a.amount)

    openSpecialDrilldown({
      title: 'สรุปเงินสดและบัญชี',
      description: `${rows.length} บัญชี • ยอดคงเหลือรวม`,
      totalLabel: 'เงินสดรวม',
      total: cash,
      totalTone: 'neutral',
      rows,
      emptyText: 'ยังไม่มีบัญชีเงินสด',
    })
  }

  const openCardDebtSummary = () => {    const rows: SpecialDrilldownRow[] = accounts
      .filter((account) => account.type === 'credit')
      .map((card) => {
        const used = creditUsed(data, card.id)
        const limit = card.creditLimit ?? 0
        const percent = limit > 0 ? Math.round((used / limit) * 100) : 0
        return {
          id: card.id,
          date: todayISO(),
          title: card.name,
          subtitle: `ใช้ไป ${percent}% • ครบกำหนดวันที่ ${card.dueDay ?? '-'}`,
          meta: [`ใช้ ${formatMoney(used, preferences)}`, `วงเงิน ${formatMoney(limit, preferences)}`],
          amount: used,
          image: card.image,
          fallback: '💳',
          tone: (used > 0 ? 'expense' : 'neutral') as SpecialDrilldownRow['tone'],
        }
      })
      .filter((row) => row.amount > 0.005)
      .sort((a, b) => b.amount - a.amount)
    openSpecialDrilldown({
      title: 'สรุปยอดค้างบัตรเครดิต',
      description: `${rows.length} ใบ • ยอดใช้จ่ายคงค้าง`,
      totalLabel: 'ยอดค้างรวม',
      total: cardDebt,
      totalTone: 'expense',
      rows,
      emptyText: 'ไม่มีบัตรที่มียอดค้าง',
    })
  }

  const hero = (
    <div
      key="hero"
      style={{
        backgroundImage:
          'linear-gradient(135deg, var(--color-ios-blue) 0%, color-mix(in srgb, var(--color-ios-blue) 62%, #111827) 58%, color-mix(in srgb, var(--color-ios-blue) 30%, #111827) 100%)',
      }}
      className="hero-surface relative overflow-hidden rounded-ios-xl p-4 text-white shadow-ios-lg sm:p-5"
    >
      <div className="hero-mesh pointer-events-none absolute inset-0" aria-hidden="true" />
      <span className="hero-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="hero-orb hero-orb-1 pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full" />
      <div className="hero-orb hero-orb-2 pointer-events-none absolute -bottom-20 -left-10 h-52 w-52 rounded-full" />

      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-white/70">ยอดเงินคงเหลือ</p>
          <p className="hero-amount mt-1 truncate text-3xl font-bold tracking-tight">
            <CountUp value={netWorth} format={(next) => formatMoney(next, preferences)} />
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-white/70">
            <span>กระแสเงินสดสุทธิ {formatMoney(currentFlow, preferences, { sign: true })}</span>
            {flowChange !== null && Math.abs(flowChange) > 0.005 && (
              <>
                <span
                  className={cn(
                    'hero-change rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white',
                    flowChange >= 0 ? 'bg-ios-green/25' : 'bg-ios-red/30'
                  )}
                  title={`ช่วงก่อน ${formatMoney(previousFlow ?? 0, preferences, { sign: true })}`}
                >
                  {flowChange >= 0 ? '↑' : '↓'} {formatMoney(Math.abs(flowChange), preferences)}
                </span>
                <span className="text-white/50">เทียบช่วงก่อน</span>
              </>
            )}
          </div>
          <div className="no-scrollbar mt-1 flex items-center gap-1.5 overflow-x-auto text-xs text-white/70 sm:flex-wrap sm:overflow-visible">
            <button
              type="button"
              onClick={openCashSummary}
              title="ดูสรุปเงินสดและบัญชี"
              className="hero-chip inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
            >
              เงินสด {formatMoney(cash, preferences)}
              <ChevronRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={openInvestmentSummary}
              title="ดูสรุปการลงทุน"
              className="hero-chip inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
            >
              ลงทุน {formatMoney(investmentValue, preferences)}
              <ChevronRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={openCardDebtSummary}
              title="ดูสรุปยอดค้างบัตร"
              className="hero-chip inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
            >
              บัตร {formatMoney(cardDebt, preferences)}
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        </div>
        <span className="hero-icon flex h-11 w-11 shrink-0 items-center justify-center">
          <Wallet className="h-5 w-5" />
        </span>
      </div>

      <div className="relative mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="hero-stat px-2 py-2">
          <p className="text-[10px] text-white/70">รายรับ</p>
          <p className="truncate text-sm font-semibold">
            <CountUp value={income} format={(next) => formatMoney(next, preferences)} />
          </p>
        </div>
        <div className="hero-stat px-2 py-2">
          <p className="text-[10px] text-white/70">รายจ่าย</p>
          <p className="truncate text-sm font-semibold">
            <CountUp value={expense} format={(next) => formatMoney(next, preferences)} />
          </p>
        </div>
        <div className="hero-stat px-2 py-2">
          <p className="text-[10px] text-white/70">ออม</p>
          <p className="truncate text-sm font-semibold">
            <CountUp value={savingsRate} format={(next) => `${Math.round(next)}%`} />
          </p>
        </div>
      </div>

      <div className="relative mt-4 flex gap-2">
        <Button
          size="sm"
          onClick={() => openAdd('expense')}
          className="hero-action-primary flex-1"
        >
          เพิ่มรายการ
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => navigate('/transactions')}
          className="hero-action-secondary flex-1"
        >
          ดูรายการ
        </Button>
      </div>
    </div>
  )

  const quick = (
    <div key="quick" className="ios-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ios-label-primary">เมนูด่วน</h2>
        <button
          type="button"
          onClick={() => setCustomizeOpen(true)}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          <Settings2 className="h-3.5 w-3.5" />
          ปรับแต่ง
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: 'รายรับ', icon: ArrowUpRight, tone: 'bg-ios-green', onClick: () => openAdd('income') },
          { label: 'รายจ่าย', icon: ArrowDownRight, tone: 'bg-ios-red', onClick: () => openAdd('expense') },
          { label: 'โอนเงิน', icon: PiggyBank, tone: 'bg-ios-blue', onClick: () => openAdd('transfer') },
          { label: 'ลงทุน', icon: TrendingUp, tone: 'bg-ios-purple', onClick: () => setInvestmentOpen(true) },
        ].map((action) => {
          const Icon = action.icon
          return (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className={cn(
                'flex items-center gap-2 rounded-ios px-3 py-2.5 text-left text-white transition-transform active:scale-[0.98]',
                action.tone
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20">
                <Icon className="h-4 w-4" />
              </span>
              <span className="truncate text-sm font-semibold">{action.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )

  const incomeSeries = trend.map((point) => point.income)
  const expenseSeries = trend.map((point) => point.expense)
  let runningNet = 0
  const netSeries = trend.map((point) => {
    runningNet += point.income - point.expense
    return runningNet
  })
  const savingsSeries = trend.map((point) =>
    point.income > 0 ? ((point.income - point.expense) / point.income) * 100 : 0
  )
  const topExpense = expenseBreakdown[0]
  const topExpenseShare = topExpense && expense > 0 ? Math.round((topExpense.amount / expense) * 100) : 0

  const stats = (
    <div key="stats" className="space-y-3">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {([
          { label: 'รายรับ', value: income, kind: 'money', tone: 'text-ios-green', spark: incomeSeries },
          { label: 'รายจ่าย', value: expense, kind: 'money', tone: 'text-ios-red', spark: expenseSeries },
          { label: 'คงเหลือ', value: income - expense, kind: 'signed', tone: 'text-ios-blue', spark: netSeries },
          {
            label: 'ออม',
            value: savingsRate,
            kind: 'percent',
            tone:
              savingsRate >= savingsGoal
                ? 'text-ios-green'
                : savingsRate < 0
                  ? 'text-ios-red'
                  : 'text-ios-purple',
            hint: savingsGoal > 0 ? `เป้า ${savingsGoal}%` : undefined,
            spark: savingsSeries,
          },
        ] as Array<{
          label: string
          value: number
          kind: 'money' | 'signed' | 'percent'
          tone: string
          hint?: string
          spark: number[]
        }>).map((item) => (
          <div key={item.label} className="ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">{item.label}</p>
            {item.kind === 'percent' && item.value >= 0 ? (
              <>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <ProgressRing
                    value={item.value}
                    size={52}
                    stroke={5}
                    indicatorClassName={item.tone}
                  >
                    <CountUp
                      value={item.value}
                      format={(next) => `${Math.round(next)}%`}
                      className="text-[10px] font-bold"
                    />
                  </ProgressRing>
                  {item.hint && <p className="text-[10px] text-ios-label-tertiary">{item.hint}</p>}
                </div>
              </>
            ) : (
              <>
                <p className={cn('mt-0.5 truncate text-lg font-bold', item.tone)}>
                  <CountUp
                    value={item.value}
                    format={(next) =>
                      item.kind === 'percent'
                        ? `${Math.round(next)}%`
                        : formatMoney(next, preferences, { sign: item.kind === 'signed' })
                    }
                  />
                </p>
                {item.hint && <p className="mt-0.5 text-[10px] text-ios-label-tertiary">{item.hint}</p>}
              </>
            )}
            <Sparkline
              data={item.spark}
              className={cn('mt-1.5 h-6 w-full', item.tone)}
              label={`แนวโน้ม${item.label}`}
            />
          </div>
        ))}
      </div>
      {topExpense && (
        <div className="insight-strip flex items-center gap-3 rounded-ios border border-ios-blue/15 bg-gradient-to-r from-ios-blue/10 via-ios-purple/10 to-transparent px-3 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ios-blue/15 text-ios-blue">
            <Lightbulb className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ios-label-primary">
              ช่วงนี้ใช้กับ “{topExpense.name}” มากสุด {formatMoney(topExpense.amount, preferences)} ({topExpenseShare}%)
            </p>
            <p className="truncate text-[11px] text-ios-label-tertiary">
              คิดเป็น {topExpenseShare}% ของรายจ่ายทั้งหมดในช่วงที่เลือก
            </p>
          </div>
        </div>
      )}
    </div>
  )

  const budget = (
    <div key="budget" className="ios-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <Target className="h-4 w-4 text-ios-purple" />
          งบประมาณเดือนนี้
        </h2>
        <button
          type="button"
          onClick={() => navigate('/masters')}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          จัดการ
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {goals.length === 0 ? (
        <button
          type="button"
          onClick={() => navigate('/masters')}
          className="flex w-full items-center gap-2 rounded-ios bg-ios-bg-secondary p-3 text-left text-sm text-ios-label-secondary dark:bg-gray-900"
        >
          <Sparkles className="h-4 w-4 text-ios-purple" />
          ยังไม่มีงบประมาณ — แตะเพื่อวางแผนอัตโนมัติ
        </button>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {goals.slice(0, 4).map((item) => {
            const percent = Math.min(100, item.percent)
            return (
              <button
                key={item.budget.id}
                type="button"
                onClick={() =>
                  openBudgetDetail(
                    item.budget.categoryId,
                    /^\d{4}-\d{2}$/.test(item.budget.period) ? item.budget.period : currentMonthKey()
                  )
                }
                className="block w-full text-left"
              >
                <div className="flex items-center gap-2">
                  <CategoryAvatar category={item.category} size="xs" />
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-ios-label-primary">
                    {item.category?.name}
                  </span>
                  <span className={cn('text-xs', item.over ? 'text-ios-red' : 'text-ios-label-tertiary')}>
                    {formatMoney(item.spent, preferences)} / {formatMoney(item.budget.amount, preferences)}
                  </span>
                </div>
                <Progress
                  value={percent}
                  label={`งบ ${item.category?.name ?? ''} ใช้ไป ${Math.round(percent)}%`}
                  indicatorClassName={item.over ? 'bg-ios-red' : percent > 80 ? 'bg-ios-orange' : 'bg-ios-green'}
                  className="mt-1.5 h-1.5"
                />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )

  const charts = (
    <div key="charts" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="ios-card p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ios-label-primary">รายจ่ายตามหมวด</h2>
          <button
            type="button"
            onClick={() => openDrilldown({ title: 'รายจ่ายทั้งหมด', type: 'expense', range })}
            className="text-xs font-medium text-ios-blue"
          >
            ทั้งหมด
          </button>
        </div>
        <DonutChart
          data={donutData}
          preferences={preferences}
          centerLabel="รายจ่าย"
          collapsibleLegend
          onSelect={(slice) => openCategory(slice.id, slice.name)}
        />
      </div>

      <div className="ios-card p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ios-label-primary">กระแสเงินสด</h2>
          <span className="text-[10px] text-ios-label-tertiary">{trendSubtitle}</span>
        </div>
        <TrendChart
          data={trend}
          preferences={preferences}
          onSelect={(key, point) =>
            openDrilldown({
              title: `กระแสเงินสด ${point.fullLabel ?? key}`,
              type: 'all',
              range:
                point.startKey && point.endKey
                  ? customDateRange(point.startKey, point.endKey)
                  : rangeFromKey(key),
            })
          }
        />
      </div>
    </div>
  )

  const cardsWidget = (
    <div key="cards" className="ios-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <CreditCard className="h-4 w-4 text-ios-blue" />
          บัตรเครดิต
        </h2>
        <button
          type="button"
          onClick={() => navigate('/credit-cards')}
          className="text-xs font-medium text-ios-blue"
        >
          ดูทั้งหมด
        </button>
      </div>

      {cards.length === 0 ? (
        <p className="text-sm text-ios-label-tertiary">ยังไม่มีบัตรเครดิต</p>
      ) : (
        <div className="space-y-2">
          {cards.slice(0, 2).map((card) => {
            const used = creditUsed(data, card.id)
            const limit = card.creditLimit ?? 0
            const percent = limit > 0 ? Math.round((used / limit) * 100) : 0
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => navigate('/credit-cards')}
                className="block w-full rounded-ios bg-ios-bg-secondary p-3 text-left dark:bg-gray-900"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-ios-label-primary">{card.name}</span>
                  <span className="text-ios-label-tertiary">{percent}%</span>
                </div>
                <Progress
                  value={Math.min(100, percent)}
                  label={`วงเงินบัตร ${card.name} ใช้ไป ${percent}%`}
                  indicatorClassName={percent >= 80 ? 'bg-ios-red' : percent >= 50 ? 'bg-ios-orange' : 'bg-ios-green'}
                  className="mt-2 h-1.5"
                />
                <p className="mt-1 text-[11px] text-ios-label-tertiary">
                  ใช้ {formatMoney(used, preferences)} จาก {formatMoney(limit, preferences)}
                </p>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )

  const calendarWidget = (
    <div key="calendar" className="ios-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ios-label-primary">ปฏิทินธุรกรรม</h2>
        <button
          type="button"
          onClick={() => navigate('/reports')}
          className="text-xs font-medium text-ios-blue"
        >
          ดูรายงาน
        </button>
      </div>
      <FinancialCalendar
        compact
        onDayClick={(key) =>
          openDrilldown({
            title: `รายการ ${key}`,
            type: 'all',
            range: rangeFromKey(key),
          })
        }
      />
    </div>
  )

  const recentWidget = (
    <div key="recent" className="ios-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-ios-gray-5 p-4 dark:border-gray-800">
        <div>
          <h2 className="text-sm font-semibold text-ios-label-primary">รายการล่าสุด</h2>
          <p className="text-[10px] text-ios-label-tertiary">เรียงตามเวลาที่บันทึก</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/transactions')}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          ดูทั้งหมด
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {recent.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm text-ios-label-tertiary">ยังไม่มีรายการ</p>
          <Button className="mt-3" onClick={() => openAdd('expense')}>
            เพิ่มรายการแรก
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
          {recent.map((tx, index) => {
            const category = primaryCategoryForTx(tx, categories)
            const categoryLabel = categoryLabelForTx(tx, categories)
            return (
              <li
                key={tx.id}
                className="stagger-row"
                style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}
              >
                <button
                  type="button"
                  onClick={() => openTx(tx)}
                  title={
                    tx.recordedAt
                      ? `บันทึกเมื่อ ${new Date(tx.recordedAt).toLocaleString('th-TH')}`
                      : undefined
                  }
                  className="flex w-full items-center gap-3 p-3.5 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                >
                  <CategoryAvatar category={category} size="md" type={tx.type} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ios-label-primary">
                      {plainNote(tx.note) || categoryLabel}
                    </span>
                    <span className="block truncate text-xs text-ios-label-tertiary">
                      {formatShortDate(tx.date)} •{' '}
                      {categoryLabel}
                      {tx.installmentParentId ? ' • ผ่อน' : ''}
                      {tx.type === 'expense' &&
                      accounts.find((account) => account.id === tx.accountId)?.type === 'credit' &&
                      !tx.isPaid
                        ? ' • ค้างชำระ'
                        : ''}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-sm font-semibold',
                      tx.type === 'income'
                        ? 'text-ios-green'
                        : tx.type === 'transfer'
                          ? 'text-ios-blue'
                          : 'text-ios-red'
                    )}
                  >
                    {formatMoney(tx.amount, preferences, { sign: tx.type === 'income' })}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )

  const creditDueWidget = (
    <CreditDueCard
      rows={creditDue.rows}
      total={creditDue.total}
      preferences={preferences}
      onOpen={() => navigate('/credit-cards')}
    />
  )

  const liabilityDueWidget = (
    <LiabilityDueCard
      rows={liabilityDue.rows}
      total={liabilityDue.total}
      preferences={preferences}
      onOpen={() => navigate('/liabilities')}
    />
  )

  const safeToSpendWidget = (
    <SafeToSpendCard
      value={safeToSpend}
      cash={cash}
      cardDue={creditDue.total}
      liabilityDue={liabilityDue.total}
      preferences={preferences}
      onOpen={openCashSummary}
    />
  )

  const forecastWidget = (
    <div key="forecast" className="ios-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <TrendingUp className="h-4 w-4 text-ios-green" />
          คาดการณ์เงินสด 30 วัน
        </h2>
        <button
          type="button"
          onClick={() => navigate('/forecast')}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          ดู 90 วัน
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
      <p
        className={cn(
          'text-2xl font-bold tracking-tight',
          forecast.endingBalance < 0 ? 'text-ios-red' : 'text-ios-green'
        )}
      >
        {formatMoney(forecast.endingBalance, preferences)}
      </p>
      <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
        ช่วง {formatMoney(forecast.lowEnding, preferences)} –{' '}
        {formatMoney(forecast.highEnding, preferences)}
      </p>
      <p className="mt-2 border-t border-ios-gray-5 pt-2 text-[11px] text-ios-label-tertiary dark:border-gray-800">
        หักบัตร/หนี้ที่ครบกำหนด {formatMoney(forecast.committedTotal, preferences)} • เงินสดวันนี้{' '}
        {formatMoney(forecast.startingCash, preferences)}
      </p>
    </div>
  )

  const waterfallWidget = (
    <div key="waterfall" className="ios-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ios-label-primary">กระแสเงินสด (Waterfall)</h2>
        <span className="text-[10px] text-ios-label-tertiary">เริ่มต้น → คงเหลือ</span>
      </div>
      <WaterfallChart steps={waterfallSteps} preferences={preferences} height={280} />
      <p className="mt-1 text-[10px] text-ios-label-tertiary">
        เงินสดเข้า–ออกจริงในช่วงนี้ (รายการบนบัตรเครดิตนับตอนชำระบิล)
      </p>
    </div>
  )

  const bankWidget = <BankSummaryCard key="bank" />

  const widgetMap: Record<string, React.ReactNode> = {
    hero,
    bank: bankWidget,
    quick,
    stats,
    creditDue: creditDueWidget,
    liabilityDue: liabilityDueWidget,
    safeToSpend: safeToSpendWidget,
    forecast: forecastWidget,
    budget,
    charts,
    waterfall: waterfallWidget,
    calendar: calendarWidget,
    cards: cardsWidget,
    recent: recentWidget,
  }

  /* Drag a widget by its grip to reorder (pointer events cover mouse + touch). */
  const startWidgetDrag = (key: string) => (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    const handle = target.closest('[data-drag-handle]')
    // Mouse: drag from the row itself. Touch: only from the grip, so swiping
    // the list still scrolls normally.
    if (event.pointerType === 'touch' ? !handle : target.closest('button')) return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* synthetic pointer events cannot be captured */
    }
    setDragKey(key)
    setDragOverKey(key)
  }

  const moveWidgetDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragKey) return
    event.preventDefault()
    const overKey = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest('[data-widget-key]')
      ?.getAttribute('data-widget-key')
    if (overKey && overKey !== dragOverKey) setDragOverKey(overKey)

    // Auto-scroll the list when the pointer nears its top or bottom edge.
    const list = widgetListRef.current
    if (list) {
      const rect = list.getBoundingClientRect()
      if (event.clientY < rect.top + 44) list.scrollTop -= 12
      else if (event.clientY > rect.bottom - 44) list.scrollTop += 12
    }
  }

  const endWidgetDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragKey && dragOverKey && dragKey !== dragOverKey) {
      animateOrder(() => data.moveWidgetTo(dragKey, dragOverKey))
    }
    setDragKey(null)
    setDragOverKey(null)
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      /* ignore */
    }
  }

  const cancelWidgetDrag = () => {
    setDragKey(null)
    setDragOverKey(null)
  }

  const now = currentDate()
  const hour = now.getHours()
  const greeting = hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น'
  const firstName = preferences.displayName.trim().split(/\s+/)[0] || ''
  const todayLabel = now.toLocaleDateString('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ios-label-tertiary">
            ภาพรวมการเงิน
          </p>
          <h2 className="mt-0.5 truncate text-lg font-bold tracking-tight text-ios-label-primary sm:text-xl">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </h2>
        </div>
        <span className="shrink-0 text-[11px] text-ios-label-tertiary">{todayLabel}</span>
      </div>

      {/* Period */}
      <div className="flex flex-wrap items-center gap-2">
        <AnimatedSegmentedControl
          options={PERIODS}
          value={period}
          onChange={(value) => setPeriod(value as DashboardPeriod)}
        />
        <span className="ml-auto text-xs text-ios-label-tertiary">{periodTx.length} รายการ</span>
        <button
          type="button"
          onClick={() => setCustomizeOpen(true)}
          className="rounded-lg p-2 text-ios-label-secondary hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
          aria-label="ปรับแต่งหน้าภาพรวม"
        >
          <Settings2 className="h-4 w-4" />
        </button>
      </div>

      {period === 'custom' && (
        <div className="ios-card p-3">
          <CustomDateRangeFields
            start={customStart}
            end={customEnd}
            onStartChange={setCustomStart}
            onEndChange={setCustomEnd}
          />
        </div>
      )}

      <div className="stagger-grid grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
        {data.preferences.widgetOrder
          .filter((key) => data.preferences.widgets[key] !== false && widgetMap[key])
          .map((key, index) => {
            const widget = widgetMap[key]
            if (!widget) return null
            return (
              <div
                key={key}
                style={
                  widgetTransitionNames ? { viewTransitionName: `widget-${key}` } : undefined
                }
                className={cn(
                  'hover-lift min-w-0 rounded-ios-xl [&>div]:h-full',
                  WIDGET_LAYOUT[key] ?? 'md:col-span-2 lg:col-span-12'
                )}
              >
                <DeferMount eager={index < 3} minHeight={WIDGET_MIN_HEIGHT[key] ?? 240}>
                  {widget}
                </DeferMount>
              </div>
            )
          })}
      </div>

      <InvestmentDialog open={investmentOpen} onOpenChange={setInvestmentOpen} />
      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />

      <Sheet open={customizeOpen} onOpenChange={setCustomizeOpen}>
        <SheetContent side="right" className="flex w-80 flex-col gap-0 overflow-hidden p-4">
          <SheetHeader className="shrink-0">
            <SheetTitle>ปรับแต่งหน้าภาพรวม</SheetTitle>
            <SheetDescription>
              เปิด/ปิด จัดลำดับ หรือลากไอคอน ≡ เพื่อย้ายวิดเจ็ต • ลำดับจะไล่ซ้าย→ขวา บน→ล่าง
            </SheetDescription>
          </SheetHeader>

          <div
            ref={widgetListRef}
            className="-mx-1 mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-1 pb-6"
          >
            {data.preferences.widgetOrder.map((key) => (
              <div
                key={key}
                data-widget-key={key}
                onPointerDown={startWidgetDrag(key)}
                onPointerMove={moveWidgetDrag}
                onPointerUp={endWidgetDrag}
                onPointerCancel={cancelWidgetDrag}
                className={cn(
                  'flex select-none items-center gap-2 rounded-ios border p-2.5 transition-colors',
                  dragKey === key
                    ? 'border-ios-blue bg-ios-blue/5 opacity-60'
                    : dragOverKey === key
                      ? 'border-ios-blue bg-ios-blue/5'
                      : 'border-ios-gray-5 dark:border-gray-800'
                )}
              >
                <span
                  data-drag-handle
                  title="ลากเพื่อย้ายวิดเจ็ต"
                  className="flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-ios-label-tertiary active:cursor-grabbing"
                  style={{ touchAction: 'none' }}
                >
                  <GripVertical className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-ios-label-primary">
                  {WIDGET_LABELS[key] ?? key}
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium',
                    WIDGET_LAYOUT[key]?.includes('lg:col-span-12')
                      ? 'bg-ios-blue/10 text-ios-blue'
                      : 'bg-ios-bg-secondary text-ios-label-tertiary dark:bg-gray-900'
                  )}
                >
                  {WIDGET_LAYOUT[key]?.includes('lg:col-span-12') ? 'เต็ม' : 'ครึ่ง'}
                </span>
                <div className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => animateOrder(() => data.moveWidget(key, 'up'))}
                    className="rounded-md p-0.5 text-ios-label-tertiary hover:bg-ios-bg-secondary dark:hover:bg-gray-800"
                    aria-label="เลื่อนขึ้น"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => animateOrder(() => data.moveWidget(key, 'down'))}
                    className="rounded-md p-0.5 text-ios-label-tertiary hover:bg-ios-bg-secondary dark:hover:bg-gray-800"
                    aria-label="เลื่อนลง"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <Switch
                  checked={data.preferences.widgets[key] !== false}
                  onCheckedChange={() => data.toggleWidget(key)}
                />
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
