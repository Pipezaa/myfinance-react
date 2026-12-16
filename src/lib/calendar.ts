import type { Account, Liability } from './types'

export type DueKind = 'card' | 'loan'

export interface DueEvent {
  id: string
  kind: DueKind
  name: string
  image?: string
  /** Day of month, already clamped to that month's length. */
  day: number
  /** yyyy-mm-dd */
  dateKey: string
  /** Expected payment for the month, when the record has one. */
  amount?: number
  account?: Account
  liability?: Liability
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Clamp a due day (1-31) to the actual length of the month. */
export function clampDueDay(day: number, year: number, month: number): number {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const safe = Math.min(Math.max(Math.round(day) || 1, 1), 31)
  return Math.min(safe, daysInMonth)
}

/**
 * Payment obligations that fall inside a month:
 * active credit cards (due day) and active liabilities with a remaining balance.
 */
export function monthDueEvents(
  accounts: Account[],
  liabilities: Liability[],
  year: number,
  month: number
): DueEvent[] {
  const monthKey = `${year}-${pad(month + 1)}`
  const events: DueEvent[] = []

  accounts.forEach((account) => {
    if (account.status !== 'Active' || account.type !== 'credit' || !account.dueDay) return
    const day = clampDueDay(account.dueDay, year, month)
    events.push({
      id: `card-${account.id}`,
      kind: 'card',
      name: account.name,
      image: account.image,
      day,
      dateKey: `${monthKey}-${pad(day)}`,
      account,
    })
  })

  liabilities.forEach((liability) => {
    if (liability.status !== 'Active' || !liability.dueDay) return
    if (liability.remaining <= 0.005) return
    const day = clampDueDay(liability.dueDay, year, month)
    events.push({
      id: `loan-${liability.id}`,
      kind: 'loan',
      name: liability.name,
      image: liability.image,
      day,
      dateKey: `${monthKey}-${pad(day)}`,
      amount: liability.monthly > 0 ? liability.monthly : undefined,
      liability,
    })
  })

  return events.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, 'th'))
}
