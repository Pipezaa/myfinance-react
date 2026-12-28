import type { FavoritePlace, Transaction } from './types'

/** Fallback labels when the user has no history yet (no coordinates → no distance). */
export const DEFAULT_PLACE_LABELS = [
  'บ้าน',
  'ที่ทำงาน',
  'ห้างสรรพสินค้า',
  'โลตัส / Big C',
  'BTS / MRT',
  'โรงพยาบาล',
  'โรงเรียน / มหาวิทยาลัย',
  'ฟิตเนส',
  'คาเฟ่',
  'ร้านอาหาร',
] as const

export type PlaceSource = 'nearby' | 'history' | 'favorite' | 'default' | 'custom'

export interface PlaceSuggestion {
  id: string
  name: string
  latitude?: number
  longitude?: number
  /** Metres from the current point, when both sides have coordinates. */
  distance?: number
  source: PlaceSource
  /** How many transactions used this place (history only). */
  uses?: number
}

const EARTH_RADIUS_M = 6_371_000

/** Great-circle distance in metres. */
export function distanceMeters(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const lat1 = toRad(aLat)
  const lat2 = toRad(bLat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h))))
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return ''
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} ม.`
  return `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} กม.`
}

interface BuildOptions {
  transactions: Transaction[]
  favorites?: FavoritePlace[]
  /** Current point (device GPS or the pin on the map). */
  latitude?: number
  longitude?: number
  limit?: number
}

/**
 * Suggestions ordered by distance from the current point: places the user has
 * already used, then their favourites, then the generic labels.
 */
export function buildPlaceSuggestions({
  transactions,
  favorites = [],
  latitude,
  longitude,
  limit = 10,
}: BuildOptions): PlaceSuggestion[] {
  const seen = new Map<string, PlaceSuggestion>()
  const key = (name: string) => name.trim().toLowerCase()

  const score = (item: PlaceSuggestion) => {
    if (item.distance !== undefined) return item.distance
    if (item.source === 'default') return Number.MAX_SAFE_INTEGER - 1
    return Number.MAX_SAFE_INTEGER
  }

  const push = (item: PlaceSuggestion) => {
    const id = key(item.name)
    if (!id) return
    const existing = seen.get(id)
    if (!existing) {
      seen.set(id, item)
      return
    }
    // Prefer the entry that has coordinates / a distance.
    if (existing.distance === undefined && item.distance !== undefined) {
      seen.set(id, { ...existing, latitude: item.latitude, longitude: item.longitude, distance: item.distance })
    }
    if ((item.uses ?? 0) > (existing.uses ?? 0)) {
      seen.set(id, { ...seen.get(id)!, uses: item.uses })
    }
  }

  transactions.forEach((tx) => {
    if (!tx.placeName) return
    const hasPoint =
      Number.isFinite(tx.latitude) && Number.isFinite(tx.longitude) && tx.latitude !== undefined
    push({
      id: `history-${key(tx.placeName)}`,
      name: tx.placeName,
      latitude: hasPoint ? tx.latitude : undefined,
      longitude: hasPoint ? tx.longitude : undefined,
      distance:
        hasPoint && latitude !== undefined && longitude !== undefined
          ? distanceMeters(latitude, longitude, tx.latitude!, tx.longitude!)
          : undefined,
      source: 'history',
      uses: 1,
    })
  })

  favorites.forEach((place) => {
    const hasPoint = Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
    push({
      id: place.id,
      name: place.name,
      latitude: hasPoint ? place.latitude : undefined,
      longitude: hasPoint ? place.longitude : undefined,
      distance:
        hasPoint && latitude !== undefined && longitude !== undefined
          ? distanceMeters(latitude, longitude, place.latitude!, place.longitude!)
          : undefined,
      source: 'favorite',
    })
  })

  DEFAULT_PLACE_LABELS.forEach((name) => {
    push({ id: `default-${name}`, name, source: 'default' })
  })

  return [...seen.values()].sort((a, b) => score(a) - score(b)).slice(0, limit)
}

/** Closest suggestion that actually has coordinates. */
export function nearestSuggestion(
  suggestions: PlaceSuggestion[]
): PlaceSuggestion | undefined {
  return suggestions
    .filter((item) => item.distance !== undefined)
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))[0]
}

/** Add or update a favourite place, keeping the list short. */
export function rememberFavoritePlace(
  favorites: FavoritePlace[] | undefined,
  place: { name: string; latitude?: number; longitude?: number },
  max = 10
): FavoritePlace[] {
  const name = place.name.trim()
  if (!name) return favorites ?? []
  const rest = (favorites ?? []).filter((item) => item.name.trim().toLowerCase() !== name.toLowerCase())
  return [
    {
      id: `fav-${name.toLowerCase().replace(/\s+/g, '-')}`,
      name,
      latitude: place.latitude,
      longitude: place.longitude,
    },
    ...rest,
  ].slice(0, max)
}
