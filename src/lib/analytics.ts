import { addDays, addYears, currentMonthKey, parseISODate, recordedTime, toISODate } from './format'
import type {
  Account,
  AppState,
  Asset,
  Budget,
  Category,
  InvestmentTx,
  Transaction,
} from './types'

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'all'

export interface DateRange {
  start: Date
  end: Date
}

export function periodRange(period: Period, now = new Date()): DateRange {
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)

  if (period === 'all') {
    return { start: new Date(1970, 0, 1), end }
  }
  if (period === 'day') {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    return { start, end }
  }
  if (period === 'week') {
    const start = addDays(now, -6)
    start.setHours(0, 0, 0, 0)
    return { start, end }
  }
  if (period === 'month') {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end }
  }
  if (period === 'quarter') {
    return { start: new Date(now.getFullYear(), now.getMonth() - 2, 1), end }
  }
  return { start: new Date(now.getFullYear(), 0, 1), end }
}

/** Build an inclusive DateRange from two yyyy-mm-dd strings (swaps if reversed). */
export function customDateRange(startISO: string, endISO: string): DateRange {
  const today = new Date()
  const parsedStart = parseISODate(startISO || toISODate(today))
  const parsedEnd = parseISODate(endISO || toISODate(today))
  let startDate = Number.isNaN(parsedStart.getTime()) ? today : parsedStart
  let endDate = Number.isNaN(parsedEnd.getTime()) ? today : parsedEnd
  if (startDate > endDate) [startDate, endDate] = [endDate, startDate]
  const start = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 0, 0, 0, 0)
  const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 23, 59, 59, 999)
  return { start, end }
}

export function inRange(date: string, range: DateRange): boolean {
  const value = new Date(date)
  return value >= range.start && value <= range.end
}

export function filterTransactions(
  transactions: Transaction[],
  options: {
    range?: DateRange
    type?: Transaction['type'] | 'all' | Transaction['type'][]
    categoryId?: string | string[]
    accountId?: string | string[]
    payeeId?: string | string[]
    tagId?: string | string[]
    search?: string
  } = {}
): Transaction[] {
  const needle = options.search?.trim().toLowerCase() ?? ''
  const toSet = (value?: string | string[]): Set<string> | null => {
    if (!value) return null
    if (Array.isArray(value)) {
      if (value.length === 0 || value.includes('all')) return null
      return new Set(value)
    }
    if (value === 'all') return null
    return new Set([value])
  }
  const typeSet = toSet(options.type && options.type !== 'all' ? (options.type as string | string[]) : undefined)
  const categorySet = toSet(options.categoryId)
  const accountSet = toSet(options.accountId)
  const payeeSet = toSet(options.payeeId)
  const tagSet = toSet(options.tagId)

  return transactions.filter((tx) => {
    if (options.range && !inRange(tx.date, options.range)) return false
    if (typeSet && !typeSet.has(tx.type)) return false
    if (categorySet) {
      const own = tx.categoryId ? categorySet.has(tx.categoryId) : false
      const inSplits = tx.splits?.some((split) => categorySet.has(split.categoryId)) ?? false
      if (!own && !inSplits) return false
    }
    if (accountSet && !accountSet.has(tx.accountId) && !(tx.toAccountId && accountSet.has(tx.toAccountId))) {
      return false
    }
    if (payeeSet && !(tx.payeeId && payeeSet.has(tx.payeeId))) return false
    if (tagSet && !tx.tagIds?.some((id) => tagSet.has(id))) return false
    if (needle && !`${tx.note}`.toLowerCase().includes(needle)) return false
    return true
  })
}

/**
 * Transactions ordered by when they were *recorded* (server `timestamp` column),
 * hiding rows dated in the future (e.g. upcoming installment rows).
 * Falls back to the transaction date for demo/legacy rows without a timestamp.
 */
export function latestRecordedTransactions(
  transactions: Transaction[],
  limit = 6,
  now = new Date()
): Transaction[] {
  const cutoff = new Date(now)
  cutoff.setHours(23, 59, 59, 999)
  const cutoffTime = cutoff.getTime()

  return transactions
    .filter((tx) => {
      const time = new Date(tx.date).getTime()
      return Number.isNaN(time) || time <= cutoffTime
    })
    .sort((a, b) => recordedTime(b) - recordedTime(a) || b.date.localeCompare(a.date))
    .slice(0, limit)
}

export function sumTransactions(transactions: Transaction[], type: 'income' | 'expense'): number {
  return transactions
    .filter((tx) => tx.type === type)
    .reduce((sum, tx) => sum + tx.amount, 0)
}

export interface CategoryTotal {
  categoryId: string
  name: string
  color: string
  icon: string
  image?: string
  amount: number
  count: number
}

export function categoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  type: 'income' | 'expense'
): CategoryTotal[] {
  const totals = new Map<string, { amount: number; count: number }>()
  transactions
    .filter((tx) => tx.type === type)
    .forEach((tx) => {
      if (tx.splits && tx.splits.length > 0) {
        tx.splits.forEach((split) => {
          const current = totals.get(split.categoryId) ?? { amount: 0, count: 0 }
          totals.set(split.categoryId, { amount: current.amount + split.amount, count: current.count + 1 })
        })
        return
      }
      const key = tx.categoryId ?? 'uncategorized'
      const current = totals.get(key) ?? { amount: 0, count: 0 }
      totals.set(key, { amount: current.amount + tx.amount, count: current.count + 1 })
    })

  return [...totals.entries()]
    .map(([categoryId, value]) => {
      const category = categories.find((item) => item.id === categoryId)
      return {
        categoryId,
        name: category?.name ?? 'ไม่ระบุหมวด',
        color: category?.color ?? '#8e8e93',
        icon: category?.icon ?? '📦',
        image: category?.image,
        amount: value.amount,
        count: value.count,
      }
    })
    .sort((a, b) => b.amount - a.amount)
}

export function monthlyTotals(transactions: Transaction[], months: number, now = new Date()) {
  return Array.from({ length: months }, (_, index) => {
    // Anchor on the 1st of each month: adding months to a 29–31st date can
    // overflow into the next month (e.g. Jan 31 + 1 month = Mar 3).
    const month = new Date(now.getFullYear(), now.getMonth() + index - (months - 1), 1)
    const key = toISODate(month).slice(0, 7)
    const monthTx = transactions.filter((tx) => tx.date.slice(0, 7) === key)
    return {
      key,
      label: month.toLocaleDateString('th-TH', { month: 'short' }),
      income: sumTransactions(monthTx, 'income'),
      expense: sumTransactions(monthTx, 'expense'),
    }
  })
}

