import type { DateRange } from './analytics'
import type { Account, Category, Payee, Transaction } from './types'
import { categoryLabelForTx } from './types'

export type PivotReportType = 'pl' | 'cashflow'
export type PivotGroupBy = 'month' | 'year'

export interface PivotContribution {
  id: string
  date: string
  title: string
  subtitle?: string
  amount: number
  transactionId: string
  image?: string
  fallback?: string
}

export interface PivotRow {
  id: string
  name: string
  image?: string
  /** Category side for P&L rows (matches the original Pivot report grouping). */
  group?: 'Income' | 'Expense'
  values: Record<string, number>
  contributions: Record<string, PivotContribution[]>
  total: number
}

export interface PivotResult {
  reportType: PivotReportType
  rows: PivotRow[]
  columns: string[]
  columnTotals: Record<string, number>
  grandTotal: number
}

interface PivotInput {
  transactions: Transaction[]
  categories: Category[]
  accounts: Account[]
  payees?: Payee[]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Month key (YYYY-MM) or year key (YYYY) — both sort lexicographically. */
export function pivotPeriodKey(iso: string, groupBy: PivotGroupBy): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (groupBy === 'year') return String(date.getFullYear())
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

/** Cash accounts match Code.gs `generatePivotReport` (Bank/Cash/Account Receivable). */
function isCashAccount(account: Account): boolean {
  return (
    account.type === 'cash' ||
    account.type === 'bank' ||
    account.type === 'savings' ||
    account.type === 'receivable'
  )
}

/**
 * Client-side mirror of Code.gs `generatePivotReport`:
 * - PL: income positive, expense negative, split rows expanded per category
 * - cashflow: signed movements of cash/bank accounts, including both sides of transfers
 */
export function buildPivot(
  input: PivotInput,
  range: DateRange,
  reportType: PivotReportType,
  groupBy: PivotGroupBy
): PivotResult {
  const { transactions, categories, accounts } = input
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const accountById = new Map(accounts.map((account) => [account.id, account]))
  const payeeById = new Map((input.payees ?? []).map((payee) => [payee.id, payee]))
  const cashIds = new Set(accounts.filter(isCashAccount).map((account) => account.id))

  const start = range.start.getTime()
  const end = range.end.getTime()
  const rows = new Map<string, PivotRow>()
  const columns = new Set<string>()

  const add = (
    key: string,
    name: string,
    image: string | undefined,
    group: PivotRow['group'],
    period: string,
    amount: number,
    contribution: PivotContribution
  ) => {
    if (!period) return
    let row = rows.get(key)
    if (!row) {
      row = { id: key, name, image, group, values: {}, contributions: {}, total: 0 }
      rows.set(key, row)
    }
    row.values[period] = (row.values[period] ?? 0) + amount
    row.total += amount
    const list = row.contributions[period] ?? []
    list.push(contribution)
    row.contributions[period] = list
    columns.add(period)
  }

  transactions.forEach((tx) => {
    const time = new Date(tx.date).getTime()
    if (Number.isNaN(time) || time < start || time > end) return

    const period = pivotPeriodKey(tx.date, groupBy)
    if (!period) return
    const payee = tx.payeeId ? payeeById.get(tx.payeeId) : undefined
    const category = tx.categoryId ? categoryById.get(tx.categoryId) : undefined
    // The drilldown is already scoped to the row's category/account, so show who
    // the money went to (payee) instead of repeating the category name.
    const title = payee?.name || tx.note || category?.name || categoryLabelForTx(tx, categories)
    const noteSubtitle = payee && tx.note ? tx.note : undefined

    if (reportType === 'pl') {
      if (tx.type !== 'income' && tx.type !== 'expense') return
      const sign = tx.type === 'income' ? 1 : -1

      if (tx.splits && tx.splits.length > 0) {
        tx.splits.forEach((split, index) => {
          const splitCategory = categoryById.get(split.categoryId)
          if (!splitCategory) return
          add(
            splitCategory.id,
            splitCategory.name,
            splitCategory.image,
            splitCategory.type === 'income' ? 'Income' : 'Expense',
            period,
            sign * split.amount,
            {
              id: `${tx.id}-split-${index}`,
              date: tx.date,
              title,
              subtitle: noteSubtitle,
              amount: sign * split.amount,
              transactionId: tx.id,
              image: payee?.image ?? splitCategory.image,
              fallback: payee ? '🏪' : '🏷️',
            }
          )
        })
        return
      }

      if (!category) return
      add(
        category.id,
        category.name,
        category.image,
        category.type === 'income' ? 'Income' : 'Expense',
        period,
        sign * tx.amount,
        {
          id: tx.id,
          date: tx.date,
          title,
          subtitle: noteSubtitle,
          amount: sign * tx.amount,
          transactionId: tx.id,
          image: payee?.image ?? category.image,
          fallback: payee ? '🏪' : '🏷️',
        }
      )
      return
    }

    // Cash flow: expense/transfer leave the source account, income/transfer enter the target.
    const categoryPart = category && category.name !== title ? category.name : undefined

    if (tx.type === 'income') {
      if (!cashIds.has(tx.accountId)) return
      const account = accountById.get(tx.accountId)
      add(
        tx.accountId,
        account?.name ?? 'บัญชี',
        account?.image,
        undefined,
        period,
        tx.amount,
        {
          id: tx.id,
          date: tx.date,
          title,
          subtitle: ['เงินเข้า', categoryPart, noteSubtitle].filter(Boolean).join(' • '),
          amount: tx.amount,
          transactionId: tx.id,
          image: payee?.image ?? category?.image ?? account?.image,
          fallback: payee ? '🏪' : category ? '🏷️' : '🏦',
        }
      )
      return
    }

    if (cashIds.has(tx.accountId)) {
      const account = accountById.get(tx.accountId)
      const direction = tx.type === 'transfer' ? 'โอนออก' : 'เงินออก'
      add(
        tx.accountId,
        account?.name ?? 'บัญชี',
        account?.image,
        undefined,
        period,
        -tx.amount,
        {
          id: `${tx.id}-out`,
          date: tx.date,
          title,
          subtitle: [direction, categoryPart, noteSubtitle].filter(Boolean).join(' • '),
          amount: -tx.amount,
          transactionId: tx.id,
          image: payee?.image ?? category?.image ?? account?.image,
          fallback: payee ? '🏪' : category ? '🏷️' : '🏦',
        }
      )
    }

    if (tx.type === 'transfer' && tx.toAccountId && cashIds.has(tx.toAccountId)) {
      const account = accountById.get(tx.toAccountId)
      add(
        tx.toAccountId,
        account?.name ?? 'บัญชี',
        account?.image,
        undefined,
        period,
        tx.amount,
        {
          id: `${tx.id}-in`,
          date: tx.date,
          title,
          subtitle: ['โอนเข้า', noteSubtitle].filter(Boolean).join(' • '),
          amount: tx.amount,
          transactionId: tx.id,
          image: payee?.image ?? account?.image,
          fallback: payee ? '🏪' : '🏦',
        }
      )
    }
  })

  const sortedColumns = [...columns].sort()
  const sortedRows = [...rows.values()].sort((a, b) => {
    if (reportType === 'pl' && a.group !== b.group) {
      // Same order as the original report: รายจ่าย first, then รายรับ.
      return String(a.group).localeCompare(String(b.group))
    }
    return a.name.localeCompare(b.name, 'th')
  })

  // Floating point sums can leave -0.0000001; treat those as zero.
  const clean = (value: number) => (Math.abs(value) < 0.005 ? 0 : Math.round(value * 100) / 100)
  sortedRows.forEach((row) => {
    Object.keys(row.values).forEach((key) => {
      row.values[key] = clean(row.values[key])
    })
    row.total = clean(row.total)
  })

  const columnTotals: Record<string, number> = {}
  sortedColumns.forEach((column) => {
    columnTotals[column] = clean(
      sortedRows.reduce((sum, row) => sum + (row.values[column] ?? 0), 0)
    )
  })
  const grandTotal = clean(Object.values(columnTotals).reduce((sum, value) => sum + value, 0))

  return {
    reportType,
    rows: sortedRows,
    columns: sortedColumns,
    columnTotals,
    grandTotal,
  }
}
