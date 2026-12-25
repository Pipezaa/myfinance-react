import { describe, expect, it } from 'vitest'
import { buildCashFlowForecast } from './forecast'
import type { AppState } from './types'

function state(overrides: Partial<AppState> = {}): AppState {
  return {
    accounts: [
      {
        id: 'cash',
        name: 'Cash',
        type: 'cash',
        status: 'Active',
        initialBalance: 10_000,
      },
    ],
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
      savingsGoal: 0,
      notifications: {},
      widgets: {},
      widgetOrder: [],
    },
    ...overrides,
  }
}

describe('buildCashFlowForecast', () => {
  it('projects starting cash plus monthly assumptions', () => {
    const result = buildCashFlowForecast(state(), 30, {
      monthlyIncome: 3_000,
      monthlyExpense: 1_500,
    })
    expect(result.startingCash).toBe(10_000)
    expect(result.endingBalance).toBe(11_500)
    expect(result.points).toHaveLength(31)
  })

  it('subtracts loan installments on their due date', () => {
    const result = buildCashFlowForecast(
      state({
        liabilities: [
          {
            id: 'loan',
            name: 'Loan',
            type: 'personal',
            status: 'Active',
            principal: 100_000,
            remaining: 100_000,
            rate: 0,
            monthly: 5_000,
            dueDay: 15,
            payments: [],
          },
        ],
      }),
      30,
      { monthlyIncome: 0, monthlyExpense: 0 },
      new Date(2026, 11, 25)
    )
    expect(result.committedTotal).toBe(5_000)
    expect(result.endingBalance).toBe(5_000)
  })
})
