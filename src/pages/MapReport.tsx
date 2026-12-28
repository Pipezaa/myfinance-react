import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { callServer } from '@/lib/api'
import {
  getGoogleMapsNamespace,
  getStoredGoogleMapsKey,
  loadGoogleMapsApi,
  rememberGoogleMapsKey,
  type GoogleMapInstance,
  type GoogleMarkerInstance,
  type GoogleMapsNamespace,
} from '@/lib/googleMaps'
import { useDrilldown } from '@/components/reports/DrilldownProvider'
import { addDays, formatDate, formatMoney, toISODate, todayISO } from '@/lib/format'
import type { Account, Category, Payee, Transaction } from '@/lib/types'
import { primaryCategoryForTx } from '@/lib/types'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { CustomDateRangeFields } from '@/components/common/CustomDateRangeFields'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Download,
  Eye,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  TrendingUp,
  X,
} from 'lucide-react'

type MapTypeFilter = '' | 'Income' | 'Expense' | 'Transfer'

interface MapLocation {
  id: string
  latitude: number
  longitude: number
  date: string
  type: string
  amount: number
  description?: string
  /** Human-readable place for these coordinates. */
  placeName?: string
  payeeName?: string
  categoryName?: string
  payeeImage?: string
  categoryImage?: string
  accountFromName?: string
  accountFromImage?: string
  accountToName?: string
  accountToImage?: string
  tags?: Array<{ name: string; image?: string }>
}

interface MapGroup {
  key: string
  latitude: number
  longitude: number
  items: MapLocation[]
}

/* -------------------------------------------------------------------------- */
/* helpers                                                                    */
/* -------------------------------------------------------------------------- */

function hashString(value: string): number {
  let result = 0
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) % 100_003
  }
  return result
}

function coordinateKey(latitude: number, longitude: number): string {
  return `${Number(latitude).toFixed(3)},${Number(longitude).toFixed(3)}`
}

function groupLocations(locations: MapLocation[]): MapGroup[] {
  const map = new Map<string, MapGroup>()
  locations.forEach((item) => {
    const key = coordinateKey(item.latitude, item.longitude)
    const group = map.get(key)
    if (group) group.items.push(item)
    else map.set(key, { key, latitude: item.latitude, longitude: item.longitude, items: [item] })
  })
  return [...map.values()]
}

function typeColor(type: string): string {
  if (type === 'Income') return '#34c759'
  if (type === 'Expense') return '#ff3b30'
  if (type === 'Transfer') return '#007aff'
  return '#8e8e93'
}

function typeLabel(type: string): string {
  if (type === 'Income') return 'รายรับ'
  if (type === 'Expense') return 'รายจ่าย'
  if (type === 'Transfer') return 'โอน'
  return type || '-'
}

function groupColor(group: MapGroup): string {
  const first = group.items[0]?.type
  const same = group.items.every((item) => item.type === first)
  return same ? typeColor(first) : '#8e8e93'
}

