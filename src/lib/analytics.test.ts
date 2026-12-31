import { describe, expect, it } from 'vitest'
import {
  balanceSheet,
  budgetStatuses,
  cashFlowStatement,
  categoryBreakdown,
  creditCardSummary,
  filterTransactions,
  latestRecordedTransactions,
  liabilityRemainingAsOf,
  monthlyTotals,
  netWorthTrend,
} from './analytics'
import type { Account, AppState, Budget, Category, InvestmentTx, Liability, Transaction } from './types'

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    accounts: [],
    categories: [],
    assets: [],
    payees: [],
    tags: [],
    liabilities: [],
    budgets: [],
    transactions: [],
    investmentTransactions: [],
    assetValues: [],
    preferences: {
      displayName: 'Test',
      email: '',
      phone: '',
      currency: 'THB',
      dateFormat: 'DD/MM/YYYY',
      language: 'th',
      savingsGoal: 30,
      notifications: {},
      widgets: {},
      widgetOrder: [],
    },
    ...overrides,
  }
}

function makeTx(overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'type' | 'accountId' | 'amount'>): Transaction {
  return {
    note: '',
    isPaid: true,
    ...overrides,
  }
}

const food: Category = { id: 'cat-food', name: 'อาหาร', type: 'expense', status: 'Active' }
const travel: Category = { id: 'cat-travel', name: 'เดินทาง', type: 'expense', status: 'Active' }

describe('categoryBreakdown', () => {
  it('splits category totals for split transactions', () => {
    const state = makeState({
      categories: [food, travel],
      transactions: [
        makeTx({
          id: 'tx-split',
          date: '2026-12-05T10:00',
          type: 'expense',
          accountId: 'cash',
          amount: 100,
          splits: [
            { categoryId: food.id, amount: 60 },
            { categoryId: travel.id, amount: 40 },
          ],
        }),
        makeTx({
          id: 'tx-food',
          date: '2026-12-06T10:00',
          type: 'expense',
          accountId: 'cash',
          amount: 50,
          categoryId: food.id,
        }),
      ],
    })

    const rows = categoryBreakdown(state.transactions, state.categories, 'expense')
    expect(rows.find((row) => row.categoryId === food.id)?.amount).toBe(110)
    expect(rows.find((row) => row.categoryId === travel.id)?.amount).toBe(40)
  })
})

describe('monthlyTotals', () => {
  it('keeps unique consecutive months when anchored on the 31st', () => {
    const rows = monthlyTotals([], 12, new Date(2026, 11, 31))
    expect(rows.map((row) => row.key)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ])
    expect(new Set(rows.map((row) => row.key)).size).toBe(12)
  })
})

describe('liabilityRemainingAsOf', () => {
  it('does not back-fill a loan before its start date', () => {
    const loan: Liability = {
      id: 'loan-1',
      name: 'เงินกู้',
      type: 'personal',
      status: 'Active',
      principal: 100_000,
      remaining: 100_000,
      rate: 0,
      monthly: 0,
      dueDay: 1,
      startDate: '2026-04-10',
      payments: [],
    }

    expect(liabilityRemainingAsOf(loan, new Date(2025, 11, 31))).toBe(0)
    expect(liabilityRemainingAsOf(loan, new Date(2026, 3, 9))).toBe(0)
    expect(liabilityRemainingAsOf(loan, new Date(2026, 3, 10))).toBe(100_000)
  })
})

describe('filterTransactions', () => {
  it('matches a category inside a split transaction', () => {
    const state = makeState({
      transactions: [
        makeTx({
          id: 'tx-split',
          date: '2026-12-05T10:00',
          type: 'expense',
          accountId: 'cash',
          amount: 100,
          splits: [
            { categoryId: food.id, amount: 60 },
            { categoryId: travel.id, amount: 40 },
          ],
        }),
      ],
    })

    expect(filterTransactions(state.transactions, { categoryId: food.id })).toHaveLength(1)
    expect(filterTransactions(state.transactions, { categoryId: 'cat-other' })).toHaveLength(0)
  })
})