export function dailyTotals(transactions: Transaction[], days: number, now = new Date()) {
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(now, index - (days - 1))
    const key = toISODate(day)
    const dayTx = transactions.filter((tx) => tx.date.slice(0, 10) === key)
    return {
      key,
      label: String(day.getDate()),
      income: sumTransactions(dayTx, 'income'),
      expense: sumTransactions(dayTx, 'expense'),
    }
  })
}

export function yearlyTotals(transactions: Transaction[], years: number, now = new Date()) {
  return Array.from({ length: years }, (_, index) => {
    const year = now.getFullYear() - (years - 1 - index)
    const yearTx = transactions.filter((tx) => tx.date.startsWith(String(year)))
    return {
      key: String(year),
      label: String(year + 543).slice(-2),
      income: sumTransactions(yearTx, 'income'),
      expense: sumTransactions(yearTx, 'expense'),
    }
  })
}

export type TrendBucket = 'day' | 'week' | 'month' | 'year'

export interface TrendSeriesPoint {
  key: string
  label: string
  fullLabel: string
  startKey: string
  endKey: string
  income: number
  expense: number
}

const DAY_MS = 86_400_000

function startOfDayValue(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
}

function endOfDayValue(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
}

function mondayOf(date: Date): Date {
  const result = startOfDayValue(date)
  const offset = (result.getDay() + 6) % 7
  result.setDate(result.getDate() - offset)
  return result
}

/** Resolve the actual date span a trend chart should cover. */
export function resolveTrendRange(
  transactions: Transaction[],
  range?: DateRange,
  now = new Date()
): DateRange {
  // periodRange('all') starts in 1970 — treat it as "use the data span" instead.
  if (range && range.start.getFullYear() > 1970) {
    return { start: startOfDayValue(range.start), end: endOfDayValue(range.end) }
  }
  if (transactions.length > 0) {
    let minKey = transactions[0].date.slice(0, 10)
    let maxKey = minKey
    for (const tx of transactions) {
      const key = tx.date.slice(0, 10)
      if (key < minKey) minKey = key
      if (key > maxKey) maxKey = key
    }
    return {
      start: startOfDayValue(parseISODate(minKey)),
      end: endOfDayValue(parseISODate(maxKey)),
    }
  }
  const end = endOfDayValue(now)
  const start = startOfDayValue(addDays(end, -29))
  return { start, end }
}

export function rangeDayCount(range: DateRange): number {
  return Math.max(
    1,
    Math.round(
      (startOfDayValue(range.end).getTime() - startOfDayValue(range.start).getTime()) / DAY_MS
    ) + 1
  )
}

/** Pick a readable bucket size for the length of the visible range. */
export function autoTrendBucket(range: DateRange): TrendBucket {
  const days = rangeDayCount(range)
  if (days <= 35) return 'day'
  if (days <= 126) return 'week'
  if (days <= 1095) return 'month'
  return 'year'
}

/**
 * Range-aware trend buckets. Unlike the trailing-window helpers above, this covers
 * the whole selected range (or data span) so every bar/category in the range is shown.
 */
export function trendTotals(
  transactions: Transaction[],
  bucket: TrendBucket,
  range?: DateRange,
  now = new Date()
): TrendSeriesPoint[] {
  if (transactions.length === 0) return []
  const resolved = resolveTrendRange(transactions, range, now)
  const start = resolved.start
  const end = resolved.end
  const rangeStartKey = toISODate(start)
  const rangeEndKey = toISODate(end)

  // Aggregate daily income/expense once within [start, end].
  const daily = new Map<string, { income: number; expense: number }>()
  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue
    const dayKey = tx.date.slice(0, 10)
    if (dayKey < rangeStartKey || dayKey > rangeEndKey) continue
    const entry = daily.get(dayKey) ?? { income: 0, expense: 0 }
    if (tx.type === 'income') entry.income += tx.amount
    else entry.expense += tx.amount
    daily.set(dayKey, entry)
  }

  const bucketKeyForDay = (dayKey: string): string => {
    if (bucket === 'day') return dayKey
    if (bucket === 'month') return dayKey.slice(0, 7)
    if (bucket === 'year') return dayKey.slice(0, 4)
    return toISODate(mondayOf(parseISODate(dayKey)))
  }
  const sums = new Map<string, { income: number; expense: number }>()
  daily.forEach((entry, dayKey) => {
    const key = bucketKeyForDay(dayKey)
    const current = sums.get(key) ?? { income: 0, expense: 0 }
    current.income += entry.income
    current.expense += entry.expense
    sums.set(key, current)
  })

  const result: TrendSeriesPoint[] = []
  const push = (
    key: string,
    label: string,
    fullLabel: string,
    startKey: string,
    endKey: string
  ) => {
    const values = sums.get(key) ?? { income: 0, expense: 0 }
    result.push({
      key,
      label,
      fullLabel,
      startKey,
      endKey,
      income: values.income,
      expense: values.expense,
    })
  }

  if (bucket === 'day') {
    const sameMonth =
      start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()
    const cursor = startOfDayValue(start)
    while (cursor <= end) {
      const key = toISODate(cursor)
      const label = sameMonth
        ? String(cursor.getDate())
        : `${cursor.getDate()}/${cursor.getMonth() + 1}`
      const fullLabel = cursor.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
      push(key, label, fullLabel, key, key)
      cursor.setDate(cursor.getDate() + 1)
    }
    return result
  }

  if (bucket === 'week') {
    const cursor = mondayOf(start)
    while (cursor <= end) {
      const weekStart = new Date(cursor)
      const weekEnd = endOfDayValue(addDays(weekStart, 6))
      const effectiveStart = weekStart < start ? start : weekStart
      const effectiveEnd = weekEnd > end ? end : weekEnd
      const key = toISODate(weekStart)
      const label = `${effectiveStart.getDate()}/${effectiveStart.getMonth() + 1}`
      const fullLabel = `${effectiveStart.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
      })} – ${effectiveEnd.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`
      push(key, label, fullLabel, toISODate(effectiveStart), toISODate(effectiveEnd))
      cursor.setDate(cursor.getDate() + 7)
    }
    return result
  }

  if (bucket === 'month') {
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
    const monthCount =
      (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1
    const showYear = monthCount > 11
    while (cursor <= end) {
      const monthStart = startOfDayValue(cursor)
      const monthEnd = endOfDayValue(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0))
      const effectiveStart = monthStart < start ? start : monthStart
      const effectiveEnd = monthEnd > end ? end : monthEnd
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
      const short = cursor.toLocaleDateString('th-TH', { month: 'short' })
      const label = showYear
        ? `${short} ${String((cursor.getFullYear() + 543) % 100).padStart(2, '0')}`
        : short
      const fullLabel = cursor.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
      push(key, label, fullLabel, toISODate(effectiveStart), toISODate(effectiveEnd))
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return result
  }

  // year
  for (let year = start.getFullYear(); year <= end.getFullYear(); year += 1) {
    const yearStart = new Date(year, 0, 1, 0, 0, 0, 0)
    const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999)
    const effectiveStart = yearStart < start ? start : yearStart
    const effectiveEnd = yearEnd > end ? end : yearEnd
    push(
      String(year),
      String(year + 543).slice(-2),
      String(year + 543),
      toISODate(effectiveStart),
      toISODate(effectiveEnd)
    )
  }
  return result
}

