import { callServer } from './api'

export interface GoogleBounds {
  extend(position: { lat: number; lng: number }): void
}

export interface GoogleMapInstance {
  fitBounds(bounds: GoogleBounds): void
  panTo(position: { lat: number; lng: number }): void
  setZoom(zoom: number): void
  setCenter(position: { lat: number; lng: number }): void
}

export interface GoogleMarkerInstance {
  setMap(map: GoogleMapInstance | null): void
  setPosition(position: { lat: number; lng: number }): void
  addListener(event: string, callback: () => void): void
}

export interface GoogleGeocoderResult {
  formatted_address?: string
  types?: string[]
  address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>
}

interface GooglePlaceResult {
  name?: string
  vicinity?: string
  geometry?: { location?: { lat(): number; lng(): number } }
  types?: string[]
}

interface GooglePlacesService {
  nearbySearch(
    request: {
      location: { lat: number; lng: number }
      /** Used when ranking by prominence. */
      radius?: number
      /** 'distance' returns the closest venues first (then `type` is required). */
      rankBy?: string
      type?: string
      keyword?: string
    },
    callback: (results: GooglePlaceResult[] | null, status: string) => void
  ): void
}

export interface NearbyPlace {
  name: string
  latitude: number
  longitude: number
  distance: number
}

interface GoogleGeocoder {
  geocode(
    request: { location: { lat: number; lng: number } },
    callback: (results: GoogleGeocoderResult[] | null, status: string) => void
  ): void
}

export interface GoogleMapsNamespace {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMapInstance
  Marker: new (options: Record<string, unknown>) => GoogleMarkerInstance
  LatLngBounds: new () => GoogleBounds
  Geocoder?: new () => GoogleGeocoder
  places?: {
    PlacesService: new (element: HTMLElement) => GooglePlacesService
    PlacesServiceStatus?: { OK: string }
  }
  Size?: new (width: number, height: number) => unknown
  Point?: new (x: number, y: number) => unknown
  Animation?: { DROP?: number; BOUNCE?: number }
  event: {
    trigger(instance: unknown, event: string): void
    addListener(instance: unknown, event: string, callback: () => void): void
  }
}

export function getGoogleMapsNamespace(): GoogleMapsNamespace | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as { google?: { maps?: GoogleMapsNamespace } }
  return win.google?.maps ?? null
}

/**
 * The key comes from the Apps Script backend (MAPS_API_KEY). Cache it locally so the
 * map can start loading on the next visit without waiting for the server round-trip.
 */
const MAPS_KEY_STORAGE = 'myfin:maps-api-key'
const MAPS_KEY_TTL_MS = 7 * 24 * 60 * 60 * 1000

interface StoredMapsKey {
  key: string
  at: number
}

function readStoredMapsKey(): StoredMapsKey | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(MAPS_KEY_STORAGE)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredMapsKey>
    if (typeof parsed.key !== 'string' || !parsed.key) return null
    return { key: parsed.key, at: Number(parsed.at) || 0 }
  } catch {
    return null
  }
}

let mapsScriptPromise: Promise<GoogleMapsNamespace> | null = null
let mapsScriptKey = ''
let cachedMapsKey = readStoredMapsKey()?.key ?? ''

export function getStoredGoogleMapsKey(): string {
  return cachedMapsKey
}

export function rememberGoogleMapsKey(key: string) {
  if (!key) return
  cachedMapsKey = key
  try {
    localStorage.setItem(MAPS_KEY_STORAGE, JSON.stringify({ key, at: Date.now() }))
  } catch {
    /* ignore storage errors */
  }
}

/** Ask the existing Apps Script backend for its MAPS_API_KEY (no new key needed on the client). */
export async function fetchGoogleMapsKey(): Promise<string> {
  const stored = readStoredMapsKey()
  const isFresh = Boolean(stored && Date.now() - stored.at < MAPS_KEY_TTL_MS)
  if (cachedMapsKey && isFresh) return cachedMapsKey
  try {
    const res = await callServer('getGoogleMapsApiKey', [])
    let key = ''
    if (typeof res === 'string') key = res
    else if (res && typeof res === 'object') {
      if (typeof res.data === 'string') key = res.data
      else if (typeof res.apiKey === 'string') key = res.apiKey
    }
    if (key) {
      rememberGoogleMapsKey(key)
      return key
    }
  } catch {
    /* fall back to the cached key below */
  }
  return cachedMapsKey
}

