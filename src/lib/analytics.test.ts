import { describe, expect, it } from 'vitest'
import {
  budgetStatuses,
  cashFlowStatement,
  categoryBreakdown,
  creditCardSummary,
  filterTransactions,
} from './analytics'
import type { Account, AppState, Budget, Category, InvestmentTx, Transaction } from './types'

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
  it('classifies operating, investing and financing flows', () => {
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

    const flow = cashFlowStatement(state, {
      start: new Date(2026, 11, 1),
      end: new Date(2026, 11, 31, 23, 59, 59, 999),
    })

    expect(flow.startingBalance).toBe(1000)
    expect(flow.operatingInflows.total).toBe(500)
    expect(flow.operatingOutflows.total).toBe(200)
    expect(flow.investing.total).toBe(-100)
    expect(flow.financing.total).toBe(-300)
    expect(flow.netCashFlow).toBe(-100)
    expect(flow.endingBalance).toBe(900)
  })
})