export function accountBalance(
  state: Pick<AppState, 'accounts' | 'transactions' | 'investmentTransactions'>,
  accountId: string
): number {
  const account = state.accounts.find((item) => item.id === accountId)
  if (!account) return 0
  let balance = account.initialBalance

  state.transactions.forEach((tx) => {
    if (tx.type === 'expense' && tx.accountId === accountId) balance -= tx.amount
    if (tx.type === 'income' && tx.accountId === accountId) balance += tx.amount
    if (tx.type === 'transfer') {
      if (tx.accountId === accountId) balance -= tx.amount
      if (tx.toAccountId === accountId) balance += tx.amount
    }
  })

  const txIds = new Set(state.transactions.map((tx) => tx.id))
  state.investmentTransactions.forEach((tx) => {
    // Live data: the server already writes a linked Transfer/Income row in Transactions for each investment cash flow.
    if (tx.linkedTxId && txIds.has(tx.linkedTxId)) return
    if (tx.cashAccountId !== accountId) return
    if (tx.type === 'Buy') balance -= tx.amount
    else balance += tx.amount
  })

  return balance
}

export function totalNetWorth(
  state: Pick<AppState, 'accounts' | 'transactions' | 'investmentTransactions' | 'assets' | 'assetValues' | 'liabilities'>
): number {
  const cash = state.accounts
    .filter((account) => account.type !== 'credit' && account.type !== 'investment')
    .reduce((sum, account) => sum + accountBalance(state, account.id), 0)

  const creditDebt = state.accounts
    .filter((account) => account.type === 'credit')
    .reduce((sum, account) => sum + creditUsed(state, account.id), 0)

  const investments = state.assets.reduce((sum, asset) => sum + assetStats(state, asset).value, 0)
  const liabilities = state.liabilities
    .filter((item) => item.status === 'Active')
    .reduce((sum, item) => sum + item.remaining, 0)

  return cash - creditDebt + investments - liabilities
}

export function creditUsed(
  state: Pick<AppState, 'accounts' | 'transactions' | 'investmentTransactions'>,
  accountId: string
): number {
  return Math.max(0, -accountBalance(state, accountId))
}

export function creditAvailable(
  state: Pick<AppState, 'accounts' | 'transactions' | 'investmentTransactions'>,
  account: Account
): number {
  return Math.max(0, (account.creditLimit ?? 0) - creditUsed(state, account.id))
}

export interface CreditCardSummary {
  creditLimit: number
  currentUsage: number
  remainingLimit: number
  usagePercentage: number
  /** Net unpaid amount due in the current statement cycle (unpaid card spending up to statement date − unpaid cashbacks) */
  outstandingBalance: number
  /** Spending after the latest statement date up to the next statement date (next bill) */
  unbilledBalance: number
  statementDate: Date
  previousStatementDate: Date
  nextStatementDate: Date
  dueDate: Date
  /** Unpaid items up to statement date + paid items within the current statement cycle */
  outstandingTransactions: Transaction[]
  unbilledTransactions: Transaction[]
  relevantCashbacks: Transaction[]
  activeInstallments: Transaction[]
}

function isPaidTx(tx: Transaction): boolean {
  return Boolean(tx.isPaid)
}

/**
 * Credit card statement calculation mirrored from the original app
 * (Code.gs getCreditCardDetails + pwa app.original.js calculateCreditCardSummary).
 */
export function creditCardSummary(
  state: Pick<AppState, 'accounts' | 'transactions' | 'investmentTransactions'>,
  card: Account,
  now = new Date()
): CreditCardSummary {
  const creditLimit = card.creditLimit ?? 0
  const currentUsage = creditUsed(state, card.id)
  const remainingLimit = creditLimit - currentUsage
  const usagePercentage = creditLimit > 0 ? (currentUsage / creditLimit) * 100 : 0

  const cutoffDay = card.cutoffDay && card.cutoffDay > 0 ? card.cutoffDay : 1
  const statementDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    cutoffDay,
    23,
    59,
    59,
    999
  )
  if (now.getDate() < cutoffDay) {
    statementDate.setMonth(statementDate.getMonth() - 1)
  }
  const previousStatementDate = new Date(statementDate)
  previousStatementDate.setMonth(previousStatementDate.getMonth() - 1)
  const nextStatementDate = new Date(statementDate)
  nextStatementDate.setMonth(nextStatementDate.getMonth() + 1)
  const dueDate = new Date(statementDate)
  dueDate.setDate(dueDate.getDate() + 20)

  const cardTransactions = state.transactions.filter(
    (tx) =>
      tx.accountId === card.id && (tx.type === 'expense' || tx.type === 'transfer')
  )
  // Income rows on a card account are cashbacks (mapper stores income accountId = account_to)
  const cardCashbacks = state.transactions.filter(
    (tx) => tx.type === 'income' && tx.accountId === card.id
  )

  const outstandingTransactions = cardTransactions.filter((tx) => {
    const txDate = new Date(tx.date)
    if (!isPaidTx(tx)) return txDate <= statementDate
    return txDate > previousStatementDate && txDate <= statementDate
  })

  const relevantCashbacks = cardCashbacks.filter((tx) => !isPaidTx(tx))
  const sumExpenses = outstandingTransactions
    .filter((tx) => !isPaidTx(tx))
    .reduce((sum, tx) => sum + tx.amount, 0)
  const sumCashbacks = relevantCashbacks.reduce((sum, tx) => sum + tx.amount, 0)
  const outstandingBalance = Math.max(0, sumExpenses - sumCashbacks)

  const unbilledTransactions = cardTransactions.filter((tx) => {
    const txDate = new Date(tx.date)
    return txDate > statementDate && txDate <= nextStatementDate
  })
  const unbilledBalance = unbilledTransactions.reduce((sum, tx) => sum + tx.amount, 0)

  const activeInstallments = cardTransactions.filter(
    (tx) => (tx.installmentTotal ?? 0) > 1
  )

  return {
    creditLimit,
    currentUsage,
    remainingLimit,
    usagePercentage,
    outstandingBalance,
    unbilledBalance,
    statementDate,
    previousStatementDate,
    nextStatementDate,
    dueDate,
    outstandingTransactions: [...outstandingTransactions].sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    unbilledTransactions: [...unbilledTransactions].sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    relevantCashbacks,
    activeInstallments,
  }
}

