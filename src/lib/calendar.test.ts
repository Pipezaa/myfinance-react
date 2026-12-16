import { describe, expect, it } from 'vitest'
import { clampDueDay, monthDueEvents } from './calendar'
import type { Account, Liability } from './types'

function card(overrides: Partial<Account> = {}): Account {
  return {
    id: 'card-1',
    name: 'บัตรทดสอบ',
    type: 'credit',
    status: 'Active',
    initialBalance: 0,
    dueDay: 25,
    cutoffDay: 20,
    ...overrides,
  }
}

function liability(overrides: Partial<Liability> = {}): Liability {
  return {
    id: 'loan-1',
    name: 'บ้าน',
    type: 'mortgage',
    status: 'Active',
    principal: 1_000_000,
    remaining: 500_000,
    rate: 3,
    monthly: 15_500,
    dueDay: 1,
    payments: [],
    ...overrides,
  }
}

describe('clampDueDay', () => {
  it('clamps a day to the month length', () => {
    expect(clampDueDay(31, 2026, 1)).toBe(28)
    expect(clampDueDay(31, 2026, 3)).toBe(30)
    expect(clampDueDay(31, 2026, 0)).toBe(31)
  })

  it('handles leap years', () => {
    expect(clampDueDay(31, 2024, 1)).toBe(29)
  })

  it('never returns a day below 1', () => {
    expect(clampDueDay(0, 2026, 11)).toBe(1)
    expect(clampDueDay(-5, 2026, 11)).toBe(1)
  })
})

describe('monthDueEvents', () => {
  it('creates card and loan events with the right dates', () => {
    const events = monthDueEvents([card()], [liability()], 2026, 11)

    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({
      id: 'loan-loan-1',
      kind: 'loan',
      day: 1,
      dateKey: '2026-12-01',
      amount: 15_500,
    })
    expect(events[1]).toMatchObject({
      id: 'card-card-1',
      kind: 'card',
      day: 25,
      dateKey: '2026-12-25',
    })
  })

  it('clamps due days at the end of short months', () => {
    const events = monthDueEvents([card({ dueDay: 31 })], [liability({ dueDay: 30 })], 2026, 1)
    expect(events.map((event) => event.day)).toEqual([28, 28])
    expect(events.map((event) => event.dateKey)).toEqual(['2026-02-28', '2026-02-28'])
  })

  it('skips inactive records, non-credit accounts and settled loans', () => {
    const accounts = [
      card({ id: 'inactive', status: 'Inactive' }),
      card({ id: 'bank', type: 'bank' }),
      card({ id: 'no-due', dueDay: undefined }),
    ]
    const liabilities = [
      liability({ id: 'settled', remaining: 0 }),
      liability({ id: 'inactive-loan', status: 'Inactive' }),
      liability({ id: 'no-monthly', monthly: 0 }),
    ]

    const events = monthDueEvents(accounts, liabilities, 2026, 11)
    expect(events).toHaveLength(1)
    expect(events[0].id).toBe('loan-no-monthly')
    expect(events[0].amount).toBeUndefined()
  })

  it('does not report a loan amount when there is no monthly payment', () => {
    const events = monthDueEvents([], [liability({ monthly: 0 })], 2026, 11)
    expect(events[0].amount).toBeUndefined()
  })
})
