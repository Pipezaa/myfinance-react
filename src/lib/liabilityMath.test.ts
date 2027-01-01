import { describe, expect, it } from 'vitest'
import { calcDailyInterest, simulateDebtStrategy, simulatePayoff, splitLiabilityPayment } from './liabilityMath'
import type { Liability } from './types'

function loan(overrides: Partial<Liability> = {}): Liability {
  return {
    id: 'loan-1',
    name: 'เงินกู้',
    type: 'personal',
    status: 'Active',
    principal: 1_000_000,
    remaining: 1_000_000,
    rate: 6,
    monthly: 20_000,
    dueDay: 1,
    startDate: '2026-01-01',
    payments: [],
    ...overrides,
  }
}

describe('calcDailyInterest', () => {
  it('uses actual/365 daily interest', () => {
    expect(calcDailyInterest(1_000_000, 6, 30)).toBe(4931.51)
  })
})

describe('splitLiabilityPayment', () => {
  it('splits a total payment into interest and principal', () => {
    const split = splitLiabilityPayment(loan(), new Date(2026, 0, 31), 25_000)
    expect(split.principal).toBe(20_068.49)
    expect(split.appliedInterest).toBe(4_931.51)
    expect(split.principal + split.appliedInterest).toBe(25_000)
  })

  it('never applies more interest than the total payment', () => {
    const split = splitLiabilityPayment(loan(), new Date(2026, 0, 31), 1_000)
    expect(split.principal).toBe(0)
    expect(split.appliedInterest).toBe(1_000)
    expect(split.underpaidInterest).toBe(true)
  })

  it('counts from the latest payment date', () => {
    const split = splitLiabilityPayment(
      loan({
        payments: [
          {
            id: 'p1',
            date: '2026-01-31T10:00',
            amount: 10_000,
            principal: 10_000,
            accountId: 'cash',
          },
        ],
      }),
      new Date(2026, 1, 10),
      25_000
    )
    expect(split.days).toBe(10)
  })
})

describe('simulatePayoff', () => {
  it('saves interest and months when paying extra', () => {
    const base = simulatePayoff({
      balance: 2_000_000,
      annualRate: 3.7,
      monthlyPayment: 30_000,
    })
    const extra = simulatePayoff({
      balance: 2_000_000,
      annualRate: 3.7,
      monthlyPayment: 30_000,
      extraMonthly: 5_000,
    })

    expect(base.ok).toBe(true)
    expect(extra.ok).toBe(true)
    expect(extra.months).toBeLessThan(base.months)
    expect(extra.totalInterest).toBeLessThan(base.totalInterest)
  })

  it('reports when the payment cannot cover interest', () => {
    const result = simulatePayoff({
      balance: 1_000_000,
      annualRate: 12,
      monthlyPayment: 5_000,
    })
    expect(result.ok).toBe(false)
  })
})

describe('simulateDebtStrategy', () => {
  it('avalanche clears the high-interest debt first with less interest than snowball', () => {
    const debts = [
      { id: 'a', balance: 100_000, annualRate: 18, minPayment: 2_500 },
      { id: 'b', balance: 20_000, annualRate: 3, minPayment: 1_000 },
    ]
    const avalanche = simulateDebtStrategy(debts, 5_000, 'avalanche')
    const snowball = simulateDebtStrategy(debts, 5_000, 'snowball')
    expect(avalanche.ok).toBe(true)
    expect(snowball.ok).toBe(true)
    expect(avalanche.order[0]).toBe('a')
    expect(snowball.order[0]).toBe('b')
    expect(avalanche.totalInterest).toBeLessThanOrEqual(snowball.totalInterest)
  })
})
