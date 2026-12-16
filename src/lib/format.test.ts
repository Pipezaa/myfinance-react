import { describe, expect, it } from 'vitest'
import { formatDate, formatMoney, formatPrice, monthKey, parseISODate } from './format'

describe('formatMoney', () => {
  it('shows two decimals by default', () => {
    expect(formatMoney(1234.5)).toBe('฿1,234.50')
    expect(formatMoney(0)).toBe('฿0.00')
  })

  it('handles negatives and explicit signs', () => {
    expect(formatMoney(-1234.5)).toBe('-฿1,234.50')
    expect(formatMoney(1234.5, undefined, { sign: true })).toBe('+฿1,234.50')
  })

  it('supports other currencies', () => {
    expect(formatMoney(10, { currency: 'USD' })).toBe('$10.00')
  })
})

describe('formatPrice', () => {
  it('shows five decimals for asset unit prices', () => {
    expect(formatPrice(1.234567)).toBe('฿1.23457')
    expect(formatPrice(10)).toBe('฿10.00000')
  })
})

describe('date helpers', () => {
  it('formats Thai dates by default', () => {
    expect(formatDate('2026-12-16')).toBe('16 ธ.ค. 69')
  })

  it('respects the date format preference', () => {
    expect(formatDate('2026-12-16', { dateFormat: 'DD/MM/YYYY' })).toBe('16/12/2026')
    expect(formatDate('2026-12-16', { dateFormat: 'YYYY-MM-DD' })).toBe('2026-12-16')
    expect(formatDate('2026-12-16', { dateFormat: 'MM/DD/YYYY' })).toBe('12/16/2026')
  })

  it('parses datetime-local values as local wall-clock dates', () => {
    const date = parseISODate('2026-12-16T23:45')
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(11)
    expect(date.getDate()).toBe(16)
  })

  it('extracts month keys', () => {
    expect(monthKey('2026-12-16T10:00')).toBe('2026-12')
  })
})
