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

export interface GoogleMapsNamespace {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMapInstance
  Marker: new (options: Record<string, unknown>) => GoogleMarkerInstance
  LatLngBounds: new () => GoogleBounds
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

let mapsScriptPromise: Promise<GoogleMapsNamespace> | null = null
let mapsScriptKey = ''
let cachedMapsKey = ''

export function rememberGoogleMapsKey(key: string) {
  if (key) cachedMapsKey = key
}

/** Ask the existing Apps Script backend for its MAPS_API_KEY (no new key needed on the client). */
export async function fetchGoogleMapsKey(): Promise<string> {
  if (cachedMapsKey) return cachedMapsKey
  try {
    const res = await callServer('getGoogleMapsApiKey', [])
    let key = ''
    if (typeof res === 'string') key = res
    else if (res && typeof res === 'object') {
      if (typeof res.data === 'string') key = res.data
      else if (typeof res.apiKey === 'string') key = res.apiKey
    }
    if (key) cachedMapsKey = key
    return key
  } catch {
    return ''
  }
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
