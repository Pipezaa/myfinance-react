import { describe, expect, it } from 'vitest'
import { buildDemoState } from './demoData'
import { currentMonthKey } from './format'

const NOW = new Date(2026, 11, 27, 11, 0, 0)

describe('buildDemoState', () => {
  it('is deterministic for a given date', () => {
    expect(JSON.stringify(buildDemoState(NOW))).toBe(JSON.stringify(buildDemoState(NOW)))
  })

  it('references only existing accounts / categories / payees / tags / assets', () => {
    const state = buildDemoState(NOW)
    const ids = (rows: Array<{ id: string }>) => new Set(rows.map((row) => row.id))
    const accountIds = ids(state.accounts)
    const categoryIds = ids(state.categories)
    const payeeIds = ids(state.payees)
    const tagIds = ids(state.tags)
    const assetIds = ids(state.assets)

    state.transactions.forEach((tx) => {
      expect(accountIds.has(tx.accountId)).toBe(true)
      if (tx.toAccountId) expect(accountIds.has(tx.toAccountId)).toBe(true)
      if (tx.categoryId) expect(categoryIds.has(tx.categoryId)).toBe(true)
      if (tx.payeeId) expect(payeeIds.has(tx.payeeId)).toBe(true)
      tx.tagIds?.forEach((id) => expect(tagIds.has(id)).toBe(true))
    })

    state.investmentTransactions.forEach((tx) => {
      expect(assetIds.has(tx.assetId)).toBe(true)
      expect(accountIds.has(tx.cashAccountId)).toBe(true)
    })

    state.budgets.forEach((budget) => {
      expect(categoryIds.has(budget.categoryId)).toBe(true)
    })
  })

  it('covers a year of activity so every chart has data', () => {
    const state = buildDemoState(NOW)
    const months = new Set(state.transactions.map((tx) => tx.date.slice(0, 7)))
    expect(months.size).toBeGreaterThanOrEqual(11)
    expect(state.transactions.filter((tx) => tx.type === 'income').length).toBeGreaterThan(10)
    expect(state.transactions.filter((tx) => tx.type === 'expense').length).toBeGreaterThan(80)
    expect(state.transactions.filter((tx) => tx.installmentParentId)).not.toHaveLength(0)
    expect(state.transactions.filter((tx) => tx.latitude !== undefined).length).toBeGreaterThan(10)
  })

  it('gives each asset a price history and each active liability payments', () => {
    const state = buildDemoState(NOW)
    state.assets.forEach((asset) => {
      const points = state.assetValues.filter((value) => value.assetId === asset.id)
      expect(points.length).toBeGreaterThanOrEqual(12)
    })
    const active = state.liabilities.filter((liability) => liability.status === 'Active')
    expect(active.length).toBeGreaterThanOrEqual(3)
    active.forEach((liability) => {
      expect(liability.payments.length).toBeGreaterThanOrEqual(12)
      expect(liability.remaining).toBeGreaterThan(0)
    })
  })

  it('budgets the current month and never dates rows in the future', () => {
    const state = buildDemoState(NOW)
    const periods = new Set(state.budgets.map((budget) => budget.period))
    expect(periods.has(currentMonthKey(NOW))).toBe(true)

    const today = `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, '0')}-${String(
      NOW.getDate()
    ).padStart(2, '0')}`
    state.transactions.forEach((tx) => {
      expect(tx.date.slice(0, 10) <= today).toBe(true)
    })
  })
})