export interface AssetStats {
  units: number
  /** Remaining cost basis (moving-average cost, sells reduce cost proportionally like the original server) */
  invested: number
  value: number
  price: number
  /** Average cost per unit of the remaining holding */
  avgCost: number
  gain: number
  gainPercent: number
  /** Dividends received in the trailing twelve months */
  ttmDividends: number
  dividendYield: number
  /** True when a tracked unit price (assetValues) exists */
  hasPrice: boolean
  latestDate?: string
}

export function assetStats(
  state: Pick<AppState, 'investmentTransactions' | 'assetValues'>,
  asset: Asset,
  now = new Date()
): AssetStats {
  const txs = state.investmentTransactions
    .filter((tx) => tx.assetId === asset.id)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  let units = 0
  let cost = 0
  let ttmDividends = 0
  const ttmStart = now.getTime() - 365 * 86_400_000

  txs.forEach((tx) => {
    if (tx.type === 'Buy') {
      const buyCost = tx.amount > 0 ? tx.amount : tx.units * tx.price + tx.fees
      units += tx.units
      cost += buyCost
    } else if (tx.type === 'Sell') {
      const avg = units > 0 ? cost / units : 0
      cost -= avg * tx.units
      units -= tx.units
      if (units <= 0.00000001) {
        units = 0
        cost = 0
      }
    } else {
      const ts = new Date(`${tx.date.slice(0, 10)}T12:00`).getTime()
      if (Number.isFinite(ts) && ts >= ttmStart && ts <= now.getTime() + 86_400_000) {
        ttmDividends += tx.amount
      }
    }
  })

  const values = state.assetValues
    .filter((item) => item.assetId === asset.id)
    .sort((a, b) => a.date.localeCompare(b.date))
  const latest = values[values.length - 1]
  const hasPrice = Boolean(latest)
  const avgCost = units > 0 ? cost / units : 0
  // assetValues stores price per unit; without a tracked price fall back to average cost
  const price = latest ? latest.value : avgCost
  const value = Math.max(0, units) * price
  const gain = value - cost
  const gainPercent = cost > 0 ? (gain / cost) * 100 : 0
  const dividendYield = value > 0 ? (ttmDividends / value) * 100 : 0

  return {
    units,
    invested: cost,
    value,
    price,
    avgCost,
    gain,
    gainPercent,
    ttmDividends,
    dividendYield,
    hasPrice,
    latestDate: latest?.date,
  }
}

export interface BudgetStatus {
  budget: Budget
  category?: Category
  spent: number
  remaining: number
  percent: number
  over: boolean
}

function budgetMatchesPeriod(budget: Budget, period: string): boolean {
  if (budget.period === period) return true
  // Backward compatibility for demo/local data created before periods were stored.
  return budget.period === 'monthly' && period === currentMonthKey()
}

export function budgetStatuses(state: AppState, period = currentMonthKey()): BudgetStatus[] {
  const monthKey = period
  const monthTx = state.transactions.filter((tx) => tx.date.slice(0, 7) === monthKey && tx.type === 'expense')

  return state.budgets
    .filter((budget) => budgetMatchesPeriod(budget, monthKey))
    .map((budget) => {
      const category = state.categories.find((item) => item.id === budget.categoryId)
      let spent = 0
      monthTx.forEach((tx) => {
        if (tx.splits && tx.splits.length > 0) {
          tx.splits.forEach((split) => {
            if (split.categoryId === budget.categoryId) spent += split.amount
          })
        } else if (tx.categoryId === budget.categoryId) {
          spent += tx.amount
        }
      })
      const percent = budget.amount > 0 ? (spent / budget.amount) * 100 : 0
      return {
        budget,
        category,
        spent,
        remaining: budget.amount - spent,
        percent,
        over: spent > budget.amount,
      }
    })
}

export interface RangeBudgetSummary {
  /** Month keys covered by the report range. */
  monthKeys: string[]
  total: number
  byCategory: Map<string, number>
}