/** Prefer a real venue name, then a street + area, never a full postal address. */
function readableResultName(result: GoogleGeocoderResult): string {
  const components = result.address_components ?? []
  const component = (...wanted: string[]) =>
    components.find((item) => wanted.every((type) => item.types?.includes(type)))?.long_name

  const venue =
    component('point_of_interest') ||
    component('establishment') ||
    component('premise') ||
    component('subpremise')
  if (venue) return venue

  const street = component('route')
  const area = component('sublocality') || component('locality') || component('administrative_area_level_2')
  const combined = [street, area].filter(Boolean).join(' ')
  if (combined) return combined

  return (result.formatted_address ?? '').split(',')[0] ?? ''
}

/**
 * Reverse-geocode a point into a short name. Geocoding only knows addresses, so
 * this keeps the venue/street part and drops the province/postcode tail.
 */
export async function reverseGeocodePlace(
  latitude: number,
  longitude: number
): Promise<string | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  try {
    const maps = await loadGoogleMapsApi()
    if (!maps.Geocoder) return null
    const geocoder = new maps.Geocoder()
    return await new Promise<string | null>((resolve) => {
      geocoder.geocode({ location: { lat: latitude, lng: longitude } }, (results, status) => {
        if (status !== 'OK' || !results || results.length === 0) {
          resolve(null)
          return
        }
        const ranked = [...results].sort((a, b) => {
          const rank = (item: GoogleGeocoderResult) =>
            item.types?.includes('point_of_interest') || item.types?.includes('establishment')
              ? 0
              : item.types?.includes('premise')
                ? 1
                : 2
          return rank(a) - rank(b)
        })
        const name = readableResultName(ranked[0]).trim().slice(0, 60)
        resolve(name || null)
      })
    })
  } catch {
    return null
  }
}

/**
 * Venues around a point, nearest first (Places API).
 *
 * `rankBy: 'distance'` is the important part: the default ranking is by
 * *prominence*, which is why a popular restaurant 150 m away used to win over the
 * 7-Eleven directly outside. With distance ranking Google returns the closest
 * POIs within roughly a block, capped at 20.
 */
const PLACES_CACHE_PREFIX = 'myfin:places:v1:'
const PLACES_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const PLACES_CACHE_MAX_ENTRIES = 60

/** Places billing is per request, so the same ~100 m cell is only fetched once a day. */
function readCachedPlaces(cell: string): NearbyPlace[] | null {
  try {
    const raw = localStorage.getItem(PLACES_CACHE_PREFIX + cell)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at?: number; places?: NearbyPlace[] }
    if (!Array.isArray(parsed.places)) return null
    if (!parsed.at || Date.now() - parsed.at > PLACES_CACHE_TTL_MS) return null
    return parsed.places
  } catch {
    return null
  }
}

function writeCachedPlaces(cell: string, places: NearbyPlace[]) {
  try {
    localStorage.setItem(PLACES_CACHE_PREFIX + cell, JSON.stringify({ at: Date.now(), places }))
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(PLACES_CACHE_PREFIX))
    if (keys.length > PLACES_CACHE_MAX_ENTRIES) {
      keys
        .map((key) => {
          try {
            const parsed = JSON.parse(localStorage.getItem(key) ?? '{}') as { at?: number }
            return { key, at: parsed.at ?? 0 }
          } catch {
            return { key, at: 0 }
          }
        })
        .sort((a, b) => a.at - b.at)
        .slice(0, keys.length - PLACES_CACHE_MAX_ENTRIES)
        .forEach((entry) => localStorage.removeItem(entry.key))
    }
  } catch {
    /* quota or private mode — caching is optional */
  }
}

