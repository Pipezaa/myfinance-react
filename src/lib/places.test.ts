import { describe, expect, it } from 'vitest'
import { buildPlaceSuggestions, distanceMeters, formatDistance, rememberFavoritePlace } from './places'
import type { Transaction } from './types'

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: overrides.id ?? 'tx',
  date: '2026-12-20T10:00',
  type: 'expense',
  accountId: 'acc',
  amount: 100,
  note: '',
  isPaid: true,
  ...overrides,
})

describe('distanceMeters', () => {
  it('is ~0 for the same point and grows with latitude', () => {
    expect(distanceMeters(13.7563, 100.5018, 13.7563, 100.5018)).toBe(0)
    const far = distanceMeters(13.7563, 100.5018, 13.7663, 100.5018)
    expect(far).toBeGreaterThan(1000)
    expect(far).toBeLessThan(1200)
  })
})

describe('formatDistance', () => {
  it('switches to kilometres past 1 km', () => {
    expect(formatDistance(120)).toBe('120 ม.')
    expect(formatDistance(1500)).toBe('1.5 กม.')
  })
})

describe('buildPlaceSuggestions', () => {
  const base = {
    latitude: 13.7563,
    longitude: 100.5018,
    favorites: [{ id: 'fav-1', name: 'ที่ทำงาน', latitude: 13.76, longitude: 100.5 }],
  }

  it('puts the nearest used place first and falls back to defaults', () => {
    const suggestions = buildPlaceSuggestions({
      ...base,
      transactions: [
        tx({ id: 'a', placeName: 'โลตัส รามอินทรา', latitude: 13.79, longitude: 100.6 }),
        tx({ id: 'b', placeName: 'บ้าน', latitude: 13.7565, longitude: 100.5019 }),
      ],
    })
    expect(suggestions[0].name).toBe('บ้าน')
    expect(suggestions[0].distance).toBeLessThan(50)
    expect(suggestions.some((item) => item.source === 'favorite')).toBe(true)
    expect(suggestions.some((item) => item.source === 'default')).toBe(true)
    expect(suggestions.length).toBeLessThanOrEqual(10)
  })

  it('dedupes the same place used many times', () => {
    const suggestions = buildPlaceSuggestions({
      ...base,
      transactions: [
        tx({ id: 'a', placeName: 'บ้าน' }),
        tx({ id: 'b', placeName: 'บ้าน' }),
        tx({ id: 'c', placeName: 'บ้าน ' }),
      ],
    })
    expect(suggestions.filter((item) => item.name.trim() === 'บ้าน')).toHaveLength(1)
  })
})

describe('rememberFavoritePlace', () => {
  it('adds, replaces by name and caps the list', () => {
    let list: Array<{ id: string; name: string }> = []
    for (let index = 0; index < 12; index += 1) {
      list = rememberFavoritePlace(list as never, { name: `ที่ ${index}` })
    }
    expect(list).toHaveLength(10)
    expect(list[0].name).toBe('ที่ 11')

    const replaced = rememberFavoritePlace(list as never, { name: 'ที่ 5' })
    expect(replaced.filter((item) => item.name === 'ที่ 5')).toHaveLength(1)
    expect(replaced[0].name).toBe('ที่ 5')
  })
})