describe('budgetStatuses', () => {
  it('counts only the matching split amount for the budget category', () => {
    const budget: Budget = {
      id: 'bud-1',
      categoryId: food.id,
      amount: 150,
      period: '2026-12',
    }
    const state = makeState({
      categories: [food, travel],
      budgets: [budget],
      transactions: [
        makeTx({
          id: 'tx-split',
          date: '2026-12-05T10:00',
          type: 'expense',
          accountId: 'cash',
          amount: 100,
          splits: [
            { categoryId: food.id, amount: 60 },
            { categoryId: travel.id, amount: 40 },
          ],
        }),
        makeTx({
          id: 'tx-food',
          date: '2026-12-06T10:00',
          type: 'expense',
          accountId: 'cash',
          amount: 50,
          categoryId: food.id,
        }),
      ],
    })

    const [status] = budgetStatuses(state, '2026-12')
    expect(status.spent).toBe(110)
    expect(status.remaining).toBe(40)
    expect(status.over).toBe(false)
  })
})

describe('creditCardSummary', () => {
  it('separates outstanding statement items from unbilled spending', () => {
    const card: Account = {
      id: 'card',
      name: 'Card',
      type: 'credit',
      status: 'Active',
      initialBalance: 0,
      creditLimit: 100_000,
      cutoffDay: 25,
      dueDay: 5,
    }
    const state = makeState({
      accounts: [card],
      transactions: [
        makeTx({
          id: 'tx-outstanding',
          date: '2026-11-20T10:00',
          type: 'expense',
          accountId: card.id,
          amount: 100,
          isPaid: false,
        }),
        makeTx({
          id: 'tx-cashback',
          date: '2026-11-21T10:00',
          type: 'income',
          accountId: card.id,
          amount: 10,
          isPaid: false,
        }),
        makeTx({
          id: 'tx-unbilled',
          date: '2026-12-10T10:00',
          type: 'expense',
          accountId: card.id,
          amount: 200,
          isPaid: false,
        }),
      ],
    })

    const summary = creditCardSummary(state, card, new Date(2026, 11, 16, 12, 0))
    expect(summary.outstandingBalance).toBe(90)
    expect(summary.unbilledBalance).toBe(200)
    expect(summary.currentUsage).toBe(290)
    expect(summary.statementDate.getMonth()).toBe(10) // 25 Nov 2026
    expect(summary.dueDate.getMonth()).toBe(11) // 15 Dec 2026
  })
})

