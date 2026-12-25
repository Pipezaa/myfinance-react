import { accountBalance, cardCycle, creditCardSummary, daysBetween } from './analytics'
import { roundMoney } from './liabilityMath'
import type { AppState } from './types'

const DAY_MS = 86_400_000

export interface ForecastAssumptions {
  /** Override the 90-day historical average (THB per month). */
  monthlyIncome?: number
  monthlyExpense?: number
}

export interface ForecastCommitted {
  id: string
  name: string
  amount: number
  date: string
}

export interface ForecastPoint {
  date: string
  label: string
  balance: number
  low: number
  high: number
}

export interface ForecastResult {
  points: ForecastPoint[]
  startingCash: number
  endingBalance: number
  lowEnding: number
  highEnding: number
  committedTotal: number
  committed: ForecastCommitted[]
  monthlyIncome: number
  monthlyExpense: number
  historicalIncome: number
  historicalExpense: number
}

function isoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function nextMonthlyDue(dueDay: number, now: Date): Date {
  const day = Math.min(Math.max(dueDay || 1, 1), 28)
  const due = new Date(now.getFullYear(), now.getMonth(), day, 23, 59, 59, 999)
  if (due.getTime() < now.getTime()) due.setMonth(due.getMonth() + 1)
  return due
}

function nextCardDue(cutoffDay: number, dueDay: number, now: Date): Date {
  let due = cardCycle(cutoffDay, dueDay, now).dueDate
  while (due.getTime() < startOfDay(now).getTime()) {
    due = new Date(due.getFullYear(), due.getMonth() + 1, due.getDate(), 23, 59, 59, 999)
  }
  return due
}

/**
 * Hybrid cash-flow forecast: known card/loan obligations + 90-day historical
 * averages (or user overrides) for everyday income and expenses.
 */
export function buildCashFlowForecast(
  state: AppState,
  days: number,
  assumptions: ForecastAssumptions = {},
  now = new Date()
): ForecastResult {
  const horizon = Math.max(1, Math.round(days))
  const cashAccounts = state.accounts.filter(
    (account) => account.type !== 'credit' && account.type !== 'investment'
  )
  const cashIds = new Set(cashAccounts.map((account) => account.id))
  const startingCash = cashAccounts.reduce(
    (sum, account) => sum + accountBalance(state, account.id),
    0
  )

  // Historical cash-only flow (last 90 days), excluding repayments that are
  // already modelled as committed loan/card outflows.
  const windowStart = isoDate(new Date(now.getTime() - 90 * DAY_MS))
  const todayKey = isoDate(now)
  let historicalIncome = 0
  let historicalExpense = 0
  state.transactions.forEach((tx) => {
    const day = tx.date.slice(0, 10)
    if (day < windowStart || day > todayKey) return
    if (!cashIds.has(tx.accountId)) return
    if (tx.type === 'income') {
      historicalIncome += tx.amount
      return
    }
    if (tx.type !== 'expense') return
    // Loan interest is already included in the liability instalments below.
    const category = state.categories.find((item) => item.id === tx.categoryId)
    if (category?.name === 'ดอกเบี้ยจ่าย' && tx.note.includes('ดอกเบี้ยเงินกู้')) return
    historicalExpense += tx.amount
  })

  const historicalMonthlyIncome = roundMoney((historicalIncome / 90) * 30)
  const historicalMonthlyExpense = roundMoney((historicalExpense / 90) * 30)
  const monthlyIncome = Math.max(0, assumptions.monthlyIncome ?? historicalMonthlyIncome)
  const monthlyExpense = Math.max(0, assumptions.monthlyExpense ?? historicalMonthlyExpense)

  const end = new Date(now.getTime() + horizon * DAY_MS)
  const committed: ForecastCommitted[] = []

  state.accounts
    .filter((account) => account.type === 'credit' && account.status === 'Active')
    .forEach((card) => {
      const summary = creditCardSummary(state, card, now)
      if (summary.outstandingBalance <= 0.005) return
      const due = nextCardDue(card.cutoffDay ?? 0, card.dueDay ?? 0, now)
      if (due > end) return
      committed.push({
        id: card.id,
        name: `ยอดบัตร ${card.name}`,
        amount: roundMoney(summary.outstandingBalance),
        date: isoDate(due),
      })
    })

  state.liabilities
    .filter((item) => item.status === 'Active' && item.remaining > 0.005 && item.monthly > 0.005)
    .forEach((item) => {
      let due = nextMonthlyDue(item.dueDay, now)
      let guard = 0
      while (due <= end && guard < 4) {
        committed.push({
          id: `${item.id}-${isoDate(due)}`,
          name: item.name,
          amount: roundMoney(item.monthly),
          date: isoDate(due),
        })
        due = new Date(due.getFullYear(), due.getMonth() + 1, due.getDate(), 23, 59, 59, 999)
        guard += 1
      }
    })

  committed.sort((a, b) => a.date.localeCompare(b.date))
  const committedTotal = roundMoney(committed.reduce((sum, item) => sum + item.amount, 0))
  const committedByDate = new Map<string, number>()
  committed.forEach((item) => {
    committedByDate.set(item.date, (committedByDate.get(item.date) ?? 0) + item.amount)
  })

  const dailyIncome = monthlyIncome / 30
  const dailyExpense = monthlyExpense / 30
  const points: ForecastPoint[] = []
  let base = startingCash
  let low = startingCash
  let high = startingCash
  const start = startOfDay(now)

  points.push({
    date: isoDate(start),
    label: 'วันนี้',
    balance: roundMoney(base),
    low: roundMoney(low),
    high: roundMoney(high),
  })

  for (let index = 1; index <= horizon; index += 1) {
    const date = new Date(start.getTime() + index * DAY_MS)
    const key = isoDate(date)
    base += dailyIncome - dailyExpense
    // Low case: income 15% lower, expenses 15% higher. High case the reverse.
    low += dailyIncome * 0.85 - dailyExpense * 1.15
    high += dailyIncome * 1.15 - dailyExpense * 0.85
    const dueAmount = committedByDate.get(key) ?? 0
    base -= dueAmount
    low -= dueAmount
    high -= dueAmount
    points.push({
      date: key,
      label: date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }),
      balance: roundMoney(base),
      low: roundMoney(low),
      high: roundMoney(high),
    })
  }

  return {
    points,
    startingCash: roundMoney(startingCash),
    endingBalance: roundMoney(base),
    lowEnding: roundMoney(low),
    highEnding: roundMoney(high),
    committedTotal,
    committed,
    monthlyIncome: roundMoney(monthlyIncome),
    monthlyExpense: roundMoney(monthlyExpense),
    historicalIncome: historicalMonthlyIncome,
    historicalExpense: historicalMonthlyExpense,
  }
}

/** Next occurrence of a monthly due day (1–28), for schedule labels. */
export function forecastDueLabel(date: string, now = new Date()): string {
  const due = new Date(`${date}T00:00:00`)
  const days = daysBetween(now, due)
  if (days <= 0) return 'วันนี้'
  return `อีก ${days} วัน`
}
