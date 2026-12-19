import type { Preferences } from './types'

const CURRENCY_SYMBOL: Record<string, string> = {
  THB: '฿',
  USD: '$',
  EUR: '€',
}

export function currencySymbol(currency: string): string {
  return CURRENCY_SYMBOL[currency] ?? '฿'
}

/** Unit prices (stocks/funds/gold/crypto) need more precision than cash amounts. */
export const PRICE_DECIMALS = 5

export function formatMoney(
  value: number,
  prefs?: Pick<Preferences, 'currency'>,
  options: { decimals?: number; sign?: boolean } = {}
): string {
  const { decimals = 2, sign = false } = options
  const symbol = currencySymbol(prefs?.currency ?? 'THB')
  const abs = Math.abs(value)
  const body = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  const prefix = value < 0 ? '-' : sign && value > 0 ? '+' : ''
  return `${prefix}${symbol}${body}`
}

/** Format an asset unit price (5 decimals). */
export function formatPrice(
  value: number,
  prefs?: Pick<Preferences, 'currency'>,
  options: { sign?: boolean } = {}
): string {
  return formatMoney(value, prefs, { decimals: PRICE_DECIMALS, sign: options.sign })
}

export function formatCompact(value: number, prefs?: Pick<Preferences, 'currency'>): string {
  const symbol = currencySymbol(prefs?.currency ?? 'THB')
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${value < 0 ? '-' : ''}${symbol}${(abs / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `${value < 0 ? '-' : ''}${symbol}${(abs / 1_000).toFixed(1)}K`
  return `${value < 0 ? '-' : ''}${symbol}${abs.toFixed(0)}`
}

const THAI_MONTHS = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
]

export function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseISODate(iso: string): Date {
  // Accept both "YYYY-MM-DD" and "YYYY-MM-DDTHH:mm" (datetime-local values)
  const datePart = iso.slice(0, 10)
  const [y, m, d] = datePart.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function formatDate(iso: string, prefs?: Pick<Preferences, 'dateFormat'>): string {
  const datePart = iso.slice(0, 10)
  const date = parseISODate(datePart)
  if (Number.isNaN(date.getTime())) return '-'
  const d = date.getDate()
  const m = date.getMonth() + 1
  const y = date.getFullYear()
  const thai = `${d} ${THAI_MONTHS[date.getMonth()]} ${String(y + 543).slice(-2)}`

  switch (prefs?.dateFormat) {
    case 'MM/DD/YYYY':
      return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`
    case 'YYYY-MM-DD':
      return datePart
    case 'DD/MM/YYYY':
      return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
    default:
      return thai
  }
}

export function formatDateTime(iso: string, prefs?: Pick<Preferences, 'dateFormat'>): string {
  const base = formatDate(iso, prefs)
  if (!iso.includes('T')) return base
  const timePart = iso.slice(11, 16)
  const [rawHour, minute] = timePart.split(':')
  const hour = Number(rawHour)
  if (Number.isNaN(hour)) return base
  return `${base} ${String(hour).padStart(2, '0')}:${minute ?? '00'}`
}

export function formatTime(iso: string): string {
  if (!iso.includes('T')) return ''
  return iso.slice(11, 16)
}

/** Compact date for lists: "16 ธ.ค." and adds the year when it is not the current year. */
export function formatShortDate(iso: string, now = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString('th-TH', {
    day: '2-digit',
    month: 'short',
    ...(sameYear ? {} : { year: '2-digit' }),
  })
}

/** Time the row was actually saved (server `timestamp`), falling back to the transaction date. */
export function recordedTime(tx: { date: string; recordedAt?: string }): number {
  const raw = tx.recordedAt || tx.date
  const time = new Date(raw).getTime()
  return Number.isNaN(time) ? 0 : time
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return `${THAI_MONTHS[(m ?? 1) - 1]} ${String((y ?? 0) + 543).slice(-2)}`
}

export function startOfMonth(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date)
  next.setMonth(next.getMonth() + months)
  return next
}

export function daysUntil(dayOfMonth: number): number {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth(), dayOfMonth)
  if (target < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    target.setMonth(target.getMonth() + 1)
  }
  const diff = Math.ceil((target.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
  return Math.max(diff, 0)
}

/** Calendar-day difference: positive = target is in the future, negative = overdue. */
export function daysUntilDate(target: Date, now = new Date()): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const end = new Date(target.getFullYear(), target.getMonth(), target.getDate())
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** Current month key in YYYY-MM (Bangkok/local wall clock). */
export function currentMonthKey(date = new Date()): string {
  return toISODate(date).slice(0, 7)
}

export function addYears(date: Date, years: number): Date {
  const next = new Date(date)
  next.setFullYear(next.getFullYear() + years)
  return next
}