describe('cashFlowStatement', () => {
  const cash: Account = {
    id: 'cash',
    name: 'Cash',
    type: 'cash',
    status: 'Active',
    initialBalance: 1000,
  }
  const savings: Account = {
    id: 'savings',
    name: 'Savings',
    type: 'savings',
    status: 'Active',
    initialBalance: 0,
  }
  const card: Account = {
    id: 'card',
    name: 'Card',
    type: 'credit',
    status: 'Active',
    initialBalance: 0,
    creditLimit: 100_000,
  }
  const december = {
    start: new Date(2026, 11, 1),
    end: new Date(2026, 11, 31, 23, 59, 59, 999),
  }

  it('classifies operating, investing and financing flows', () => {
    const investment: InvestmentTx = {
      id: 'inv-1',
      date: '2026-12-20',
      assetId: 'asset-1',
      cashAccountId: cash.id,
      type: 'Buy',
      units: 1,
      price: 100,
      fees: 0,
      amount: 100,
    }
    const state = makeState({
      accounts: [cash, savings, card],
      transactions: [
        makeTx({
          id: 'income',
          date: '2026-12-05T10:00',
          type: 'income',
          accountId: cash.id,
          amount: 500,
        }),
        makeTx({
          id: 'expense',
          date: '2026-12-06T10:00',
          type: 'expense',
          accountId: cash.id,
          amount: 200,
        }),
        makeTx({
          id: 'transfer-savings',
          date: '2026-12-07T10:00',
          type: 'transfer',
          accountId: cash.id,
          toAccountId: savings.id,
          amount: 100,
        }),
        makeTx({
          id: 'transfer-card',
          date: '2026-12-08T10:00',
          type: 'transfer',
          accountId: cash.id,
          toAccountId: card.id,
          amount: 300,
        }),
      ],
      investmentTransactions: [investment],
    })

    const flow = cashFlowStatement(state, december)

    expect(flow.startingBalance).toBe(1000)
    expect(flow.operatingInflows.total).toBe(500)
    expect(flow.operatingOutflows.total).toBe(200)
    expect(flow.investing.total).toBe(-100)
    expect(flow.financing.total).toBe(-300)
    expect(flow.netCashFlow).toBe(-100)
    expect(flow.endingBalance).toBe(900)
  })

  it('excludes credit-card spending/cashback and avoids double counting dividends', () => {
    const dividendCategory: Category = {
      id: 'cat-dividend',
      name: 'เงินปันผล',
      type: 'income',
      status: 'Active',
    }
    const incomeId = 'tx-dividend-income'
    const state = makeState({
      accounts: [cash, card],
      categories: [dividendCategory],
      assets: [{ id: 'asset-1', name: 'หุ้น A', type: 'หุ้น', status: 'Active' }],
      transactions: [
        makeTx({
          id: 'card-expense',
          date: '2026-12-02T10:00',
          type: 'expense',
          accountId: card.id,
          amount: 100,
        }),
        makeTx({
          id: 'card-cashback',
          date: '2026-12-03T10:00',
          type: 'income',
          accountId: card.id,
          amount: 10,
        }),
        makeTx({
          id: incomeId,
          date: '2026-12-04T10:00',
          type: 'income',
          accountId: cash.id,
          amount: 50,
          categoryId: dividendCategory.id,
        }),
      ],
      investmentTransactions: [
        {
          id: 'inv-dividend',
          date: '2026-12-04',
          assetId: 'asset-1',
          cashAccountId: cash.id,
          type: 'Dividend',
          units: 0,
          price: 0,
          fees: 0,
          amount: 50,
          linkedTxId: incomeId,
        },
      ],
    })

    const flow = cashFlowStatement(state, december)
    expect(flow.operatingInflows.total).toBe(50)
    expect(flow.operatingOutflows.total).toBe(0)
    expect(flow.investing.total).toBe(0)
    expect(flow.netCashFlow).toBe(50)
    expect(flow.endingBalance).toBe(1050)
    const dividendLine = flow.operatingInflows.details.find(
      (detail) => detail.categoryId === dividendCategory.id
    )
    expect(dividendLine?.amount).toBe(50)
    expect(dividendLine?.transactionIds).toEqual([incomeId])
  })

  it('includes loan proceeds and principal repayments in financing', () => {
    const state = makeState({
      accounts: [cash],
      liabilities: [
        {
          id: 'l1',
          name: 'สินเชื่อทดสอบ',
          type: 'personal',
          status: 'Active',
          principal: 10_000,
          remaining: 8_000,
          rate: 5,
          monthly: 500,
          dueDay: 1,
          payments: [],
        },
      ],
      transactions: [
        makeTx({
          id: 'loan-received',
          date: '2026-12-02T10:00',
          type: 'transfer',
          accountId: 'liability_l1',
          toAccountId: cash.id,
          amount: 2000,
        }),
        makeTx({
          id: 'loan-repayment',
          date: '2026-12-03T10:00',
          type: 'transfer',
          accountId: cash.id,
          toAccountId: 'liability_l1',
          amount: 500,
        }),
        makeTx({
          id: 'loan-interest',
          date: '2026-12-04T10:00',
          type: 'expense',
          accountId: cash.id,
          amount: 50,
        }),
      ],
    })

    const flow = cashFlowStatement(state, december)
    expect(flow.operatingOutflows.total).toBe(50)
    expect(flow.financing.total).toBe(1500)
    expect(flow.netCashFlow).toBe(1450)
    expect(flow.endingBalance).toBe(2450)
    expect(flow.financing.details.find((line) => line.id === 'loan-in-l1')?.transactionIds).toEqual([
      'loan-received',
    ])
    expect(flow.financing.details.find((line) => line.id === 'loan-out-l1')?.transactionIds).toEqual([
      'loan-repayment',
    ])
  })

  it('ignores investment trades settled with a credit card', () => {
    const state = makeState({
      accounts: [cash, card],
      investmentTransactions: [
        {
          id: 'buy-cash',
          date: '2026-12-02',
          assetId: 'asset-1',
          cashAccountId: cash.id,
          type: 'Buy',
          units: 1,
          price: 200,
          fees: 0,
          amount: 200,
        },
        {
          id: 'buy-card',
          date: '2026-12-03',
          assetId: 'asset-1',
          cashAccountId: card.id,
          type: 'Buy',
          units: 1,
          price: 500,
          fees: 0,
          amount: 500,
        },
        {
          id: 'sell-cash',
          date: '2026-12-04',
          assetId: 'asset-1',
          cashAccountId: cash.id,
          type: 'Sell',
          units: 1,
          price: 300,
          fees: 0,
          amount: 300,
        },
      ],
    })

    const flow = cashFlowStatement(state, december)
    expect(flow.investing.total).toBe(100)
    expect(flow.endingBalance).toBe(1100)
    expect(flow.investing.details.find((line) => line.id === 'buy-asset-1')?.transactionIds).toEqual([
      'buy-cash',
    ])
    expect(flow.investing.details.find((line) => line.id === 'sell-asset-1')?.transactionIds).toEqual([
      'sell-cash',
    ])
  })

  it('exposes only the cash transactions behind each operating line for exact drilldown', () => {
    const state = makeState({
      accounts: [cash, card],
      categories: [food, travel],
      transactions: [
        makeTx({
          id: 'cash-food',
          date: '2026-12-02T10:00',
          type: 'expense',
          accountId: cash.id,
          amount: 60,
          categoryId: food.id,
        }),
        makeTx({
          id: 'card-food',
          date: '2026-12-03T10:00',
          type: 'expense',
          accountId: card.id,
          amount: 100,
          categoryId: food.id,
        }),
        makeTx({
          id: 'split-cash',
          date: '2026-12-04T10:00',
          type: 'expense',
          accountId: cash.id,
          amount: 30,
          splits: [
            { categoryId: food.id, amount: 20 },
            { categoryId: travel.id, amount: 10 },
          ],
        }),
      ],
    })

    const flow = cashFlowStatement(state, december)
    const line = flow.operatingOutflows.details.find((detail) => detail.categoryId === food.id)
    expect(line?.amount).toBe(80)
    expect(line?.transactionIds).toEqual(expect.arrayContaining(['cash-food', 'split-cash']))
    expect(line?.transactionIds).not.toContain('card-food')

    const ids = new Set(line?.transactionIds ?? [])
    const drilldownTotal = state.transactions
      .filter((tx) => ids.has(tx.id))
      .reduce((sum, tx) => {
        if (tx.splits?.length) {
          return (
            sum +
            tx.splits
              .filter((split) => split.categoryId === food.id)
              .reduce((splitSum, split) => splitSum + split.amount, 0)
          )
        }
        return sum + (tx.categoryId === food.id ? tx.amount : 0)
      }, 0)

    expect(drilldownTotal).toBe(line?.amount)
  })
})


