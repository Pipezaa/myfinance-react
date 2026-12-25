import type { Liability } from './types'

const DAY_MS = 86_400_000

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function parseLocalDate(value: string | Date | undefined): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const text = String(value).trim()
  if (!text) return null
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? new Date(`${text}T00:00:00`)
    : new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Whole days between two dates (at least 1 for interest accrual). */
export function interestDays(from: Date, to: Date): number {
  const days = Math.ceil((to.getTime() - from.getTime()) / DAY_MS)
  return Math.max(1, days)
}

/**
 * Daily simple interest, actual/365. This is the default split shown before a
 * repayment; the user can still edit either side before saving.
 */
export function calcDailyInterest(balance: number, annualRate: number, days: number): number {
  if (balance <= 0 || annualRate <= 0) return 0
  return roundMoney((balance * annualRate * Math.max(1, days)) / 100 / 365)
}

/** Latest repayment date, else the contract start date, else 30 days before payDate. */
export function interestStartDate(
  liability: Pick<Liability, 'payments' | 'startDate'>,
  payDate: Date
): Date {
  const paymentDates = liability.payments
    .map((payment) => parseLocalDate(payment.date))
    .filter((date): date is Date => Boolean(date))
    .sort((a, b) => b.getTime() - a.getTime())
  if (paymentDates.length > 0) return paymentDates[0]
  const start = parseLocalDate(liability.startDate)
  if (start) return start
  return new Date(payDate.getTime() - 30 * DAY_MS)
}

export interface PaymentSplit {
  /** Interest due for the elapsed period. */
  interest: number
  /** Interest actually applied to the payment (<= total). */
  appliedInterest: number
  /** Principal portion of the payment. */
  principal: number
  /** Days used in the calculation. */
  days: number
  /** True when the total payment cannot cover the calculated interest. */
  underpaidInterest: boolean
}

/**
 * Split a total payment into interest and principal for a reducing-balance loan.
 * The interest is rounded first so principal + appliedInterest === total.
 */
export function splitLiabilityPayment(
  liability: Pick<Liability, 'remaining' | 'rate' | 'payments' | 'startDate'>,
  payDate: Date,
  total: number
): PaymentSplit {
  const start = interestStartDate(liability, payDate)
  const days = interestDays(start, payDate)
  const rawInterest = calcDailyInterest(liability.remaining, liability.rate, days)
  const safeTotal = Math.max(0, roundMoney(total))
  const appliedInterest = Math.min(rawInterest, safeTotal)
  const principal = roundMoney(Math.max(0, Math.min(safeTotal - appliedInterest, liability.remaining)))
  return {
    interest: rawInterest,
    appliedInterest: roundMoney(appliedInterest),
    principal,
    days,
    underpaidInterest: rawInterest > safeTotal + 0.005,
  }
}

export interface PayoffInput {
  balance: number
  annualRate: number
  monthlyPayment: number
  extraMonthly?: number
  lumpSum?: number
}

export interface PayoffPoint {
  month: number
  balance: number
  interest: number
}

export interface PayoffResult {
  ok: boolean
  months: number
  totalInterest: number
  totalPaid: number
  payoffDate: Date | null
  schedule: PayoffPoint[]
}

/** Monthly amortization with optional extra monthly payment and one-time lump sum. */
export function simulatePayoff(input: PayoffInput, start = new Date()): PayoffResult {
  const monthlyRate = Math.max(0, input.annualRate) / 100 / 12
  const payment = Math.max(0, input.monthlyPayment) + Math.max(0, input.extraMonthly ?? 0)
  let balance = Math.max(0, input.balance - Math.max(0, input.lumpSum ?? 0))
  const firstInterest = balance * monthlyRate

  if (balance <= 0.005) {
    return {
      ok: true,
      months: 0,
      totalInterest: 0,
      totalPaid: Math.max(0, input.lumpSum ?? 0),
      payoffDate: start,
      schedule: [{ month: 0, balance: 0, interest: 0 }],
    }
  }
  if (payment <= firstInterest + 0.005) {
    return { ok: false, months: 0, totalInterest: 0, totalPaid: 0, payoffDate: null, schedule: [] }
  }

  let totalInterest = 0
  let totalPaid = Math.max(0, input.lumpSum ?? 0)
  let months = 0
  const schedule: PayoffPoint[] = [{ month: 0, balance, interest: 0 }]

  for (let i = 0; i < 1200 && balance > 0.005; i += 1) {
    const interest = balance * monthlyRate
    const principal = Math.min(balance, payment - interest)
    balance = Math.max(0, balance - principal)
    totalInterest += interest
    totalPaid += interest + principal
    months += 1
    schedule.push({ month: months, balance, interest })
  }

  const payoffDate = new Date(start.getFullYear(), start.getMonth() + months, 1)
  return {
    ok: true,
    months,
    totalInterest: roundMoney(totalInterest),
    totalPaid: roundMoney(totalPaid),
    payoffDate,
    schedule,
  }
}

export function formatMonths(months: number): string {
  if (months <= 0) return '—'
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years === 0) return `${rest} เดือน`
  if (rest === 0) return `${years} ปี`
  return `${years} ปี ${rest} เดือน`
}