function makePinIcon(color: string, count: number): string {
  let inner = '<circle cx="17" cy="15" r="6.5" fill="#ffffff" opacity="0.92"/>'
  if (count > 1) {
    const text = count > 99 ? '99+' : String(count)
    const fontSize = text.length > 2 ? 9 : 12
    inner += `<text x="17" y="${(15 + fontSize * 0.35).toFixed(1)}" font-family="Arial" font-size="${fontSize}" font-weight="bold" fill="${color}" text-anchor="middle">${text}</text>`
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44">' +
    `<path d="M17 1C9.3 1 3 7.3 3 15c0 10.5 14 28 14 28s14-17.5 14-28C31 7.3 24.7 1 17 1z" fill="${color}" stroke="#ffffff" stroke-width="2"/>` +
    inner +
    '</svg>'
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

function locationImage(item: MapLocation): string | undefined {
  return (
    item.payeeImage ||
    item.categoryImage ||
    item.accountFromImage ||
    item.accountToImage ||
    undefined
  )
}

function locationTitle(item: MapLocation): string {
  return item.placeName || item.description || item.payeeName || item.categoryName || 'รายการไม่มีชื่อ'
}

function locationMeta(item: MapLocation): string {
  if (item.placeName) return item.payeeName || item.categoryName || item.accountFromName || '-'
  if (item.description) return item.payeeName || item.categoryName || '-'
  return item.accountFromName || item.accountToName || '-'
}

function buildDemoLocations(
  transactions: Transaction[],
  categories: Category[],
  payees: Payee[],
  accounts: Account[],
  startDate: string,
  endDate: string
): MapLocation[] {
  return transactions
    .filter((tx) => tx.type === 'expense')
    .filter((tx) => {
      const date = tx.date.slice(0, 10)
      return date >= startDate && date <= endDate
    })
    .map((tx) => {
      // Real coordinates when the demo rows carry them, otherwise a deterministic
      // spread around Bangkok so the pins still look plausible.
      const seed = hashString(plainNote(tx.note) || 'place')
      const hasPoint =
        Number.isFinite(tx.latitude) && Number.isFinite(tx.longitude) && tx.latitude !== undefined
      const category = primaryCategoryForTx(tx, categories)
      const payee = payees.find((item) => item.id === tx.payeeId)
      const from = accounts.find((item) => item.id === tx.accountId)
      const to = accounts.find((item) => item.id === tx.toAccountId)
      return {
        id: tx.id,
        latitude: hasPoint ? tx.latitude! : 13.7 + ((seed % 80) - 40) / 1000,
        longitude: hasPoint ? tx.longitude! : 100.5 + ((Math.floor(seed / 80) % 80) - 40) / 1000,
        date: tx.date.slice(0, 10),
        type: 'Expense',
        amount: tx.amount,
        description: plainNote(tx.note),
        placeName: tx.placeName,
        payeeName: payee?.name,
        categoryName: category?.name,
        payeeImage: payee?.image,
        categoryImage: category?.image,
        accountFromName: from?.name,
        accountFromImage: from?.image,
        accountToName: to?.name,
        accountToImage: to?.image,
        tags: [],
      } satisfies MapLocation
    })
}

export function MapReport() {
  const data = useData()
  const { isLive, transactions, categories, payees, accounts, preferences } = data
  const { openDrilldown } = useDrilldown()

  const [params, setParams] = useSearchParams()
  const [startDate, setStartDate] = useState(() => params.get('from') || toISODate(addDays(new Date(), -89)))
  const [endDate, setEndDate] = useState(() => params.get('to') || todayISO())
  const [search, setSearch] = useState(() => params.get('q') ?? '')
  const [typeFilter, setTypeFilter] = useState<MapTypeFilter>(() => {
    const value = params.get('type')
    return value === 'Income' || value === 'Expense' || value === 'Transfer' ? value : ''
  })
  const [tab, setTab] = useState('map')

  /** Filters live in the URL so a map view can be refreshed or shared. */
  useEffect(() => {
    const next = new URLSearchParams()
    if (search.trim()) next.set('q', search.trim())
    if (typeFilter) next.set('type', typeFilter)
    next.set('from', startDate)
    next.set('to', endDate)
    const txId = params.get('tx')
    if (txId) next.set('tx', txId)
    setParams(next, { replace: true })
    // `params` is intentionally excluded: it changes on every write above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, typeFilter, startDate, endDate])

  /** Deep link from elsewhere: /map-report?tx=<id> opens that transaction. */
  const openedFromLink = useRef(false)
  useEffect(() => {
    const txId = params.get('tx')
    if (!txId || openedFromLink.current) return
    const match = transactions.find((tx) => tx.id === txId)
    if (match) {
      openedFromLink.current = true
      setDetailTx(match)
    }
  }, [params, transactions])

  const [liveLocations, setLiveLocations] = useState<MapLocation[]>([])
  // Start from the key cached at login so the map can load before the server replies.
  const [apiKey, setApiKey] = useState(() => getStoredGoogleMapsKey())
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [mapsNs, setMapsNs] = useState<GoogleMapsNamespace | null>(null)
  const [mapError, setMapError] = useState('')
  const [retryTick, setRetryTick] = useState(0)

  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null)
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)

  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<GoogleMapInstance | null>(null)
  const markersRef = useRef<GoogleMarkerInstance[]>([])

  /* ------------------------------ load data ------------------------------ */

  useEffect(() => {
    if (!isLive) return
    let cancelled = false
    setLoading(true)
    setLoadError('')

    const load = async () => {
      try {
        const res = await callServer('getMapReportData', [startDate, endDate])
        if (cancelled) return
        if (!res || res.success === false) {
          setLoadError(res?.message || 'โหลดข้อมูลแผนที่ไม่สำเร็จ')
          setLiveLocations([])
          return
        }
        setLiveLocations(Array.isArray(res.data) ? (res.data as MapLocation[]) : [])
        let key = typeof res.apiKey === 'string' ? res.apiKey : ''
        if (!key) {
          try {
            const keyRes = await callServer('getGoogleMapsApiKey', [])
            if (typeof keyRes === 'string') key = keyRes
            else if (typeof keyRes?.data === 'string') key = keyRes.data
          } catch {
            /* ignore key fallback error */
          }
        }
        if (key) rememberGoogleMapsKey(key)
        if (!cancelled) setApiKey(key)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'โหลดข้อมูลแผนที่ไม่สำเร็จ')
          setLiveLocations([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [isLive, startDate, endDate, retryTick])

  const demoLocations = useMemo(
    () =>
      isLive
        ? []
        : buildDemoLocations(transactions, categories, payees, accounts, startDate, endDate),
    [isLive, transactions, categories, payees, accounts, startDate, endDate]
  )

  const activeLocations = isLive ? liveLocations : demoLocations

  /* ---------------------------- load Google Maps -------------------------- */

  useEffect(() => {
    if (!isLive) {
      setMapsNs(null)
      setMapError('')
      return
    }
    if (loadError) return
    if (!apiKey) {
      // Keep quiet while the first load is still running: a cached key may still arrive.
      if (!loading) {
        setMapError('ไม่พบ Google Maps API key จากเซิร์ฟเวอร์ (ตรวจสอบค่า MAPS_API_KEY ใน Code.gs)')
      }
      return
    }
    let cancelled = false
    setMapError('')
    loadGoogleMapsApi(apiKey)
      .then((maps) => {
        if (!cancelled) setMapsNs(maps)
      })
      .catch((err) => {
        if (!cancelled) {
          setMapsNs(null)
          setMapError(err instanceof Error ? err.message : 'โหลด Google Maps ไม่สำเร็จ')
        }
      })
    return () => {
      cancelled = true
    }
  }, [isLive, apiKey, loading, loadError, retryTick])

  /* ------------------------------- filtering ------------------------------ */

  const filtered = useMemo(() => {
    // Every word must match somewhere (so "โลตัส มกราคม" narrows instead of missing).
    const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return activeLocations.filter((item) => {
      if (typeFilter && item.type !== typeFilter) return false
      if (tokens.length === 0) return true
      const haystack = [
        item.placeName,
        item.description,
        item.payeeName,
        item.categoryName,
        item.accountFromName,
        item.accountToName,
        item.date,
        String(item.amount),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return tokens.every((token) => haystack.includes(token))
    })
  }, [activeLocations, search, typeFilter])

  const groups = useMemo(() => groupLocations(filtered), [filtered])
  const selectedGroup = useMemo(
    () => groups.find((group) => group.key === selectedGroupKey) ?? null,
    [groups, selectedGroupKey]
  )

  type LocationSortKey = 'date' | 'title' | 'category' | 'amount' | 'latitude' | 'longitude'
  const {
    sorted: sortedLocations,
    sortKey: locationSortKey,
    sortDir: locationSortDir,
    toggleSort: toggleLocationSort,
  } = useTableSort(
    filtered,
    (item, key: LocationSortKey) => {
      switch (key) {
        case 'date':
          return item.date
        case 'title':
          return locationTitle(item)
        case 'category':
          return item.categoryName || item.payeeName || ''
        case 'amount':
          return item.amount
        case 'latitude':
          return item.latitude
        case 'longitude':
          return item.longitude
      }
    },
    'date',
    'desc'
  )

  const showGoogleMap = isLive && Boolean(mapsNs) && !mapError
  const canUseGoogleMap = showGoogleMap && typeof window !== 'undefined' && Boolean(getGoogleMapsNamespace())

  /* ------------------------------ map lifecycle --------------------------- */

  useEffect(() => {
    if (!showGoogleMap || !mapsNs || !mapContainerRef.current) return
    if (!mapRef.current) {
      mapRef.current = new mapsNs.Map(mapContainerRef.current, {
        center: { lat: 13.7563, lng: 100.5018 },
        zoom: 11,
        mapTypeId: 'hybrid',
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
      })
      mapsNs.event.addListener(mapRef.current, 'click', () => setSelectedGroupKey(null))
    }
    return () => {
      markersRef.current.forEach((marker) => marker.setMap(null))
      markersRef.current = []
      mapRef.current = null
    }
  }, [showGoogleMap, mapsNs])

  useEffect(() => {
    if (!showGoogleMap || !mapsNs) return
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((marker) => marker.setMap(null))
    markersRef.current = []

    if (groups.length === 0) {
      map.setCenter({ lat: 13.7563, lng: 100.5018 })
      map.setZoom(11)
      return
    }

    const bounds = new mapsNs.LatLngBounds()
    groups.forEach((group) => {
      const color = groupColor(group)
      const iconUrl = makePinIcon(color, group.items.length)
      let icon: unknown = iconUrl
      if (mapsNs.Size && mapsNs.Point) {
        icon = {
          url: iconUrl,
          scaledSize: new mapsNs.Size(34, 44),
          anchor: new mapsNs.Point(17, 44),
        }
      }
      const marker = new mapsNs.Marker({
        position: { lat: group.latitude, lng: group.longitude },
        map,
        title: `${locationTitle(group.items[0])}${group.items.length > 1 ? ` (${group.items.length} รายการ)` : ''}`,
        icon,
      })
      marker.addListener('click', () => setSelectedGroupKey(group.key))
      markersRef.current.push(marker)
      bounds.extend({ lat: group.latitude, lng: group.longitude })
    })
    map.fitBounds(bounds)
  }, [showGoogleMap, mapsNs, groups])

  useEffect(() => {
    if (tab !== 'map' || !showGoogleMap || !mapsNs) return
    const timer = window.setTimeout(() => {
      if (mapRef.current) mapsNs.event.trigger(mapRef.current, 'resize')
    }, 120)
    return () => window.clearTimeout(timer)
  }, [tab, showGoogleMap, mapsNs])

  /* ------------------------------- fallback ------------------------------- */

  const fallbackBounds = useMemo(() => {
    if (filtered.length === 0) {
      return { minLat: 13.66, maxLat: 13.74, minLng: 100.46, maxLng: 100.54 }
    }
    const lats = filtered.map((item) => item.latitude)
    const lngs = filtered.map((item) => item.longitude)
    return {
      minLat: Math.min(...lats) - 0.01,
      maxLat: Math.max(...lats) + 0.01,
      minLng: Math.min(...lngs) - 0.01,
      maxLng: Math.max(...lngs) + 0.01,
    }
  }, [filtered])

  /* ------------------------------ derived data ---------------------------- */

  const totalAmount = filtered.reduce((sum, item) => sum + item.amount, 0)

  const categoryTotals = useMemo(() => {
    const totals = new Map<string, { name: string; amount: number; count: number; image?: string }>()
    filtered.forEach((item) => {
      const name = item.categoryName || 'ไม่ระบุหมวด'
      const current = totals.get(name) ?? { name, amount: 0, count: 0, image: item.categoryImage }
      totals.set(name, {
        name,
        amount: current.amount + item.amount,
        count: current.count + 1,
        image: current.image || item.categoryImage,
      })
    })
    return [...totals.values()].sort((a, b) => b.amount - a.amount)
  }, [filtered])

  const topPlaces = useMemo(() => {
    const totals = new Map<string, { name: string; amount: number; count: number; image?: string }>()
    filtered.forEach((item) => {
      const name = item.description || item.payeeName || item.categoryName || 'ไม่ระบุสถานที่'
      const current = totals.get(name) ?? { name, amount: 0, count: 0, image: locationImage(item) }
      totals.set(name, {
        name,
        amount: current.amount + item.amount,
        count: current.count + 1,
        image: current.image || locationImage(item),
      })
    })
    return [...totals.values()].sort((a, b) => b.amount - a.amount).slice(0, 5)
  }, [filtered])

  /* -------------------------------- actions ------------------------------- */

  const applyPreset = (preset: '90d' | 'month' | 'year' | 'all') => {
    const now = new Date()
    setEndDate(todayISO())
    if (preset === '90d') setStartDate(toISODate(addDays(now, -89)))
    else if (preset === 'month') setStartDate(toISODate(new Date(now.getFullYear(), now.getMonth(), 1)))
    else if (preset === 'year') setStartDate(`${now.getFullYear()}-01-01`)
    else setStartDate('2000-01-01')
  }

  const openDetail = (id: string) => {
    const tx = transactions.find((item) => item.id === id)
    if (!tx) {
      toast.error('ไม่พบรายการนี้ในข้อมูลที่โหลด')
      return
    }
    setDetailTx(tx)
  }

  const focusGroup = (group: MapGroup) => {
    setSelectedGroupKey(group.key)
    setTab('map')
    if (showGoogleMap) {
      window.setTimeout(() => {
        const map = mapRef.current
        if (!map) return
        map.panTo({ lat: group.latitude, lng: group.longitude })
        map.setZoom(16)
      }, 120)
    }
  }

  const focusLocation = (item: MapLocation) => {
    const key = coordinateKey(item.latitude, item.longitude)
    const group = groups.find((entry) => entry.key === key)
    if (group) focusGroup(group)
  }

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast.error('ไม่มีข้อมูลให้ส่งออก')
      return
    }
    const rows = [
      ['date', 'type', 'description', 'payee', 'category', 'account', 'amount', 'latitude', 'longitude'],
      ...filtered.map((item) => [
        item.date,
        item.type,
        item.description ?? '',
        item.payeeName ?? '',
        item.categoryName ?? '',
        item.accountFromName ?? item.accountToName ?? '',
        String(item.amount),
        item.latitude.toFixed(6),
        item.longitude.toFixed(6),
      ]),
    ]
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `mywealth-map-report-${todayISO()}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('ส่งออกสถานที่แล้ว')
  }

  const mapErrorBanner = mapError ? (
    <div className="flex items-start gap-2 rounded-ios border border-ios-orange/30 bg-ios-orange/10 p-3 text-xs text-ios-label-primary">
      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ios-orange" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">ยังแสดงแผนที่ Google Maps ไม่ได้</p>
        <p className="mt-0.5 text-ios-label-secondary">{mapError}</p>
        <p className="mt-1 text-[11px] text-ios-label-tertiary">
          ตรวจสอบว่าได้เปิด Google Maps JavaScript API และอนุญาต HTTP referrer ของโดเมนนี้ใน Google Cloud
          Console (ค่า key ใช้จาก MAPS_API_KEY ใน Code.gs อัตโนมัติ)
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0 gap-1"
        onClick={() => {
          setMapsNs(null)
          setMapError('')
          setRetryTick((tick) => tick + 1)
        }}
      >
        <RefreshCw className="h-3.5 w-3.5" />
        ลองใหม่
      </Button>
    </div>
  ) : null

  const selectedPlace =
    selectedGroup && selectedGroup.items.every((item) => item.placeName === selectedGroup.items[0].placeName)
      ? selectedGroup.items[0].placeName
      : ''

  const selectedCard = selectedGroup ? (
    <div className="absolute bottom-3 left-3 right-3 z-20 max-h-72 overflow-y-auto rounded-ios border border-ios-gray-5 bg-ios-bg-primary/95 p-3 shadow-ios-lg backdrop-blur dark:border-gray-800 dark:bg-gray-950/95">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1 truncate text-xs font-semibold text-ios-label-primary">
            {selectedPlace ? (
              <>
                <MapPin className="h-3.5 w-3.5 shrink-0 text-ios-red" />
                {selectedPlace}
              </>
            ) : selectedGroup.items.length > 1 ? (
              `${selectedGroup.items.length} รายการที่พิกัดเดียวกัน`
            ) : (
              'รายละเอียดสถานที่'
            )}
          </p>
          <p className="text-[10px] text-ios-label-tertiary">
            {selectedGroup.items.length} รายการ • รวม{' '}
            {formatMoney(
              selectedGroup.items.reduce((sum, item) => sum + item.amount, 0),
              preferences
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedGroupKey(null)}
          className="rounded-full p-1 text-ios-label-tertiary transition-colors hover:bg-ios-bg-secondary hover:text-ios-label-primary dark:hover:bg-gray-800"
          aria-label="ปิด"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-2">
        {selectedGroup.items.map((item) => {
          const img = locationImage(item)
          return (
            <div key={item.id} className="flex items-center gap-2.5 rounded-lg bg-ios-bg-secondary/70 p-2 dark:bg-gray-900/70">
              {img ? (
                <img src={img} alt="" className="h-9 w-9 shrink-0 rounded-lg object-contain" />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ios-blue/10 text-ios-blue">
                  <MapPin className="h-4 w-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ios-label-primary">{locationTitle(item)}</p>
                <p className="truncate text-[11px] text-ios-label-tertiary">
                  {formatDate(item.date, preferences)} •{' '}
                  <span style={{ color: typeColor(item.type) }}>{typeLabel(item.type)}</span> •{' '}
                  {locationMeta(item)}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs font-bold text-ios-label-primary">{formatMoney(item.amount, preferences)}</p>
                <button
                  type="button"
                  onClick={() => openDetail(item.id)}
                  className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-ios-blue hover:underline"
                >
                  <Eye className="h-3 w-3" />
                  ดูรายละเอียด
                </button>
              </div>
            </div>
          )
        })}
      </div>
      {selectedPlace && (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full gap-1.5"
          onClick={() => {
            setSearch(selectedPlace)
            setSelectedGroupKey(null)
            setTab('list')
          }}
        >
          <Search className="h-3.5 w-3.5" />
          ดูเฉพาะสถานที่นี้
        </Button>
      )}
    </div>
  ) : null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-ios-blue/10 px-3 py-1 font-medium text-ios-blue">
            {filtered.length} รายการที่มีพิกัด
          </span>
          <span className="rounded-full bg-ios-green/10 px-3 py-1 font-medium text-ios-green">
            รวม {formatMoney(totalAmount, preferences)}
          </span>
          <span className="rounded-full bg-ios-purple/10 px-3 py-1 font-medium text-ios-purple">
            {groups.length} พิกัด
          </span>
          {!isLive && (
            <span className="rounded-full bg-ios-orange/10 px-3 py-1 font-medium text-ios-orange">
              โหมดตัวอย่าง • พิกัดจำลอง
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            ส่งออก
          </Button>
          {isLive && (
            <Button variant="outline" className="gap-2" onClick={() => setRetryTick((tick) => tick + 1)}>
              <RefreshCw className="h-4 w-4" />
              รีเฟรช
            </Button>
          )}
        </div>
      </div>

      <div className="ios-card space-y-2 p-3">
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ios-label-tertiary" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ค้นหาสถานที่ ผู้รับ หมวดหมู่..."
              className="pl-9"
            />
          </div>
          <Select value={typeFilter || 'all'} onValueChange={(value) => setTypeFilter(value === 'all' ? '' : (value as MapTypeFilter))}>
            <SelectTrigger className="lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกประเภท</SelectItem>
              <SelectItem value="Expense">รายจ่าย</SelectItem>
              <SelectItem value="Income">รายรับ</SelectItem>
              <SelectItem value="Transfer">โอนเงิน</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <CustomDateRangeFields
            start={startDate}
            end={endDate}
            onStartChange={setStartDate}
            onEndChange={setEndDate}
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: '90d' as const, label: '90 วันล่าสุด' },
              { key: 'month' as const, label: 'เดือนนี้' },
              { key: 'year' as const, label: 'ปีนี้' },
              { key: 'all' as const, label: 'ทั้งหมด' },
            ].map((preset) => (
              <Button
                key={preset.key}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyPreset(preset.key)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-ios border border-ios-red/30 bg-ios-red/10 p-3 text-sm text-ios-red">
          {loadError}
        </div>
      )}
      {mapErrorBanner}

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="grid grid-cols-3">
          <TabsTrigger value="map">แผนที่</TabsTrigger>
          <TabsTrigger value="list">รายการ</TabsTrigger>
          <TabsTrigger value="stats">สถิติ</TabsTrigger>
        </TabsList>

        <TabsContent value="map" className="mt-4" forceMount>
          <div className={cn('ios-card overflow-hidden', tab !== 'map' && 'hidden')}>
            <div className="relative h-[440px] bg-ios-bg-secondary dark:bg-gray-900">
              {canUseGoogleMap ? (
                <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />
              ) : (
                <>
                  <div
                    className="absolute inset-0 opacity-40 dark:opacity-20"
                    style={{
                      backgroundImage:
                        'linear-gradient(var(--color-ios-gray-5) 1px, transparent 1px), linear-gradient(90deg, var(--color-ios-gray-5) 1px, transparent 1px)',
                      backgroundSize: '40px 40px',
                    }}
                  />
                  {groups.map((group) => {
                    const left =
                      ((group.longitude - fallbackBounds.minLng) /
                        (fallbackBounds.maxLng - fallbackBounds.minLng)) *
                      100
                    const top =
                      ((fallbackBounds.maxLat - group.latitude) /
                        (fallbackBounds.maxLat - fallbackBounds.minLat)) *
                      100
                    const active = selectedGroup?.key === group.key
                    const color = groupColor(group)
                    const size = Math.min(46, 22 + group.items.length * 4)
                    return (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => setSelectedGroupKey(group.key)}
                        className={cn(
                          'absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white text-[10px] font-bold text-white shadow-ios transition-transform hover:scale-110',
                          active && 'z-20 scale-110'
                        )}
                        style={{
                          left: `${Math.min(95, Math.max(5, left))}%`,
                          top: `${Math.min(92, Math.max(8, top))}%`,
                          backgroundColor: color,
                          width: `${size}px`,
                          height: `${size}px`,
                        }}
                        title={`${locationTitle(group.items[0])} (${group.items.length})`}
                      >
                        {group.items.length}
                      </button>
                    )
                  })}
                  {filtered.length === 0 && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ios-label-tertiary">
                      <MapPin className="h-10 w-10 opacity-40" />
                      <p className="text-sm">ไม่มีรายการที่มีพิกัดในช่วงที่เลือก</p>
                    </div>
                  )}
                </>
              )}

              {loading && (
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-ios-bg-primary/60 backdrop-blur-sm">
                  <div className="flex items-center gap-2 rounded-full bg-ios-bg-primary px-4 py-2 text-xs text-ios-label-secondary shadow-ios">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-ios-gray-5 border-t-ios-blue" />
                    กำลังโหลดข้อมูลแผนที่…
                  </div>
                </div>
              )}

              {!canUseGoogleMap && !loading && filtered.length === 0 && !loadError && !mapError && !isLive && (
                <div className="pointer-events-none absolute inset-x-3 top-3 z-10 rounded-ios bg-ios-bg-primary/90 p-2 text-center text-[11px] text-ios-label-tertiary">
                  โหมดทดลองใช้ข้อมูลตัวอย่าง — เข้าสู่โหมดเชื่อมต่อข้อมูลเพื่อแสดงแผนที่ Google Maps จริง
                </div>
              )}

              {selectedCard}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="list" className="mt-4">
          <div className="ios-card overflow-hidden">
            <div className="max-h-[520px] overflow-y-auto">
              <table className="w-full min-w-[760px]">
                <thead className="sticky top-0 z-10 bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="วันที่" columnKey="date" sortKey={locationSortKey} sortDir={locationSortDir} onSort={toggleLocationSort} />
                    <SortableTh label="รายการ" columnKey="title" sortKey={locationSortKey} sortDir={locationSortDir} onSort={toggleLocationSort} />
                    <SortableTh label="หมวดหมู่ / ผู้รับ" columnKey="category" sortKey={locationSortKey} sortDir={locationSortDir} onSort={toggleLocationSort} />
                    <SortableTh label="จำนวน" columnKey="amount" sortKey={locationSortKey} sortDir={locationSortDir} onSort={toggleLocationSort} align="right" />
                    <SortableTh label="ละติจูด" columnKey="latitude" sortKey={locationSortKey} sortDir={locationSortDir} onSort={toggleLocationSort} align="right" />
                    <SortableTh label="ลองจิจูด" columnKey="longitude" sortKey={locationSortKey} sortDir={locationSortDir} onSort={toggleLocationSort} align="right" />
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {sortedLocations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-10 text-center text-sm text-ios-label-tertiary">
                        ไม่พบรายการที่มีพิกัด
                      </td>
                    </tr>
                  ) : (
                    sortedLocations.map((item) => {
                      const img = locationImage(item)
                      return (
                        <tr
                          key={item.id}
                          onClick={() => focusLocation(item)}
                          className="cursor-pointer text-xs transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                        >
                          <td className="whitespace-nowrap px-3 py-2.5 text-ios-label-secondary">
                            {formatDate(item.date, preferences)}
                          </td>
                          <td className="max-w-[240px] px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              {img ? (
                                <img src={img} alt="" className="h-8 w-8 shrink-0 rounded-lg object-contain" />
                              ) : (
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ios-blue/10 text-ios-blue">
                                  <MapPin className="h-4 w-4" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <p className="truncate font-medium text-ios-label-primary">{locationTitle(item)}</p>
                                <p className="truncate text-[10px] text-ios-label-tertiary">{locationMeta(item)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
                              style={{ backgroundColor: typeColor(item.type) }}
                            >
                              {typeLabel(item.type)}
                            </span>
                            <span className="ml-1.5 text-[11px] text-ios-label-secondary">
                              {item.categoryName || item.payeeName || '-'}
                            </span>
                          </td>
                          <td
                            className="whitespace-nowrap px-3 py-2.5 text-right font-semibold"
                            style={{ color: typeColor(item.type) }}
                          >
                            {formatMoney(item.amount, preferences)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[10px] text-ios-label-tertiary">
                            {item.latitude.toFixed(4)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[10px] text-ios-label-tertiary">
                            {item.longitude.toFixed(4)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label="ดูรายละเอียด"
                              onClick={(event) => {
                                event.stopPropagation()
                                openDetail(item.id)
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="stats" className="mt-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Navigation className="h-4 w-4" />
                  ยอดใช้จ่ายตามหมวด
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {categoryTotals.length === 0 ? (
                  <p className="text-sm text-ios-label-tertiary">ไม่มีข้อมูล</p>
                ) : (
                  categoryTotals.map((item) => {
                    const category = categories.find((entry) => entry.name === item.name)
                    return (
                      <button
                        key={item.name}
                        type="button"
                        disabled={!category}
                        onClick={() =>
                          category &&
                          openDrilldown({
                            title: `รายจ่าย ${category.name}`,
                            type: 'expense',
                            categoryId: category.id,
                          })
                        }
                        className="block w-full text-left"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 text-ios-label-primary">
                            {item.image ? (
                              <img src={item.image} alt="" className="h-6 w-6 rounded-lg object-contain" />
                            ) : (
                              <CategoryAvatar category={category} size="xs" />
                            )}
                            {item.name}
                          </span>
                          <span className="font-medium text-ios-label-primary">
                            {formatMoney(item.amount, preferences)}
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-ios-gray-5 dark:bg-gray-800">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${totalAmount > 0 ? (item.amount / totalAmount) * 100 : 0}%`,
                              backgroundColor: category?.color ?? '#007aff',
                            }}
                          />
                        </div>
                      </button>
                    )
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <TrendingUp className="h-4 w-4" />
                  สถานที่ใช้จ่ายสูงสุด
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {topPlaces.length === 0 ? (
                  <p className="text-sm text-ios-label-tertiary">ไม่มีข้อมูล</p>
                ) : (
                  topPlaces.map((place, index) => (
                    <div key={place.name} className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ios-bg-secondary text-[10px] font-bold text-ios-label-primary dark:bg-gray-800">
                        {index + 1}
                      </span>
                      {place.image ? (
                        <img src={place.image} alt="" className="h-7 w-7 shrink-0 rounded-lg object-contain" />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-ios-label-primary">{place.name}</p>
                        <p className="text-[10px] text-ios-label-tertiary">{place.count} ครั้ง</p>
                      </div>
                      <p className="text-xs font-semibold text-ios-label-primary">
                        {formatMoney(place.amount, preferences)}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
    </div>
  )
}
