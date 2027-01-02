import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { assetStats } from '@/lib/analytics'
import { formatDate, formatMoney, formatPrice } from '@/lib/format'
import type { Asset, Category, InvestmentTx } from '@/lib/types'
import { DonutChart, type DonutSlice } from '@/components/charts/DonutChart'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CountUp } from '@/components/common/CountUp'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { MasterDialog } from '@/components/masters/MasterDialog'
import { AssetValueDialog, InvestmentDialog } from '@/components/investments/InvestmentDialogs'
import { AssetPriceDialog } from '@/components/investments/AssetPriceDialog'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronUp, LayoutGrid, Layers, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { CardStack } from '@/components/common/CardStack'
import { DeferMount } from '@/components/common/DeferMount'
import { PortfolioScatter } from '@/components/investments/PortfolioScatter'
import { PortfolioGrowthChart } from '@/components/investments/PortfolioGrowthChart'
import { DividendTimeline } from '@/components/investments/DividendTimeline'
import { InvestmentPerformanceCard } from '@/components/investments/InvestmentPerformanceCard'

const TYPE_META: Record<string, { color: string; icon: string; label: string }> = {
  หุ้น: { color: '#5856d6', icon: '📈', label: 'หุ้น' },
  กองทุน: { color: '#34c759', icon: '🏦', label: 'กองทุน' },
  พันธบัตร: { color: '#ffcc00', icon: '📜', label: 'พันธบัตร' },
  ทองคำ: { color: '#ff9f0a', icon: '🪙', label: 'ทองคำ' },
  อสังหาริมทรัพย์: { color: '#af52de', icon: '🏠', label: 'อสังหาริมทรัพย์' },
  คริปโต: { color: '#ff2d55', icon: '₿', label: 'คริปโต' },
  อื่นๆ: { color: '#8e8e93', icon: '📦', label: 'อื่นๆ' },
  Stock: { color: '#5856d6', icon: '📈', label: 'หุ้น' },
  Fund: { color: '#34c759', icon: '🏦', label: 'กองทุน' },
  Crypto: { color: '#ff2d55', icon: '₿', label: 'คริปโต' },
  Other: { color: '#8e8e93', icon: '📦', label: 'อื่นๆ' },
}

function typeMeta(type: string) {
  return TYPE_META[type] ?? TYPE_META['อื่นๆ']
}

function assetTypeCategory(assetType: string): Category {
  const meta = typeMeta(assetType)
  return {
    id: `type-${assetType}`,
    name: assetType || 'อื่นๆ',
    type: 'expense',
    status: 'Active',
    color: meta.color,
    icon: meta.icon,
  }
}

