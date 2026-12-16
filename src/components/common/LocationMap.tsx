import { useEffect, useRef, useState } from 'react'
import { Loader2, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  loadGoogleMapsApi,
  type GoogleMapInstance,
  type GoogleMarkerInstance,
  type GoogleMapsNamespace,
} from '@/lib/googleMaps'

interface LocationMapProps {
  latitude: number
  longitude: number
  height?: number
  className?: string
}

/** Small Google Maps preview with a marker, shared by the transaction form and detail modal. */
export function LocationMap({ latitude, longitude, height = 160, className }: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<GoogleMapInstance | null>(null)
  const markerRef = useRef<GoogleMarkerInstance | null>(null)
  const [mapsNs, setMapsNs] = useState<GoogleMapsNamespace | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setError('')
    loadGoogleMapsApi()
      .then((maps) => {
        if (!cancelled) setMapsNs(maps)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'โหลดแผนที่ไม่สำเร็จ')
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!mapsNs || !containerRef.current) return
    const position = { lat: latitude, lng: longitude }
    if (!mapRef.current) {
      mapRef.current = new mapsNs.Map(containerRef.current, {
        center: position,
        zoom: 16,
        mapTypeId: 'hybrid',
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
      })
    } else {
      mapRef.current.setCenter(position)
      mapRef.current.setZoom(16)
    }

    if (markerRef.current) {
      markerRef.current.setPosition(position)
    } else {
      const markerOptions: Record<string, unknown> = { position, map: mapRef.current }
      if (mapsNs.Animation?.DROP !== undefined) markerOptions.animation = mapsNs.Animation.DROP
      markerRef.current = new mapsNs.Marker(markerOptions)
    }

    const timer = window.setTimeout(() => {
      if (mapRef.current) mapsNs.event.trigger(mapRef.current, 'resize')
    }, 120)
    return () => window.clearTimeout(timer)
  }, [mapsNs, latitude, longitude])

  useEffect(
    () => () => {
      if (markerRef.current) markerRef.current.setMap(null)
      markerRef.current = null
      mapRef.current = null
    },
    []
  )

  if (error) {
    return (
      <div
        className={cn(
          'relative flex w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-ios bg-ios-bg-secondary text-center dark:bg-gray-900',
          className
        )}
        style={{ height }}
      >
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'linear-gradient(var(--color-ios-gray-5) 1px, transparent 1px), linear-gradient(90deg, var(--color-ios-gray-5) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <MapPin className="relative h-6 w-6 text-ios-red" />
        <p className="relative text-[11px] text-ios-label-secondary">แสดงแผนที่ไม่ได้ในขณะนี้</p>
        <p className="relative px-4 text-[10px] text-ios-label-tertiary">{error}</p>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-ios bg-ios-bg-secondary dark:bg-gray-900',
        className
      )}
      style={{ height }}
    >
      {mapsNs ? (
        <div ref={containerRef} className="absolute inset-0 h-full w-full" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-ios-label-tertiary">
          <Loader2 className="h-4 w-4 animate-spin" />
          กำลังโหลดแผนที่…
        </div>
      )}
    </div>
  )
}
