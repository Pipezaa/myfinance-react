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

/**
 * Reverse-geocode a point into something a human can read ("โลตัส รามอินทรา").
 * Returns null when the Geocoding API is not enabled for the key — callers fall
 * back to the nearest known place or let the user type a name.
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
        const best =
          results.find(
            (item) =>
              item.types?.includes('point_of_interest') || item.types?.includes('establishment')
          ) ?? results[0]
        const name = (best.formatted_address ?? '').trim()
        // Keep it short enough for a picker row.
        resolve(name ? name.split(',').slice(0, 2).join(', ').slice(0, 80) : null)
      })
    })
  } catch {
    return null
  }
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
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&language=th&region=TH`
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