export function Investments() {
  const data = useData()
  const { assets, investmentTransactions, preferences, deleteInvestmentTx } = data

  const [investmentOpen, setInvestmentOpen] = useState(false)
  const [valueOpen, setValueOpen] = useState(false)
  const [chartAsset, setChartAsset] = useState<Asset | null>(null)
  const [assetDialog, setAssetDialog] = useState<{ open: boolean; initial: Record<string, unknown> | null }>({
    open: false,
    initial: null,
  })
  const [activeAssetId, setActiveAssetId] = useState<string | undefined>(undefined)
  const [pendingDelete, setPendingDelete] = useState<InvestmentTx | null>(null)
  const [typeFilter, setTypeFilter] = useState<string | null>(null)
  const [holdingView, setHoldingView] = useState<'stack' | 'table'>('stack')
  const [showAllAssets, setShowAllAssets] = useState(false)
  const [visibleInvestTx, setVisibleInvestTx] = useState(8)

  const statsByAsset = useMemo(
    () =>
      assets
        .filter((asset) => asset.status === 'Active')
        .map((asset) => ({ asset, stats: assetStats(data, asset) }))
        .filter((item) => item.stats.units > 0.00001)
        .sort((a, b) => b.stats.value - a.stats.value),
    [assets, data]
  )

  const allTotalValue = statsByAsset.reduce((sum, item) => sum + item.stats.value, 0)

  const filtered = typeFilter
    ? statsByAsset.filter((item) => (item.asset.type || 'อื่นๆ') === typeFilter)
    : statsByAsset
  const filteredAssetIds = useMemo(() => filtered.map((item) => item.asset.id), [filtered])
  const scopedInvestmentTransactions = useMemo(() => {
    if (!typeFilter) return investmentTransactions
    const ids = new Set(filteredAssetIds)
    return investmentTransactions.filter((tx) => ids.has(tx.assetId))
  }, [investmentTransactions, typeFilter, filteredAssetIds])

  // KPI cards follow the active filter (holdings table + type chip).
  const totalValue = filtered.reduce((sum, item) => sum + item.stats.value, 0)
  const totalCost = filtered.reduce((sum, item) => sum + item.stats.invested, 0)
  const totalUnrealized = totalValue - totalCost
  const totalUnrealizedPercent = totalCost > 0 ? (totalUnrealized / totalCost) * 100 : 0
  const totalTTMDividends = filtered.reduce((sum, item) => sum + item.stats.ttmDividends, 0)
  const totalDividendYield = totalValue > 0 ? (totalTTMDividends / totalValue) * 100 : 0

  const typeSlices = useMemo<DonutSlice[]>(() => {
    const groups = new Map<string, { value: number; count: number }>()
    statsByAsset.forEach(({ asset, stats }) => {
      const key = asset.type || 'อื่นๆ'
      const current = groups.get(key) ?? { value: 0, count: 0 }
      groups.set(key, { value: current.value + stats.value, count: current.count + 1 })
    })
    return [...groups.entries()]
      .map(([type, group]) => ({
        id: type,
        name: type,
        value: group.value,
        color: typeMeta(type).color,
        category: assetTypeCategory(type),
      }))
      .sort((a, b) => b.value - a.value)
  }, [statsByAsset])

  const ASSET_PALETTE = ['#5856d6', '#34c759', '#ff9f0a', '#007aff', '#af52de', '#ff2d55', '#5ac8fa', '#8e8e93']
  const allocationAssets = filtered.map((item, index) => ({
    ...item,
    color: ASSET_PALETTE[index % ASSET_PALETTE.length],
    percent: totalValue > 0 ? (item.stats.value / totalValue) * 100 : 0,
  }))
  const visibleAllocationAssets = showAllAssets ? allocationAssets : allocationAssets.slice(0, 5)

  type HoldingSortKey =
    | 'name'
    | 'units'
    | 'avgCost'
    | 'price'
    | 'value'
    | 'gain'
    | 'ttmDividends'
    | 'dividendYield'
  const {
    sorted: sortedHoldings,
    sortKey: holdingSortKey,
    sortDir: holdingSortDir,
    toggleSort: toggleHoldingSort,
  } = useTableSort(
    filtered,
    (item, key: HoldingSortKey) => {
      switch (key) {
        case 'name':
          return item.asset.name
        case 'units':
          return item.stats.units
        case 'avgCost':
          return item.stats.avgCost
        case 'price':
          return item.stats.price
        case 'value':
          return item.stats.value
        case 'gain':
          return item.stats.gain
        case 'ttmDividends':
          return item.stats.ttmDividends
        case 'dividendYield':
          return item.stats.dividendYield
      }
    },
    'value',
    'desc'
  )

  type InvSortKey = 'date' | 'asset' | 'type' | 'units' | 'price' | 'amount'
  const {
    sorted: sortedInvestmentTx,
    sortKey: invSortKey,
    sortDir: invSortDir,
    toggleSort: toggleInvSort,
  } = useTableSort(
    scopedInvestmentTransactions,
    (tx, key: InvSortKey) => {
      switch (key) {
        case 'date':
          return tx.date
        case 'asset':
          return assets.find((asset) => asset.id === tx.assetId)?.name ?? ''
        case 'type':
          return tx.type
        case 'units':
          return tx.units
        case 'price':
          return tx.price
        case 'amount':
          return tx.amount
      }
    },
    'date',
    'desc'
  )

  const openBuy = (asset?: Asset) => {
    setActiveAssetId(asset?.id)
    setInvestmentOpen(true)
  }

  const openValue = (asset?: Asset) => {
    setActiveAssetId(asset?.id)
    setValueOpen(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-ios-label-primary">พอร์ตการลงทุน</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setAssetDialog({ open: true, initial: null })}
          >
            <Plus className="h-4 w-4" />
            เพิ่มสินทรัพย์
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => openValue()}>
            <RefreshCw className="h-4 w-4" />
            บันทึกมูลค่า
          </Button>
          <Button className="gap-2" onClick={() => openBuy()}>
            <Plus className="h-4 w-4" />
            ซื้อ/ขายสินทรัพย์
          </Button>
        </div>
      </div>

      {/* Hero split: dark portfolio summary + compact KPI tiles */}
      <div className="stagger-grid grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div
          className="hover-lift relative flex h-full flex-col overflow-hidden rounded-ios-xl p-4 text-white shadow-ios-lg lg:col-span-7"
          style={{
            backgroundImage: 'linear-gradient(140deg, #14384a 0%, #0d2435 52%, #0a1826 100%)',
          }}
        >
          <div className="pointer-events-none absolute -right-12 -top-14 h-48 w-48 rounded-full bg-[#2bb8d0]/25 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-12 h-44 w-44 rounded-full bg-[#ff9f6b]/15 blur-2xl" />
          <div className="relative flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">
                พอร์ตการลงทุน
              </p>
              <p className="mt-0.5 truncate text-xs text-white/70">
                {typeFilter
                  ? `กรองเฉพาะ ${typeFilter} · ${filtered.length} สินทรัพย์`
                  : `${statsByAsset.length} สินทรัพย์ในพอร์ต`}
              </p>
            </div>
            {typeFilter && (
              <button
                type="button"
                onClick={() => setTypeFilter(null)}
                className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-white/25"
              >
                ล้างกรอง
              </button>
            )}
          </div>
          <div className="relative mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
            <p className="truncate text-2xl font-bold tracking-tight sm:text-[28px]">
              <CountUp value={totalValue} format={(next) => formatMoney(next, preferences)} />
            </p>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                totalUnrealized >= 0 ? 'bg-ios-green/25 text-white' : 'bg-ios-red/30 text-white'
              )}
            >
              {totalUnrealized >= 0 ? '▲' : '▼'} {formatMoney(Math.abs(totalUnrealized), preferences)} (
              {totalUnrealizedPercent >= 0 ? '+' : ''}
              {totalUnrealizedPercent.toFixed(2)}%)
            </span>
          </div>
          {allocationAssets.length > 0 && (
            <>
              <div className="relative mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/10">
                {allocationAssets.map((item) => (
                  <span
                    key={item.asset.id}
                    title={`${item.asset.name} ${item.percent.toFixed(1)}%`}
                    style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                  />
                ))}
              </div>
              <div className="relative mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-white/70">
                {allocationAssets.slice(0, 4).map((item) => (
                  <span key={item.asset.id} className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="max-w-[90px] truncate">{item.asset.name}</span>
                    <span className="font-semibold text-white">{item.percent.toFixed(0)}%</span>
                  </span>
                ))}
              </div>
            </>
          )}
          <p className="relative mt-auto pt-3 text-[10px] text-white/55">
            สินทรัพย์ {filtered.length} รายการ • ต้นทุนรวม {formatMoney(totalCost, preferences)} • ปันผล TTM{' '}
            {formatMoney(totalTTMDividends, preferences)} ({totalDividendYield.toFixed(2)}%)
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:col-span-5">
          <div className="hover-lift ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">สินทรัพย์ในพอร์ต</p>
            <p className="mt-1 text-xl font-bold text-ios-label-primary">{filtered.length}</p>
            <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
              จากทั้งหมด {statsByAsset.length} รายการ
            </p>
          </div>
          <div className="hover-lift ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">ต้นทุนรวม</p>
            <p className="mt-1 truncate text-lg font-bold text-ios-label-primary">
              <CountUp value={totalCost} format={(next) => formatMoney(next, preferences)} />
            </p>
          </div>
          <div className="hover-lift ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">กำไร/ขาดทุน (ยังไม่เกิด)</p>
            <p
              className={cn(
                'mt-1 truncate text-lg font-bold',
                totalUnrealized >= 0 ? 'text-ios-green' : 'text-ios-red'
              )}
            >
              <CountUp
                value={totalUnrealized}
                format={(next) => formatMoney(next, preferences, { sign: true })}
              />
            </p>
            <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
              {totalUnrealizedPercent >= 0 ? '+' : ''}
              {totalUnrealizedPercent.toFixed(2)}%
            </p>
          </div>
          <div className="hover-lift ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">ปันผล (TTM)</p>
            <p className="mt-1 truncate text-lg font-bold text-ios-green">
              <CountUp value={totalTTMDividends} format={(next) => formatMoney(next, preferences)} />
            </p>
            <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
              {totalDividendYield.toFixed(2)}% Yield (TTM)
            </p>
          </div>
        </div>
      </div>

      {assets.length > 0 && (
        <div className="space-y-4">
          <InvestmentPerformanceCard holdings={filtered} />
          <div className="stagger-grid grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="hover-lift ios-card p-4">
              <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">แผนที่พอร์ต (น้ำหนัก vs กำไร)</h3>
              <DeferMount minHeight={320}>
                <PortfolioScatter
                  holdings={filtered}
                  preferences={preferences}
                  onSelectAsset={setChartAsset}
                />
              </DeferMount>
            </div>
            <div className="hover-lift ios-card p-4">
              <h3 className="text-sm font-semibold text-ios-label-primary">การเติบโตของพอร์ต</h3>
              <DeferMount minHeight={320}>
                <PortfolioGrowthChart holdings={filtered} months={8} />
              </DeferMount>
            </div>
          </div>
          <div className="ios-card p-4">
            <DeferMount minHeight={170}>
              <DividendTimeline assetIds={typeFilter ? filteredAssetIds : undefined} />
            </DeferMount>
          </div>
        </div>
      )}

      {assets.length === 0 ? (
        <div className="ios-card p-8 text-center text-sm text-ios-label-tertiary">
          ยังไม่มีสินทรัพย์ — เริ่มจากเพิ่มสินทรัพย์และบันทึกการซื้อขาย
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Holdings table */}
          <div className="ios-card overflow-hidden lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ios-gray-5 p-4 dark:border-gray-800">
              <div>
                <p className="text-sm font-semibold text-ios-label-primary">สินทรัพย์ในพอร์ต</p>
                <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                  คลิกที่ชื่อสินทรัพย์เพื่อดูประวัติการซื้อขาย
                </p>
              </div>
              <div className="flex items-center gap-2">
                {typeFilter && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-white"
                    style={{ backgroundColor: typeMeta(typeFilter).color }}
                  >
                    {typeFilter} · {filtered.length} สินทรัพย์
                  </span>
                )}
                {typeFilter && (
                  <button
                    type="button"
                    onClick={() => setTypeFilter(null)}
                    className="inline-flex items-center gap-1 rounded-full border border-ios-gray-4 px-2 py-1 text-[11px] text-ios-label-secondary transition-colors hover:bg-ios-bg-secondary dark:border-gray-700 dark:hover:bg-gray-900"
                  >
                    <X className="h-3 w-3" />
                    ล้างกรอง
                  </button>
                )}
                <div className="flex rounded-full bg-ios-bg-secondary p-0.5 dark:bg-gray-900">
                  <button
                    type="button"
                    aria-label="แสดงเป็นการ์ด"
                    aria-pressed={holdingView === 'stack'}
                    onClick={() => setHoldingView('stack')}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full transition-colors',
                      holdingView === 'stack'
                        ? 'bg-ios-blue text-white shadow-sm'
                        : 'text-ios-label-tertiary'
                    )}
                  >
                    <Layers className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="แสดงเป็นตาราง"
                    aria-pressed={holdingView === 'table'}
                    onClick={() => setHoldingView('table')}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full transition-colors',
                      holdingView === 'table'
                        ? 'bg-ios-blue text-white shadow-sm'
                        : 'text-ios-label-tertiary'
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="p-8 text-center text-sm text-ios-label-tertiary">
                {statsByAsset.length === 0
                  ? 'ยังไม่มีสินทรัพย์ในพอร์ต — บันทึกการซื้อ/ขายเพื่อเริ่มต้น'
                  : 'ไม่พบสินทรัพย์ประเภทนี้'}
              </p>
            ) : holdingView === 'stack' ? (
              <div className="px-3 pb-1 pt-4 sm:px-5">
                <CardStack
                  className="invest-stack"
                  items={sortedHoldings}
                  getKey={(item) => item.asset.id}
                  getLabel={(item) => item.asset.name}
                  renderItem={({ asset, stats }) => {
                    const meta = typeMeta(asset.type)
                    return (
                      <div
                        className="invest-holding-card hover-lift hero-surface relative overflow-hidden rounded-ios-xl p-4 text-white shadow-ios-lg"
                        style={{
                          backgroundImage: `linear-gradient(135deg, ${meta.color} 0%, color-mix(in srgb, ${meta.color} 48%, #111827) 100%)`,
                        }}
                      >
                        <div className="hero-orb pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10" />
                        <div className="relative z-10">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <EntityAvatar
                                image={asset.image}
                                fallback={meta.icon}
                                color={meta.color}
                                size="sm"
                                shape="rounded"
                                alt={asset.name}
                                className="ring-2 ring-white/25"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold sm:text-base">{asset.name}</p>
                                <p className="truncate text-[10px] text-white/75 sm:text-[11px]">
                                  {asset.type}
                                  {asset.symbol ? ` • ${asset.symbol}` : ''}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openValue(asset)}
                              aria-label={`บันทึกมูลค่า ${asset.name}`}
                              title="อัปเดตราคา"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-90"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <p className="mt-4 text-[10px] text-white/70 sm:text-[11px]">
                            มูลค่าปัจจุบัน (NAV)
                          </p>
                          <p className="truncate text-2xl font-bold tracking-tight sm:text-[26px]">
                            {formatMoney(stats.value, preferences)}
                          </p>
                          <p
                            className={cn(
                              'mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                              stats.gain >= 0 ? 'bg-ios-green/30 text-white' : 'bg-ios-red/35 text-white'
                            )}
                          >
                            {stats.gain >= 0 ? '▲' : '▼'} {formatMoney(Math.abs(stats.gain), preferences)}
                            <span className="opacity-80">
                              ({stats.gainPercent >= 0 ? '+' : ''}
                              {stats.gainPercent.toFixed(2)}%)
                            </span>
                          </p>

                          <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                            {[
                              {
                                label: 'หน่วย',
                                value: stats.units.toLocaleString('en-US', { maximumFractionDigits: 4 }),
                              },
                              { label: 'ต้นทุนเฉลี่ย', value: formatPrice(stats.avgCost, preferences) },
                              { label: 'ราคา', value: formatPrice(stats.price, preferences) },
                              { label: 'Yield', value: `${stats.dividendYield.toFixed(2)}%` },
                            ].map((tile) => (
                              <div key={tile.label} className="rounded-xl bg-white/10 px-1 py-1.5">
                                <p className="truncate text-[9px] text-white/70">{tile.label}</p>
                                <p className="truncate text-[11px] font-semibold">{tile.value}</p>
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setChartAsset(asset)}
                              className="flex-1 rounded-full bg-white/90 py-1.5 text-xs font-semibold text-slate-900 transition-transform active:scale-[0.98]"
                            >
                              ดูประวัติซื้อขาย
                            </button>
                            {asset.status === 'Active' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAssetDialog({
                                    open: true,
                                    initial: asset as unknown as Record<string, unknown>,
                                  })
                                }
                                className="rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
                              >
                                แก้ไข
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  }}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                    <tr>
                      <SortableTh label="สินทรัพย์" columnKey="name" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="หน่วย" columnKey="units" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="ต้นทุนเฉลี่ย" columnKey="avgCost" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="ราคา" columnKey="price" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="มูลค่า (NAV)" columnKey="value" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="UP/L" columnKey="gain" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="ปันผล (TTM)" columnKey="ttmDividends" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <SortableTh label="Yield" columnKey="dividendYield" sortKey={holdingSortKey} sortDir={holdingSortDir} onSort={toggleHoldingSort} align="right" className="px-2 py-2.5 text-[11px]" />
                      <th className="px-2 py-2.5 text-center text-[11px] font-semibold text-ios-label-tertiary">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                    {sortedHoldings.map(({ asset, stats }) => {
                      const meta = typeMeta(asset.type)
                      return (
                        <tr key={asset.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                          <td className="px-2 py-2.5">
                            <button
                              type="button"
                              onClick={() => setChartAsset(asset)}
                              className="flex items-center gap-2 text-left"
                            >
                              <EntityAvatar
                                image={asset.image}
                                fallback={meta.icon}
                                color={meta.color}
                                size="sm"
                                shape="rounded"
                                alt={asset.name}
                              />
                              <span className="min-w-0">
                                <span className="block max-w-[120px] truncate text-xs font-semibold text-ios-label-primary hover:text-ios-blue">
                                  {asset.name}
                                </span>
                                <span className="mt-0.5 inline-flex items-center gap-1">
                                  <span
                                    className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold text-white"
                                    style={{ backgroundColor: meta.color }}
                                  >
                                    {asset.type}
                                  </span>
                                  {asset.symbol && (
                                    <span className="text-[10px] text-ios-label-tertiary">{asset.symbol}</span>
                                  )}
                                </span>
                              </span>
                            </button>
                          </td>
                          <td className="px-2 py-2.5 text-right text-[11px] text-ios-label-secondary">
                            {stats.units.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="px-2 py-2.5 text-right text-[11px] text-ios-label-secondary">
                            {formatPrice(stats.avgCost, preferences)}
                          </td>
                          <td className="px-2 py-2.5 text-right text-[11px] text-ios-label-secondary">
                            {formatPrice(stats.price, preferences)}
                          </td>
                          <td className="px-2 py-2.5 text-right text-[11px] font-bold text-ios-label-primary">
                            {formatMoney(stats.value, preferences)}
                          </td>
                          <td
                            className={cn(
                              'px-2 py-2.5 text-right text-[11px] font-semibold',
                              stats.gain >= 0 ? 'text-ios-green' : 'text-ios-red'
                            )}
                          >
                            {stats.gain >= 0 ? '+' : '-'}
                            {formatMoney(Math.abs(stats.gain), preferences)}
                            <span className="block text-[10px] font-medium">
                              {stats.gainPercent >= 0 ? '+' : ''}
                              {stats.gainPercent.toFixed(2)}%
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-right text-[11px] text-ios-green">
                            {formatMoney(stats.ttmDividends, preferences)}
                          </td>
                          <td className="px-2 py-2.5 text-right text-[11px] font-semibold text-ios-label-primary">
                            {stats.dividendYield.toFixed(2)}%
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-7 w-7"
                              title="ติดตามมูลค่า"
                              aria-label={`บันทึกมูลค่า ${asset.name}`}
                              onClick={() => openValue(asset)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Allocation: donut by type + bar by asset */}
          <div className="ios-card p-4 lg:col-span-4">
            <div className="mb-1 flex items-center justify-between">
              <p className="text-sm font-semibold text-ios-label-primary">สัดส่วนตามประเภท</p>
              <span className="text-[10px] text-ios-label-tertiary">คลิกชิ้น = กรองตาราง</span>
            </div>
            <DonutChart
              data={typeSlices}
              preferences={preferences}
              centerLabel={typeFilter ? `รวม ${typeFilter}` : 'มูลค่ารวม'}
              centerValue={formatMoney(typeFilter ? totalValue : allTotalValue, preferences)}
              height={200}
              legendColumns={1}
              onSelect={(slice) => setTypeFilter((current) => (current === slice.id ? null : slice.id))}
            />

            <div className="my-3 h-px bg-ios-gray-5 dark:bg-gray-800" />

            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ios-label-primary">สัดส่วนตามสินทรัพย์</p>
              <span className="text-[10px] text-ios-label-tertiary">{filtered.length} รายการ</span>
            </div>
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-ios-label-tertiary">ไม่มีข้อมูล</p>
            ) : (
              <div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-ios-bg-secondary dark:bg-gray-900">
                  {allocationAssets.map((item) => (
                    <span
                      key={item.asset.id}
                      title={`${item.asset.name} ${item.percent.toFixed(1)}%`}
                      style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                    />
                  ))}
                </div>
                <div className="mt-2 space-y-0.5">
                  {visibleAllocationAssets.map(({ asset, stats, color, percent }) => {
                    const meta = typeMeta(asset.type)
                    const positive = stats.gain >= 0
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => setChartAsset(asset)}
                        className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                        <EntityAvatar
                          image={asset.image}
                          fallback={meta.icon}
                          color={meta.color}
                          size="xs"
                          shape="rounded"
                          alt={asset.name}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11px] font-medium text-ios-label-primary">
                            {asset.name}
                          </span>
                          <span className="block truncate text-[10px] text-ios-label-tertiary">
                            {percent.toFixed(1)}% •{' '}
                            <span className={positive ? 'text-ios-green' : 'text-ios-red'}>
                              P/L {positive ? '+' : '-'}
                              {formatMoney(Math.abs(stats.gain), preferences)}
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-ios-label-primary">
                          {formatMoney(stats.value, preferences)}
                        </span>
                      </button>
                    )
                  })}
                </div>
                {allocationAssets.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllAssets((prev) => !prev)}
                    className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium text-ios-blue transition-colors hover:bg-ios-blue/10"
                  >
                    {showAllAssets ? (
                      <>
                        ย่อลง <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        ดูสินทรัพย์ทั้งหมด ({allocationAssets.length}) <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* All investment transactions */}
      <div className="ios-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-ios-gray-5 p-4 dark:border-gray-800">
          <div>
            <p className="text-sm font-semibold text-ios-label-primary">ประวัติรายการลงทุน</p>
            <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
              แสดง {Math.min(visibleInvestTx, sortedInvestmentTx.length)} จาก {scopedInvestmentTransactions.length} รายการ
              {typeFilter ? ` (กรองเฉพาะ ${typeFilter})` : ''}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px]">
            <thead className="bg-ios-bg-secondary dark:bg-gray-900">
              <tr>
                <SortableTh label="วันที่" columnKey="date" sortKey={invSortKey} sortDir={invSortDir} onSort={toggleInvSort} className="px-3 py-2.5" />
                <SortableTh label="สินทรัพย์" columnKey="asset" sortKey={invSortKey} sortDir={invSortDir} onSort={toggleInvSort} className="px-3 py-2.5" />
                <SortableTh label="ประเภท" columnKey="type" sortKey={invSortKey} sortDir={invSortDir} onSort={toggleInvSort} align="center" className="px-3 py-2.5" />
                <SortableTh label="หน่วย" columnKey="units" sortKey={invSortKey} sortDir={invSortDir} onSort={toggleInvSort} align="right" className="px-3 py-2.5" />
                <SortableTh label="ราคา/หน่วย" columnKey="price" sortKey={invSortKey} sortDir={invSortDir} onSort={toggleInvSort} align="right" className="px-3 py-2.5" />
                <SortableTh label="ยอดเงิน" columnKey="amount" sortKey={invSortKey} sortDir={invSortDir} onSort={toggleInvSort} align="right" className="px-3 py-2.5" />
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
              {scopedInvestmentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-ios-label-tertiary">
                    ยังไม่มีรายการลงทุน
                  </td>
                </tr>
              ) : (
                sortedInvestmentTx.slice(0, visibleInvestTx).map((tx) => {
                    const asset = assets.find((item) => item.id === tx.assetId)
                    return (
                      <tr key={tx.id} className="hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                        <td className="whitespace-nowrap px-3 py-2.5 text-xs text-ios-label-secondary">
                          {formatDate(tx.date, preferences)}
                          {tx.date.includes('T') && (
                            <span className="ml-1 text-ios-label-tertiary">{tx.date.slice(11, 16)}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-xs font-medium text-ios-label-primary">
                          {asset?.name ?? '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-medium',
                              tx.type === 'Buy'
                                ? 'bg-ios-red/10 text-ios-red'
                                : tx.type === 'Sell'
                                  ? 'bg-ios-green/10 text-ios-green'
                                  : 'bg-ios-orange/10 text-ios-orange'
                            )}
                          >
                            {tx.type === 'Buy' ? 'ซื้อ' : tx.type === 'Sell' ? 'ขาย' : 'ปันผล'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs text-ios-label-secondary">
                          {tx.units ? tx.units.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs text-ios-label-secondary">
                          {tx.price ? formatPrice(tx.price, preferences) : '-'}
                        </td>
                        <td
                          className={cn(
                            'px-3 py-2.5 text-right text-xs font-semibold',
                            tx.type === 'Buy' ? 'text-ios-red' : 'text-ios-green'
                          )}
                        >
                          {formatMoney(tx.amount, preferences)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-ios-red"
                            aria-label="ลบ"
                            onClick={() => setPendingDelete(tx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    )
                  })
              )}
            </tbody>
          </table>
        </div>
        {scopedInvestmentTransactions.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ios-gray-5 px-4 py-3 dark:border-gray-800">
            <span className="text-[11px] text-ios-label-tertiary">
              {visibleInvestTx > sortedInvestmentTx.length
                ? `แสดงครบทั้งหมด ${sortedInvestmentTx.length} รายการ`
                : `เหลืออีก ${sortedInvestmentTx.length - visibleInvestTx} รายการ`}
            </span>
            <div className="flex items-center gap-2">
              {sortedInvestmentTx.length > visibleInvestTx && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => setVisibleInvestTx((count) => count + 20)}
                >
                  แสดงเพิ่มอีก {Math.min(20, sortedInvestmentTx.length - visibleInvestTx)} รายการ
                  <ChevronDown className="h-3.5 w-3.5" />
                </Button>
              )}
              {visibleInvestTx > 8 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  onClick={() => setVisibleInvestTx(8)}
                >
                  ย่อกลับ
                  <ChevronUp className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <InvestmentDialog
        open={investmentOpen}
        onOpenChange={setInvestmentOpen}
        defaultAssetId={activeAssetId}
      />

      <AssetValueDialog open={valueOpen} onOpenChange={setValueOpen} defaultAssetId={activeAssetId} />

      <AssetPriceDialog asset={chartAsset} onClose={() => setChartAsset(null)} />

      <MasterDialog
        kind="asset"
        open={assetDialog.open}
        onOpenChange={(open) => {
          if (!open) setAssetDialog({ open: false, initial: null })
        }}
        initial={assetDialog.initial}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="ลบรายการลงทุน?"
        description={pendingDelete ? formatMoney(pendingDelete.amount, preferences) : undefined}
        confirmLabel="ลบ"
        destructive
        onConfirm={() => {
          if (pendingDelete) {
            deleteInvestmentTx(pendingDelete.id)
            toast.success('ลบรายการลงทุนแล้ว')
          }
        }}
      />
    </div>
  )
}
