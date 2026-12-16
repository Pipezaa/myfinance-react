import { describe, expect, it } from 'vitest'
import { buildPivot, pivotPeriodKey } from './pivot'
import type { DateRange } from './analytics'
import type { Account, Category, Transaction } from './types'

const bank: Account = { id: 'bank', name: 'ธนาคาร', type: 'bank', status: 'Active', initialBalance: 0 }
const cash: Account = { id: 'cash', name: 'เงินสด', type: 'cash', status: 'Active', initialBalance: 0 }
const savings: Account = { id: 'savings', name: 'เงินออม', type: 'savings', status: 'Active', initialBalance: 0 }
const credit: Account = { id: 'credit', name: 'บัตร', type: 'credit', status: 'Active', initialBalance: 0 }
const receivable: Account = { id: 'receivable', name: 'ลูกหนี้', type: 'receivable', status: 'Active', initialBalance: 0 }

const food: Category = { id: 'food', name: 'อาหาร', type: 'expense', status: 'Active' }
const travel: Category = { id: 'travel', name: 'เดินทาง', type: 'expense', status: 'Active' }
const salary: Category = { id: 'salary', name: 'เงินเดือน', type: 'income', status: 'Active' }

function tx(overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'type' | 'accountId' | 'amount'>): Transaction {
  return { note: '', isPaid: true, ...overrides }
}

const range: DateRange = {
  start: new Date('2026-11-01T00:00:00'),
  end: new Date('2026-12-31T23:59:59'),
}

const transactions: Transaction[] = [
  tx({ id: 'exp-food', date: '2026-11-10T10:00', type: 'expense', accountId: 'bank', amount: 100, categoryId: 'food' }),
  tx({ id: 'inc-salary', date: '2026-11-01T09:00', type: 'income', accountId: 'bank', amount: 5000, categoryId: 'salary' }),
  tx({ id: 'move', date: '2026-12-02T09:00', type: 'transfer', accountId: 'bank', toAccountId: 'savings', amount: 200 }),
  tx({ id: 'exp-credit', date: '2026-12-03T09:00', type: 'expense', accountId: 'credit', amount: 50, categoryId: 'food' }),
  tx({
    id: 'split',
    date: '2026-12-04T09:00',
    type: 'expense',
    accountId: 'bank',
    amount: 100,
    splits: [
      { categoryId: 'food', amount: 60 },
      { categoryId: 'travel', amount: 40 },
    ],
  }),
  tx({ id: 'out-of-range', date: '2026-10-01T09:00', type: 'expense', accountId: 'bank', amount: 999, categoryId: 'food' }),
  tx({
    id: 'receivable-income',
    date: '2026-12-05T09:00',
    type: 'income',
    accountId: 'receivable',
    amount: 300,
    categoryId: 'salary',
    payeeId: 'payee-coffee',
  }),
]

const input = {
  transactions,
  categories: [food, travel, salary],
  accounts: [bank, cash, savings, credit, receivable],
  payees: [{ id: 'payee-coffee', name: 'ร้านกาแฟ', status: 'Active' as const }],
}

describe('pivotPeriodKey', () => {
  it('groups by month or year', () => {
    expect(pivotPeriodKey('2026-12-04T09:00', 'month')).toBe('2026-12')
    expect(pivotPeriodKey('2026-12-04T09:00', 'year')).toBe('2026')
  })
})

describe('buildPivot', () => {
  it('builds a P&L pivot with income positive, expense negative and splits expanded', () => {
    const result = buildPivot(input, range, 'pl', 'month')

    expect(result.columns).toEqual(['2026-11', '2026-12'])
    const ids = result.rows.map((row) => row.id)
    expect(new Set(ids)).toEqual(new Set(['food', 'travel', 'salary']))
    // The original report groups รายจ่าย first, then รายรับ.
    expect(ids[ids.length - 1]).toBe('salary')
    expect(result.rows.find((row) => row.id === 'food')?.group).toBe('Expense')

    const foodRow = result.rows.find((row) => row.id === 'food')!
    expect(foodRow.values['2026-11']).toBe(-100)
    expect(foodRow.values['2026-12']).toBe(-110) // -50 card + -60 split
    expect(foodRow.total).toBe(-210)

    const travelRow = result.rows.find((row) => row.id === 'travel')!
    expect(travelRow.values['2026-12']).toBe(-40)

    const salaryRow = result.rows.find((row) => row.id === 'salary')!
    expect(salaryRow.values['2026-11']).toBe(5000)

    expect(result.columnTotals['2026-11']).toBe(4900)
    expect(result.columnTotals['2026-12']).toBe(150) // -110 food -40 travel +300 salary
    expect(result.grandTotal).toBe(5050)
  })

  it('keeps split contributions so cell drilldowns match the cell value', () => {
    const result = buildPivot(input, range, 'pl', 'month')
    const foodRow = result.rows.find((row) => row.id === 'food')!
    const contributions = foodRow.contributions['2026-12']
    expect(contributions).toHaveLength(2)
    expect(contributions.reduce((sum, item) => sum + item.amount, 0)).toBe(-110)
    expect(contributions.some((item) => item.id.endsWith('-split-0'))).toBe(true)
  })

  it('builds a cash flow pivot from cash/bank accounts only', () => {
    const result = buildPivot(input, range, 'cashflow', 'month')

    const bankRow = result.rows.find((row) => row.id === 'bank')!
    expect(bankRow.values['2026-11']).toBe(4900) // +5000 salary -100 food
    expect(bankRow.values['2026-12']).toBe(-300) // -200 transfer -100 split expense
    expect(bankRow.total).toBe(4600)

    const savingsRow = result.rows.find((row) => row.id === 'savings')!
    expect(savingsRow.values['2026-12']).toBe(200)

    // Credit cards are not cash accounts.
    expect(result.rows.some((row) => row.id === 'credit')).toBe(false)

    // Receivables are treated as cash accounts, like the original report.
    const receivableRow = result.rows.find((row) => row.id === 'receivable')!
    expect(receivableRow.values['2026-12']).toBe(300)

    expect(result.grandTotal).toBe(5100)
  })

  it('labels drilldown rows with the payee instead of the category', () => {
    const result = buildPivot(input, range, 'pl', 'month')
    const contribution = result.rows
      .flatMap((row) => Object.values(row.contributions).flat())
      .find((item) => item.transactionId === 'receivable-income')!
    expect(contribution.title).toBe('ร้านกาแฟ')
  })

  it('supports yearly grouping and skips out-of-range rows', () => {
    const result = buildPivot(input, range, 'pl', 'year')
    expect(result.columns).toEqual(['2026'])
    const foodRow = result.rows.find((row) => row.id === 'food')!
    expect(foodRow.total).toBe(-210) // 2026-10 row is outside the range
  })
})