/** Sum the monthly category budgets that fall inside a report range (for P/L comparison). */
export function budgetForRange(
  state: Pick<AppState, 'budgets'>,
  range: DateRange
): RangeBudgetSummary {
  const monthKeys: string[] = []
  const cursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1)
  const endMonth = new Date(range.end.getFullYear(), range.end.getMonth(), 1)
  while (cursor <= endMonth) {
    monthKeys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`)
    cursor.setMonth(cursor.getMonth() + 1)
  }

  const byCategory = new Map<string, number>()
  let total = 0
  state.budgets.forEach((budget) => {
    const applies = monthKeys.some((month) => budgetMatchesPeriod(budget, month))
    if (!applies) return
    const months = monthKeys.filter((month) => budgetMatchesPeriod(budget, month)).length
    const amount = budget.amount * months
    byCategory.set(budget.categoryId, (byCategory.get(budget.categoryId) ?? 0) + amount)
    total += amount
  })
  return { monthKeys, total, byCategory }
}

export function installmentSiblings(transactions: Transaction[], parentId: string): Transaction[] {
  return transactions
    .filter((tx) => tx.installmentParentId === parentId)
    .sort((a, b) => (a.installmentNo ?? 0) - (b.installmentNo ?? 0))
}

export function investmentTotals(transactions: InvestmentTx[]) {
  return transactions.reduce(
    (acc, tx) => {
      if (tx.type === 'Buy') {
        acc.bought += tx.amount
        acc.buyFees += tx.fees
      } else if (tx.type === 'Sell') {
        acc.sold += tx.amount
      } else {
        acc.dividends += tx.amount
      }
      return acc
    },
    { bought: 0, sold: 0, dividends: 0, buyFees: 0 }
  )
}

export function monthLabelLong(date = new Date()): string {
  return date.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
}

export function yearOptions(transactions: Transaction[], now = new Date()): number[] {
  const set = new Set(transactions.map((tx) => Number(tx.date.slice(0, 4))))
  set.add(now.getFullYear())
  if (transactions.length > 0) {
    const oldest = Math.min(...transactions.map((tx) => Number(tx.date.slice(0, 4))))
    set.add(oldest)
  }
  return [...set].filter((year) => !Number.isNaN(year)).sort((a, b) => b - a)
}

export function previousYearRange(year: number) {
  return {
    start: new Date(year - 1, 0, 1),
    end: new Date(year - 1, 11, 31, 23, 59, 59, 999),
  }
}

export function nextAnniversary(date: string, years = 1): Date {
  return addYears(new Date(date), years)
}

export function rangeFromKey(key: string): DateRange {
  const parts = key.split('-').map(Number)
  const year = parts[0] ?? new Date().getFullYear()
  if (parts.length === 1) {
    return {
      start: new Date(year, 0, 1, 0, 0, 0, 0),
      end: new Date(year, 11, 31, 23, 59, 59, 999),
    }
  }
  const month = (parts[1] ?? 1) - 1
  if (parts.length >= 3) {
    const start = new Date(year, month, parts[2], 0, 0, 0, 0)
    const end = new Date(year, month, parts[2], 23, 59, 59, 999)
    return { start, end }
  }
  const start = new Date(year, month, 1, 0, 0, 0, 0)
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999)
  return { start, end }
}

export interface CardCycle {
  start: Date
  end: Date
  dueDate: Date
}

export function cardCycle(cutoffDay: number, dueDay: number, now = new Date()): CardCycle {
  const cutoff = Math.min(Math.max(cutoffDay || 25, 1), 28)
  const due = Math.min(Math.max(dueDay || 5, 1), 28)

  let end = new Date(now.getFullYear(), now.getMonth(), cutoff, 23, 59, 59, 999)
  if (end > now) end = new Date(now.getFullYear(), now.getMonth() - 1, cutoff, 23, 59, 59, 999)
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1, 0, 0, 0, 0)

  const dueDate = new Date(end.getFullYear(), end.getMonth(), due, 23, 59, 59, 999)
  if (due <= cutoff) dueDate.setMonth(dueDate.getMonth() + 1)

  return { start, end, dueDate }
}

export function daysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.ceil((to.getTime() - from.getTime()) / 86_400_000))
}

export function weeklyTotals(transactions: Transaction[], weeks: number, now = new Date()) {
  return Array.from({ length: weeks }, (_, index) => {
    const end = addDays(now, -7 * (weeks - 1 - index))
    const start = addDays(end, -6)
    const startKey = toISODate(start)
    const endKey = toISODate(end)
    const rangeList = transactions.filter((tx) => {
      const day = tx.date.slice(0, 10)
      return day >= startKey && day <= endKey
    })
    return {
      key: startKey,
      label: `${start.getDate()}/${start.getMonth() + 1}`,
      income: sumTransactions(rangeList, 'income'),
      expense: sumTransactions(rangeList, 'expense'),
    }
  })
}

// ---------------------------------------------------------------------------
// Balance Sheet / Cash Flow
// ---------------------------------------------------------------------------

export function accountBalanceAsOf(
  state: Pick<AppState, 'accounts' | 'transactions' | 'investmentTransactions'>,
  accountId: string,
  asOf: Date
): number {
  const account = state.accounts.find((item) => item.id === accountId)
  if (!account) return 0
  const limit = asOf.getTime()
  let balance = account.initialBalance

  state.transactions.forEach((tx) => {
    if (new Date(tx.date).getTime() > limit) return
    if (tx.type === 'expense' && tx.accountId === accountId) balance -= tx.amount
    if (tx.type === 'income' && tx.accountId === accountId) balance += tx.amount
    if (tx.type === 'transfer') {
      if (tx.accountId === accountId) balance -= tx.amount
      if (tx.toAccountId === accountId) balance += tx.amount
    }
  })

  const txIds = new Set(state.transactions.map((tx) => tx.id))
  state.investmentTransactions.forEach((tx) => {
    if (tx.linkedTxId && txIds.has(tx.linkedTxId)) return
    if (tx.cashAccountId !== accountId) return
    if (new Date(tx.date).getTime() > limit) return
    if (tx.type === 'Buy') balance -= tx.amount
    else balance += tx.amount
  })

  return balance
}

export function assetValueAsOf(
  state: Pick<AppState, 'investmentTransactions' | 'assetValues'>,
  asset: Asset,
  asOf: Date
): number {
  const limit = asOf.getTime()
  const unitsAsOf = state.investmentTransactions
    .filter((tx) => tx.assetId === asset.id && new Date(tx.date).getTime() <= limit)
    .reduce((sum, tx) => {
      if (tx.type === 'Buy') return sum + tx.units
      if (tx.type === 'Sell') return sum - tx.units
      return sum
    }, 0)

  // Latest price known on or before the date (assetValues stores price per unit)
  const prices = state.assetValues
    .filter((item) => item.assetId === asset.id && new Date(item.date).getTime() <= limit)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (prices.length > 0) {
    return Math.max(0, unitsAsOf) * prices[prices.length - 1].value
  }

  const investedAsOf = state.investmentTransactions
    .filter((tx) => tx.assetId === asset.id && new Date(tx.date).getTime() <= limit)
    .reduce((sum, tx) => {
      if (tx.type === 'Buy') return sum + tx.amount
      if (tx.type === 'Sell') return sum - tx.amount
      return sum
    }, 0)
  return Math.max(0, investedAsOf)
}

export function liabilityRemainingAsOf(
  liability: AppState['liabilities'][number],
  asOf: Date
): number {
  // A loan did not exist before its start date: without this the current
  // balance is back-filled for every earlier date (and shows at 100% because
  // there are no repayments to subtract yet).
  if (liability.startDate) {
    const start = new Date(`${liability.startDate.slice(0, 10)}T00:00:00`)
    if (!Number.isNaN(start.getTime()) && asOf.getTime() < start.getTime()) return 0
  }

  const limit = asOf.getTime()
  const paidAfter = liability.payments
    .filter((payment) => new Date(payment.date).getTime() > limit)
    .reduce((sum, payment) => sum + (payment.principal ?? payment.amount), 0)
  return Math.max(0, liability.remaining + paidAfter)
}

export interface BalanceSheetLine {
  id: string
  name: string
  kind: 'account' | 'asset' | 'card' | 'liability'
  value: number
  image?: string
  color?: string
}

export interface BalanceSheetData {
  assets: BalanceSheetLine[]
  liabilities: BalanceSheetLine[]
  totalAssets: number
  totalLiabilities: number
  equity: number
}

export function balanceSheet(state: AppState, asOf: Date): BalanceSheetData {
  const assets: BalanceSheetLine[] = []
  const liabilities: BalanceSheetLine[] = []

  state.accounts
    .filter(
      (account) =>
        account.status === 'Active' && account.type !== 'credit' && account.type !== 'investment'
    )
    .forEach((account) => {
      const value = accountBalanceAsOf(state, account.id, asOf)
      if (Math.abs(value) > 0.005) {
        assets.push({
          id: account.id,
          name: account.name,
          kind: 'account',
          value,
          image: account.image,
          color: '#34c759',
        })
      }
    })

  state.assets
    .filter((asset) => asset.status === 'Active')
    .forEach((asset) => {
      const value = assetValueAsOf(state, asset, asOf)
      if (value > 0.005) {
        assets.push({
          id: asset.id,
          name: asset.name,
          kind: 'asset',
          value,
          image: asset.image,
          color: '#5856d6',
        })
      }
    })

  state.accounts
    .filter((account) => account.type === 'credit')
    .forEach((card) => {
      const used = Math.max(0, -accountBalanceAsOf(state, card.id, asOf))
      if (used > 0.005) {
        liabilities.push({
          id: card.id,
          name: card.name,
          kind: 'card',
          value: used,
          image: card.image,
          color: '#ff3b30',
        })
      }
    })

  state.liabilities.forEach((liability) => {
    const value = liabilityRemainingAsOf(liability, asOf)
    if (value > 0.005) {
      liabilities.push({
        id: liability.id,
        name: liability.name,
        kind: 'liability',
        value,
        image: liability.image,
        color: '#ff3b30',
      })
    }
  })

  const totalAssets = assets.reduce((sum, item) => sum + item.value, 0)
  const totalLiabilities = liabilities.reduce((sum, item) => sum + item.value, 0)

  return {
    assets: assets.sort((a, b) => b.value - a.value),
    liabilities: liabilities.sort((a, b) => b.value - a.value),
    totalAssets,
    totalLiabilities,
    equity: totalAssets - totalLiabilities,
  }
}

/**
 * Fast net-worth history for the hero sparkline. Mirrors `balanceSheet(...).equity`
 * at each day-end but parses dates once and sweeps the pre-parsed arrays, instead
 * of calling the full balance sheet 30 times on every dashboard mount.
 */
export function netWorthTrend(state: AppState, days: number, now = new Date()): number[] {
  const count = Math.max(1, Math.floor(days))
  const txRows = state.transactions.map((tx) => ({ t: new Date(tx.date).getTime(), tx }))
  const txIds = new Set(state.transactions.map((tx) => tx.id))
  const invRows = state.investmentTransactions.map((tx) => ({
    t: new Date(tx.date).getTime(),
    tx,
  }))
  const cashAccounts = state.accounts.filter(
    (account) => account.status === 'Active' && account.type !== 'credit' && account.type !== 'investment'
  )
  const creditCards = state.accounts.filter((account) => account.type === 'credit')
  const allAccounts = state.accounts
  const activeAssets = state.assets
    .filter((asset) => asset.status === 'Active')
    .map((asset) => ({
      prices: state.assetValues
        .filter((item) => item.assetId === asset.id)
        .map((item) => ({ t: new Date(item.date).getTime(), value: item.value }))
        .sort((a, b) => a.t - b.t),
      txs: invRows.filter((row) => row.tx.assetId === asset.id),
    }))
  const liabilities = state.liabilities.map((liability) => {
    const start = liability.startDate
      ? new Date(`${liability.startDate.slice(0, 10)}T00:00:00`).getTime()
      : null
    return {
      liability,
      start,
      payments: liability.payments.map((payment) => ({
        t: new Date(payment.date).getTime(),
        amount: payment.principal ?? payment.amount,
      })),
    }
  })

  const series: number[] = []
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const limit = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 23, 59, 59, 999).getTime()

    // Cash/bank + credit card balances as of the day end.
    const balances = new Map<string, number>()
    allAccounts.forEach((account) => balances.set(account.id, account.initialBalance))
    txRows.forEach(({ t, tx }) => {
      if (t > limit) return
      if (tx.type === 'expense') {
        const current = balances.get(tx.accountId)
        if (current !== undefined) balances.set(tx.accountId, current - tx.amount)
      } else if (tx.type === 'income') {
        const current = balances.get(tx.accountId)
        if (current !== undefined) balances.set(tx.accountId, current + tx.amount)
      } else if (tx.type === 'transfer') {
        const from = balances.get(tx.accountId)
        if (from !== undefined) balances.set(tx.accountId, from - tx.amount)
        if (tx.toAccountId) {
          const to = balances.get(tx.toAccountId)
          if (to !== undefined) balances.set(tx.toAccountId, to + tx.amount)
        }
      }
    })
    invRows.forEach(({ t, tx }) => {
      if (t > limit) return
      if (tx.linkedTxId && txIds.has(tx.linkedTxId)) return
      if (!tx.cashAccountId) return
      const current = balances.get(tx.cashAccountId)
      if (current === undefined) return
      balances.set(tx.cashAccountId, current + (tx.type === 'Buy' ? -tx.amount : tx.amount))
    })

    let totalAssets = 0
    cashAccounts.forEach((account) => {
      totalAssets += balances.get(account.id) ?? 0
    })

    activeAssets.forEach(({ prices, txs }) => {
      let units = 0
      let invested = 0
      txs.forEach(({ t, tx }) => {
        if (t > limit) return
        if (tx.type === 'Buy') {
          units += tx.units
          invested += tx.amount
        } else if (tx.type === 'Sell') {
          units -= tx.units
          invested -= tx.amount
        }
      })
      let price: number | null = null
      for (const item of prices) {
        if (item.t > limit) break
        price = item.value
      }
      const value = price !== null ? Math.max(0, units) * price : Math.max(0, invested)
      if (value > 0.005) totalAssets += value
    })

    let totalLiabilities = 0
    creditCards.forEach((card) => {
      const used = Math.max(0, -(balances.get(card.id) ?? 0))
      if (used > 0.005) totalLiabilities += used
    })
    liabilities.forEach(({ liability, start, payments }) => {
      if (start !== null && Number.isFinite(start) && limit < start) return
      let paidAfter = 0
      payments.forEach((payment) => {
        if (payment.t > limit) paidAfter += payment.amount
      })
      const remaining = Math.max(0, liability.remaining + paidAfter)
      if (remaining > 0.005) totalLiabilities += remaining
    })

    series.push(totalAssets - totalLiabilities)
  }
  return series
}

export interface CashFlowLine {
  id: string
  name: string
  amount: number
  type: 'inflow' | 'outflow'
  image?: string
  categoryId?: string
  color?: string
  /** Transaction ids that contribute to this line (used for an exact drilldown). */
  transactionIds?: string[]
  /** Source record type for specialized drilldowns (investment trades vs transfer rows). */
  recordType?: 'investment' | 'transaction'
}

export interface CashFlowSection {
  total: number
  details: CashFlowLine[]
}

export interface CashFlowData {
  startingBalance: number
  endingBalance: number
  operatingInflows: CashFlowSection
  operatingOutflows: CashFlowSection
  investing: CashFlowSection
  financing: CashFlowSection
  netCashFlow: number
}

const CASH_ACCOUNT_TYPES = new Set<Account['type']>(['cash', 'bank', 'savings', 'receivable'])

/**
 * Cash flow statement mirroring Code.gs `generateCashFlowStatement`.
 *
 * Rules that matter for correctness:
 * - Credit-card purchases/cashbacks do not move cash; they are excluded from operating flows.
 *   The cash effect appears later as a financing outflow when the card bill is paid.
 * - Investment dividends are already represented by their linked Income transaction
 *   (operating inflow), so the investment `Dividend` record must not be counted again.
 * - Investment Buy/Sell only counts when settled from a non-credit cash account.
 * - Transfers from `liability_*` are financing inflows; transfers to `liability_*` are
 *   financing outflows. Transfers between cash accounts are internal and ignored.
 */
export function cashFlowStatement(state: AppState, range: DateRange): CashFlowData {
  const start = range.start.getTime()
  const end = range.end.getTime()
  const inRange = (date: string) => {
    const value = new Date(date).getTime()
    return value >= start && value <= end
  }

  const accountById = new Map(state.accounts.map((account) => [account.id, account]))
  const creditCardIds = new Set(
    state.accounts.filter((account) => account.type === 'credit').map((account) => account.id)
  )
  const cashAccounts = state.accounts.filter((account) => CASH_ACCOUNT_TYPES.has(account.type))
  const cashAccountIds = new Set(cashAccounts.map((account) => account.id))

  const cashDelta = (tx: Transaction): number => {
    if (tx.type === 'income') return cashAccountIds.has(tx.accountId) ? tx.amount : 0
    if (tx.type === 'expense') return cashAccountIds.has(tx.accountId) ? -tx.amount : 0
    let delta = 0
    if (cashAccountIds.has(tx.accountId)) delta -= tx.amount
    if (tx.toAccountId && cashAccountIds.has(tx.toAccountId)) delta += tx.amount
    return delta
  }

  const startingBalance =
    cashAccounts.reduce((sum, account) => sum + account.initialBalance, 0) +
    state.transactions
      .filter((tx) => new Date(tx.date).getTime() < start)
      .reduce((sum, tx) => sum + cashDelta(tx), 0)

  const rangeTx = state.transactions.filter((tx) => inRange(tx.date))
  const isNonCashAccrual = (tx: Transaction) => !tx.accountId && !tx.toAccountId

  type FlowAggregate = { amount: number; transactionIds: Set<string> }
  const addCategory = (totals: Map<string, FlowAggregate>, tx: Transaction) => {
    const accumulate = (categoryId: string, amount: number) => {
      const current = totals.get(categoryId) ?? { amount: 0, transactionIds: new Set<string>() }
      current.amount += amount
      current.transactionIds.add(tx.id)
      totals.set(categoryId, current)
    }
    if (tx.splits && tx.splits.length > 0) {
      tx.splits.forEach((split) => accumulate(split.categoryId, split.amount))
      return
    }
    accumulate(tx.categoryId ?? 'uncategorized', tx.amount)
  }

  const incomeTotals = new Map<string, FlowAggregate>()
  const expenseTotals = new Map<string, FlowAggregate>()
  const ccPayments = new Map<string, FlowAggregate>()
  const loanReceived = new Map<string, FlowAggregate>()
  const loanRepayments = new Map<string, FlowAggregate>()

  rangeTx.forEach((tx) => {
    if (tx.type === 'income') {
      // Cashback reduces card debt; it is not cash received.
      if (creditCardIds.has(tx.accountId) || isNonCashAccrual(tx)) return
      addCategory(incomeTotals, tx)
      return
    }
    if (tx.type === 'expense') {
      // Card purchases affect the card balance, not cash, until the bill is paid.
      if (creditCardIds.has(tx.accountId) || isNonCashAccrual(tx)) return
      addCategory(expenseTotals, tx)
      return
    }
    if (tx.type !== 'transfer') return

    const from = tx.accountId
    const to = tx.toAccountId
    if (to && creditCardIds.has(to) && !creditCardIds.has(from)) {
      const current = ccPayments.get(to) ?? { amount: 0, transactionIds: new Set<string>() }
      current.amount += tx.amount
      current.transactionIds.add(tx.id)
      ccPayments.set(to, current)
      return
    }
    if (from && from.startsWith('liability_')) {
      const liabilityId = from.slice('liability_'.length)
      const current = loanReceived.get(liabilityId) ?? { amount: 0, transactionIds: new Set<string>() }
      current.amount += tx.amount
      current.transactionIds.add(tx.id)
      loanReceived.set(liabilityId, current)
      return
    }
    if (to && to.startsWith('liability_')) {
      const liabilityId = to.slice('liability_'.length)
      const current = loanRepayments.get(liabilityId) ?? { amount: 0, transactionIds: new Set<string>() }
      current.amount += tx.amount
      current.transactionIds.add(tx.id)
      loanRepayments.set(liabilityId, current)
    }
  })

  const categorySection = (
    totals: Map<string, FlowAggregate>,
    type: 'inflow' | 'outflow'
  ): CashFlowSection => {
    const details: CashFlowLine[] = [...totals.entries()]
      .filter(([, value]) => Math.abs(value.amount) > 0.005)
      .map(([categoryId, value]) => {
        const category = state.categories.find((item) => item.id === categoryId)
        return {
          id: categoryId,
          name: category?.name ?? 'ไม่ระบุหมวด',
          amount: value.amount,
          type,
          image: category?.image,
          categoryId,
          color: category?.color,
          transactionIds: [...value.transactionIds],
        }
      })
      .sort((a, b) => b.amount - a.amount)

    return {
      total: details.reduce((sum, line) => sum + line.amount, 0),
      details,
    }
  }

  const operatingInflows = categorySection(incomeTotals, 'inflow')
  const operatingOutflows = categorySection(expenseTotals, 'outflow')

  // Investing: only Buy/Sell settled from a non-credit cash account. Dividends are
  // represented by their linked Income transaction and must not be counted twice.
  const investingBuys = new Map<string, FlowAggregate>()
  const investingSells = new Map<string, FlowAggregate>()
  state.investmentTransactions
    .filter((tx) => inRange(tx.date))
    .forEach((tx) => {
      if (creditCardIds.has(tx.cashAccountId)) return
      const target = tx.type === 'Buy' ? investingBuys : tx.type === 'Sell' ? investingSells : null
      if (!target) return
      const current = target.get(tx.assetId) ?? { amount: 0, transactionIds: new Set<string>() }
      current.amount += tx.amount
      current.transactionIds.add(tx.id)
      target.set(tx.assetId, current)
    })

  const investingDetails: CashFlowLine[] = []
  investingBuys.forEach((value, assetId) => {
    const asset = state.assets.find((item) => item.id === assetId)
    investingDetails.push({
      id: `buy-${assetId}`,
      name: `ซื้อ ${asset?.name ?? 'สินทรัพย์'}`,
      amount: -value.amount,
      type: 'outflow',
      image: asset?.image,
      color: asset ? '#5856d6' : undefined,
      transactionIds: [...value.transactionIds],
      recordType: 'investment',
    })
  })
  investingSells.forEach((value, assetId) => {
    const asset = state.assets.find((item) => item.id === assetId)
    investingDetails.push({
      id: `sell-${assetId}`,
      name: `ขาย ${asset?.name ?? 'สินทรัพย์'}`,
      amount: value.amount,
      type: 'inflow',
      image: asset?.image,
      color: asset ? '#5856d6' : undefined,
      transactionIds: [...value.transactionIds],
      recordType: 'investment',
    })
  })
  investingDetails.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
  const investingTotal = investingDetails.reduce((sum, line) => sum + line.amount, 0)

  const financingDetails: CashFlowLine[] = []
  ccPayments.forEach((value, cardId) => {
    const account = accountById.get(cardId)
    financingDetails.push({
      id: `cc-${cardId}`,
      name: `ชำระบัตรเครดิต: ${account?.name ?? ''}`.trim(),
      amount: -value.amount,
      type: 'outflow',
      image: account?.image,
      transactionIds: [...value.transactionIds],
      recordType: 'transaction',
    })
  })
  loanReceived.forEach((value, liabilityId) => {
    const liability = state.liabilities.find((item) => item.id === liabilityId)
    financingDetails.push({
      id: `loan-in-${liabilityId}`,
      name: `รับเงินกู้: ${liability?.name ?? ''}`.trim(),
      amount: value.amount,
      type: 'inflow',
      image: liability?.image,
      transactionIds: [...value.transactionIds],
      recordType: 'transaction',
    })
  })
  loanRepayments.forEach((value, liabilityId) => {
    const liability = state.liabilities.find((item) => item.id === liabilityId)
    financingDetails.push({
      id: `loan-out-${liabilityId}`,
      name: `ชำระคืนเงินต้น: ${liability?.name ?? ''}`.trim(),
      amount: -value.amount,
      type: 'outflow',
      image: liability?.image,
      transactionIds: [...value.transactionIds],
      recordType: 'transaction',
    })
  })
  financingDetails.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
  const financingTotal = financingDetails.reduce((sum, line) => sum + line.amount, 0)

  const netCashFlow =
    operatingInflows.total - operatingOutflows.total + investingTotal + financingTotal

  return {
    startingBalance,
    endingBalance: startingBalance + netCashFlow,
    operatingInflows,
    operatingOutflows,
    investing: { total: investingTotal, details: investingDetails },
    financing: { total: financingTotal, details: financingDetails },
    netCashFlow,
  }
}

// ---------------------------------------------------------------------------
// Investment position replay + Liability repayment stats (for detail cards)
// ---------------------------------------------------------------------------

export interface InvestmentPosition {
  units: number
  cost: number
  avg: number
}

export function investmentPositions(
  state: Pick<AppState, 'investmentTransactions'>,
  assetId: string
): { postByTxId: Record<string, InvestmentPosition>; current: InvestmentPosition } {
  const txs = state.investmentTransactions
    .filter((inv) => inv.assetId === assetId)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  const postByTxId: Record<string, InvestmentPosition> = {}
  let units = 0
  let cost = 0
  txs.forEach((tx) => {
    if (tx.type === 'Buy') {
      units += tx.units
      cost += tx.amount
    } else if (tx.type === 'Sell') {
      const avg = units > 0 ? cost / units : 0
      const costSold = avg * tx.units
      units -= tx.units
      cost -= costSold
    }
    postByTxId[tx.id] = { units, cost, avg: units > 0 ? cost / units : 0 }
  })
  const last = txs.length > 0 ? postByTxId[txs[txs.length - 1].id] : { units: 0, cost: 0, avg: 0 }
  return { postByTxId, current: last }
}

export interface LiabilityPaymentStats {
  totalPrincipalPaid: number
  totalInterestPaid: number
  paymentCount: number
}

export function liabilityPaymentStats(
  state: Pick<AppState, 'transactions' | 'categories'>,
  liabilityId: string,
  liabilityName: string,
  cutoff?: Date
): LiabilityPaymentStats {
  let totalPrincipalPaid = 0
  let totalInterestPaid = 0
  let paymentCount = 0
  const interestCategory = state.categories.find((c) => c.name === 'ดอกเบี้ยจ่าย' && c.type === 'expense')
  const liabilityAccountId = `liability_${liabilityId}`
  const cutoffMs = cutoff ? cutoff.getTime() : Infinity
  const seen = new Set<string>()

  state.transactions.forEach((tx) => {
    if (new Date(tx.date).getTime() > cutoffMs) return
    let isPayment = false
    if (tx.type === 'transfer' && tx.toAccountId === liabilityAccountId) {
      totalPrincipalPaid += tx.amount
      isPayment = true
    } else if (
      interestCategory &&
      tx.type === 'expense' &&
      tx.categoryId === interestCategory.id &&
      tx.note.includes(`ดอกเบี้ยเงินกู้: ${liabilityName}`)
    ) {
      totalInterestPaid += tx.amount
      isPayment = true
    }
    if (isPayment) {
      if (tx.splitParentId) {
        if (!seen.has(tx.splitParentId)) {
          seen.add(tx.splitParentId)
          paymentCount += 1
        }
      } else {
        paymentCount += 1
      }
    }
  })

  return { totalPrincipalPaid, totalInterestPaid, paymentCount }
}

export function liabilityBalanceAsOf(
  state: Pick<AppState, 'transactions'>,
  liabilityId: string,
  balanceNow: number,
  cutoff: Date
): number {
  const liabilityAccountId = `liability_${liabilityId}`
  const cutoffMs = cutoff.getTime()
  let later = 0
  state.transactions.forEach((tx) => {
    if (
      tx.type === 'transfer' &&
      tx.toAccountId === liabilityAccountId &&
      new Date(tx.date).getTime() > cutoffMs
    ) {
      later += tx.amount
    }
  })
  return balanceNow + later
}