describe('latestRecordedTransactions', () => {
  const now = new Date('2026-12-16T12:00:00')

  it('orders by the server timestamp instead of the transaction date', () => {
    const rows = [
      makeTx({
        id: 'old-recorded',
        date: '2026-12-15T09:00',
        type: 'expense',
        accountId: 'cash',
        amount: 100,
        recordedAt: '2026-12-10T09:00:00.000Z',
      }),
      makeTx({
        id: 'new-recorded',
        date: '2026-11-01T09:00',
        type: 'expense',
        accountId: 'cash',
        amount: 200,
        recordedAt: '2026-12-16T09:00:00.000Z',
      }),
    ]

    const recent = latestRecordedTransactions(rows, 6, now)
    expect(recent.map((tx) => tx.id)).toEqual(['new-recorded', 'old-recorded'])
  })

  it('falls back to the transaction date when no timestamp exists', () => {
    const rows = [
      makeTx({ id: 'dec-10', date: '2026-12-10T09:00', type: 'expense', accountId: 'cash', amount: 1 }),
      makeTx({
        id: 'dec-12-recorded',
        date: '2026-12-01T09:00',
        type: 'expense',
        accountId: 'cash',
        amount: 2,
        recordedAt: '2026-12-12T09:00:00.000Z',
      }),
      makeTx({ id: 'dec-11', date: '2026-12-11T09:00', type: 'expense', accountId: 'cash', amount: 3 }),
    ]

    const recent = latestRecordedTransactions(rows, 6, now)
    expect(recent.map((tx) => tx.id)).toEqual(['dec-12-recorded', 'dec-11', 'dec-10'])
  })

  it('hides future-dated rows and respects the limit', () => {
    const rows = [
      makeTx({ id: 'past', date: '2026-12-01T09:00', type: 'expense', accountId: 'cash', amount: 1 }),
      makeTx({ id: 'today', date: '2026-12-16T09:00', type: 'expense', accountId: 'cash', amount: 2 }),
      makeTx({
        id: 'future',
        date: '2027-01-01T09:00',
        type: 'expense',
        accountId: 'cash',
        amount: 3,
        recordedAt: '2026-12-16T10:00:00.000Z',
      }),
    ]

    expect(latestRecordedTransactions(rows, 6, now).map((tx) => tx.id)).toEqual(['today', 'past'])
    expect(latestRecordedTransactions(rows, 1, now).map((tx) => tx.id)).toEqual(['today'])
  })
})