export async function loadNearbyPlaces(
  latitude: number,
  longitude: number,
  limit = 20
): Promise<NearbyPlace[]> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return []

  // ~110 m grid: close enough that the same shop list applies.
  const cell = `${latitude.toFixed(3)},${longitude.toFixed(3)}`
  const cached = readCachedPlaces(cell)
  if (cached) return cached.slice(0, limit)

  try {
    const maps = await loadGoogleMapsApi()
    // A cached copy of the Maps script may have been loaded without the places
    // library; the modern loader can pull it in on demand.
    if (!maps.places) {
      const loader = maps as unknown as { importLibrary?: (name: string) => Promise<unknown> }
      if (typeof loader.importLibrary === 'function') {
        await loader.importLibrary('places').catch(() => undefined)
      }
    }
    if (!maps.places?.PlacesService) return []
    const host = document.createElement('div')
    const service = new maps.places.PlacesService(host)
    const location = { lat: latitude, lng: longitude }

    const search = (request: Parameters<GooglePlacesService['nearbySearch']>[0]) =>
      new Promise<GooglePlaceResult[]>((resolve) => {
        try {
          service.nearbySearch(request, (results, status) => {
            resolve(status === 'OK' && results ? results : [])
          })
        } catch {
          resolve([])
        }
      })

    // `rankBy: 'distance'` is unreliable across API versions (it rejects some
    // type/keyword combinations and can throw), so query two tight radii instead
    // and rank by the distance we compute ourselves. The 60 m sweep guarantees
    // the venue you are standing in comes back — prominence ranking alone often
    // pushed it out of the top 20.
    const seen = new Set<string>()
    const results: GooglePlaceResult[] = []
    const collect = (batch: GooglePlaceResult[]) =>
      batch.forEach((item) => {
        const key = (item.name ?? '').trim().toLowerCase()
        if (!key || seen.has(key)) return
        seen.add(key)
        results.push(item)
      })

    // Start with a 60 m sweep — normally that is enough, and it keeps the billed
    // request count at one. Only widen when the immediate block looks empty.
    collect(await search({ location, radius: 60 }))
    if (results.length < 5) collect(await search({ location, radius: 250 }))

    const places = results
      .map((item) => {
        const lat = item.geometry?.location?.lat()
        const lng = item.geometry?.location?.lng()
        if (!item.name || lat === undefined || lng === undefined) return null
        return {
          name: item.name,
          latitude: lat,
          longitude: lng,
          distance: Math.round(distanceBetween(latitude, longitude, lat, lng)),
        }
      })
      .filter((item): item is NearbyPlace => Boolean(item))
      .sort((a, b) => a.distance - b.distance)

    if (places.length > 0) writeCachedPlaces(cell, places)
    return places.slice(0, limit)
  } catch {
    return []
  }
}

function distanceBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Warm the cached key and the Maps JS library once after login so the first map view is instant. */
export function prefetchGoogleMapsKey() {
  void fetchGoogleMapsKey().then((key) => {
    if (!key) return
    const warm = () => {
      void loadGoogleMapsApi(key).catch(() => {
        /* the map page will surface the error if it still fails */
      })
    }
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(warm, { timeout: 5000 })
    } else {
      setTimeout(warm, 1200)
    }
  })
}

export async function loadGoogleMapsApi(providedKey?: string): Promise<GoogleMapsNamespace> {
  const existing = getGoogleMapsNamespace()
  if (existing) return existing

  let key = providedKey || cachedMapsKey
  if (!key) key = await fetchGoogleMapsKey()
  if (!key) throw new Error('ไม่พบ Google Maps API key จากเซิร์ฟเวอร์')
  cachedMapsKey = key

  if (mapsScriptPromise && mapsScriptKey === key) return mapsScriptPromise

  mapsScriptKey = key
  mapsScriptPromise = new Promise<GoogleMapsNamespace>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&language=th&region=TH&libraries=places`
    script.async = true
    script.defer = true
    script.dataset.googleMaps = '1'
    script.onload = () => {
      const maps = getGoogleMapsNamespace()
      if (maps) resolve(maps)
      else reject(new Error('โหลด Google Maps แล้วแต่ไม่สามารถเริ่มต้นได้'))
    }
    script.onerror = () => {
      mapsScriptPromise = null
      reject(new Error('โหลด Google Maps JavaScript API ไม่สำเร็จ'))
    }
    document.head.appendChild(script)
  })
  return mapsScriptPromise
}
