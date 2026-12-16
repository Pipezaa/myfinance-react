import { useMemo, useState } from 'react'

export type SortDir = 'asc' | 'desc'
export type SortValue = string | number | boolean | undefined | null

/**
 * Generic client-side table sorting hook.
 * Empty values are always pushed to the end regardless of sort direction.
 */
export function useTableSort<T, K extends string>(
  rows: T[],
  getValue: (row: T, key: K) => SortValue,
  initialKey?: K,
  initialDir: SortDir = 'asc'
) {
  const [sortKey, setSortKey] = useState<K | undefined>(initialKey)
  const [sortDir, setSortDir] = useState<SortDir>(initialDir)

  const sorted = useMemo(() => {
    if (!sortKey) return rows
    return [...rows].sort((a, b) => {
      const av = getValue(a, sortKey)
      const bv = getValue(b, sortKey)
      const aEmpty = av === null || av === undefined || av === ''
      const bEmpty = bv === null || bv === undefined || bv === ''
      if (aEmpty && bEmpty) return 0
      if (aEmpty) return 1
      if (bEmpty) return -1
      if (av === bv) return 0
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av
      }
      if (typeof av === 'boolean' && typeof bv === 'boolean') {
        const diff = Number(av) - Number(bv)
        return sortDir === 'asc' ? diff : -diff
      }
      const textA = String(av)
      const textB = String(bv)
      const comparison = textA.localeCompare(textB, 'th', { numeric: true, sensitivity: 'base' })
      return sortDir === 'asc' ? comparison : -comparison
    })
  }, [rows, getValue, sortKey, sortDir])

  const toggleSort = (key: K) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  return { sorted, sortKey, sortDir, toggleSort }
}