describe('netWorthTrend', () => {
  it('matches balanceSheet().equity at the last point and returns the requested day count', () => {
    const state = makeState({
      accounts: [
        {
          id: 'cash',
          name: 'Cash',
          type: 'cash',
          status: 'Active',
          initialBalance: 1000,
        } as Account,
        {
          id: 'card',
          name: 'Card',
          type: 'credit',
          status: 'Active',
          initialBalance: 0,
          creditLimit: 50000,
        } as Account,
      ],
      transactions: [
        makeTx({ id: 't1', date: '2026-12-20T10:00', type: 'expense', accountId: 'cash', amount: 200 }),
        makeTx({ id: 't2', date: '2026-12-21T10:00', type: 'expense', accountId: 'card', amount: 300 }),
        makeTx({ id: 't3', date: '2026-12-22T10:00', type: 'transfer', accountId: 'cash', toAccountId: 'card', amount: 100 }),
      ],
      liabilities: [
        {
          id: 'loan',
          name: 'Loan',
          remaining: 5000,
          startDate: '2026-12-25',
          payments: [{ id: 'p1', date: '2026-12-28T10:00', amount: 500, principal: 500 }],
        } as Liability,
      ],
    })
    const now = new Date(2026, 11, 30, 12)
    const trend = netWorthTrend(state, 30, now)
    expect(trend).toHaveLength(30)
    const endOfDay = new Date(2026, 11, 30, 23, 59, 59, 999)
    expect(trend[trend.length - 1]).toBeCloseTo(balanceSheet(state, endOfDay).equity, 2)
  })
})
