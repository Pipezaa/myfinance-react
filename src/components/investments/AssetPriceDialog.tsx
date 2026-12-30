import { useEffect, useMemo } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useData } from '@/lib/store'
import { assetStats } from '@/lib/analytics'
import { formatDate, formatMoney, formatPrice } from '@/lib/format'
import type { Asset, Transaction } from '@/lib/types'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { TrendingDown, TrendingUp } from 'lucide-react'

interface AssetPriceDialogProps {
  asset: Asset | null
  onClose: () => void
  onOpenTransaction?: (tx: Transaction) => void
}

export function AssetPriceDialog({ asset, onClose, onOpenTransaction }: AssetPriceDialogProps) {
  const data = useData()
  const { assetValues, investmentTransactions, transactions, preferences, refreshAssetValues } = data

  const assetId = asset?.id

  // Price history is fetched per asset on demand; pull it when the dialog opens so the
  // chart/table never lags behind the server (previously it reused the first cached copy).
  useEffect(() => {
    if (assetId) void refreshAssetValues(assetId)
  }, [assetId, refreshAssetValues])

  const stats = asset ? assetStats(data, asset) : null

  const assetTrades = useMemo(
    () =>
      asset
        ? investmentTransactions
            .filter((tx) => tx.assetId === asset.id)
            .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
        : [],
    [asset, investmentTransactions]
  )

  type TradeSortKey = 'date' | 'type' | 'units' | 'price' | 'fees' | 'amount'
  const {
    sorted: sortedTrades,
    sortKey: tradeSortKey,
    sortDir: tradeSortDir,
    toggleSort: toggleTradeSort,
  } = useTableSort(
    assetTrades,
    (tx, key: TradeSortKey) => {
      switch (key) {
        case 'date':
          return tx.date
        case 'type':
          return tx.type
        case 'units':
          return tx.units
        case 'price':
          return tx.price
        case 'fees':
          return tx.fees
        case 'amount':
          return tx.amount
      }
    },
    'date',
    'desc'
  )

  const netTradeFlow = assetTrades.reduce(
    (sum, tx) => sum + (tx.type === 'Buy' ? -tx.amount : tx.amount),
    0
  )

  const history = useMemo(() => {
    if (!asset) return []
    const values = assetValues
      .filter((item) => item.assetId === asset.id)
      .sort((a, b) => a.date.localeCompare(b.date))
    const txs = investmentTransactions
      .filter((tx) => tx.assetId === asset.id)
      .sort((a, b) => a.date.localeCompare(b.date))

    let units = 0
    let txIndex = 0
    return values.map((point) => {
      const pointTime = new Date(point.date).getTime()
      while (txIndex < txs.length && new Date(txs[txIndex].date).getTime() <= pointTime) {
        const tx = txs[txIndex]
        if (tx.type === 'Buy') units += tx.units
        else if (tx.type === 'Sell') units -= tx.units
        txIndex += 1
      }
      const unitCount = Math.max(0, units)
      return {
        date: point.date,
        label: formatDate(point.date, { dateFormat: 'DD/MM/YYYY' }).slice(0, 5),
        price: point.value,
        units: unitCount,
        marketValue: unitCount * point.value,
      }
    })
  }, [asset, assetValues, investmentTransactions])

  const historyRows = useMemo(
    () =>
      history.map((row, index) => ({
        ...row,
        prevPrice: index > 0 ? history[index - 1]?.price : undefined,
      })),
    [history]
  )

  type HistorySortKey = 'date' | 'price' | 'units' | 'marketValue'
  const {
    sorted: sortedHistory,
    sortKey: historySortKey,
    sortDir: historySortDir,
    toggleSort: toggleHistorySort,
  } = useTableSort(
    historyRows,
    (row, key: HistorySortKey) => {
      switch (key) {
        case 'date':
          return row.date
        case 'price':
          return row.price
        case 'units':
          return row.units
        case 'marketValue':
          return row.marketValue
      }
    },
    'date',
    'desc'
  )

  return (
    <Dialog open={Boolean(asset)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <EntityAvatar
              image={asset?.image}
              fallback="📈"
              color="#5856d6"
              size="lg"
              shape="rounded"
              alt={asset?.name}
            />
            <div className="min-w-0">
              <DialogTitle className="truncate">{asset?.name}</DialogTitle>
              <DialogDescription>
                กราฟราคาย้อนหลัง • {asset?.type}
                {asset?.symbol ? ` • ${asset.symbol}` : ''}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {stats && (
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
              <p className="text-ios-label-tertiary">ราคาต่อหน่วย</p>
              <p className="mt-0.5 text-base font-bold text-ios-label-primary">
                {formatPrice(stats.price, preferences)}
              </p>
            </div>
            <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
              <p className="text-ios-label-tertiary">จำนวนหน่วย</p>
              <p className="mt-0.5 text-base font-bold text-ios-label-primary">
                {stats.units.toLocaleString('en-US', { maximumFractionDigits: 4 })}
              </p>
              <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
                ต้นทุนเฉลี่ย {formatPrice(stats.avgCost, preferences)}
              </p>
            </div>
            <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
              <p className="text-ios-label-tertiary">มูลค่าตลาดรวม</p>
              <p className="mt-0.5 text-base font-bold text-ios-label-primary">
                {formatMoney(stats.value, preferences)}
              </p>
              <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
                ต้นทุนรวม {formatMoney(stats.invested, preferences)}
              </p>
            </div>
            <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
              <p className="text-ios-label-tertiary">กำไร/ขาดทุน (ยังไม่เกิด)</p>
              <p
                className={cn(
                  'mt-0.5 text-base font-bold',
                  stats.gain >= 0 ? 'text-ios-green' : 'text-ios-red'
                )}
              >
                {stats.gain >= 0 ? '+' : '-'}
                {formatMoney(Math.abs(stats.gain), preferences)} ({stats.gainPercent >= 0 ? '+' : ''}
                {stats.gainPercent.toFixed(1)}%)
              </p>
              <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
                ปันผล TTM {formatMoney(stats.ttmDividends, preferences)} ({stats.dividendYield.toFixed(2)}%)
              </p>
            </div>
          </div>
        )}

        {/* Trade history (investment transactions for this asset) */}
        <div className="ios-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-ios-gray-5 px-3 py-2 dark:border-gray-800">
            <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
              ประวัติการซื้อขาย / เงินปันผล ({assetTrades.length} รายการ)
            </p>
            {assetTrades.length > 0 && (
              <p className="text-[11px] text-ios-label-tertiary">
                ยอดรวมสุทธิ:{' '}
                <span className={cn('font-semibold', netTradeFlow >= 0 ? 'text-ios-green' : 'text-ios-red')}>
                  {formatMoney(netTradeFlow, preferences)}
                </span>
              </p>
            )}
          </div>
          {assetTrades.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-ios-label-tertiary">ยังไม่มีรายการซื้อขาย</p>
          ) : (
            <div className="max-h-60 overflow-auto">
              <table className="w-full min-w-[640px]">
                <thead className="sticky top-0 bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="วันที่" columnKey="date" sortKey={tradeSortKey} sortDir={tradeSortDir} onSort={toggleTradeSort} className="text-[11px]" />
                    <SortableTh label="ประเภท" columnKey="type" sortKey={tradeSortKey} sortDir={tradeSortDir} onSort={toggleTradeSort} className="text-[11px]" />
                    <SortableTh label="หน่วย" columnKey="units" sortKey={tradeSortKey} sortDir={tradeSortDir} onSort={toggleTradeSort} align="right" className="text-[11px]" />
                    <SortableTh label="@ หน่วย" columnKey="price" sortKey={tradeSortKey} sortDir={tradeSortDir} onSort={toggleTradeSort} align="right" className="text-[11px]" />
                    <SortableTh label="ค่าธรรมเนียม" columnKey="fees" sortKey={tradeSortKey} sortDir={tradeSortDir} onSort={toggleTradeSort} align="right" className="text-[11px]" />
                    <SortableTh label="ยอดรวม" columnKey="amount" sortKey={tradeSortKey} sortDir={tradeSortDir} onSort={toggleTradeSort} align="right" className="text-[11px]" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {sortedTrades.map((tx) => {
                    const linked = transactions.find((item) => item.id === tx.linkedTxId)
                    return (
                      <tr
                        key={tx.id}
                        onClick={linked && onOpenTransaction ? () => onOpenTransaction(linked) : undefined}
                        className={cn(
                          'text-xs',
                          linked && onOpenTransaction
                            ? 'cursor-pointer hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
                            : undefined
                        )}
                      >
                        <td className="whitespace-nowrap px-3 py-2 text-ios-label-secondary">
                          {formatDate(tx.date, preferences)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-medium',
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
                        <td className="px-3 py-2 text-right text-ios-label-secondary">
                          {tx.units ? tx.units.toLocaleString('en-US', { maximumFractionDigits: 8 }) : '-'}
                        </td>
                        <td className="px-3 py-2 text-right text-ios-label-secondary">
                          {tx.price ? formatPrice(tx.price, preferences) : '-'}
                        </td>
                        <td className="px-3 py-2 text-right text-ios-label-secondary">
                          {formatMoney(tx.fees, preferences)}
                        </td>
                        <td
                          className={cn(
                            'px-3 py-2 text-right font-semibold',
                            tx.type === 'Buy' ? 'text-ios-red' : 'text-ios-green'
                          )}
                        >
                          {tx.type === 'Buy' ? '-' : '+'}
                          {formatMoney(tx.amount, preferences)}
                          {tx.type === 'Sell' && tx.realizedGainLoss !== undefined && (
                            <span
                              className={cn(
                                'ml-1 text-[10px] font-medium',
                                tx.realizedGainLoss >= 0 ? 'text-ios-green' : 'text-ios-red'
                              )}
                            >
                              (P/L {tx.realizedGainLoss >= 0 ? '+' : '-'}
                              {formatMoney(Math.abs(tx.realizedGainLoss), preferences)})
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <div className="flex h-56 items-center justify-center rounded-ios bg-ios-bg-secondary text-sm text-ios-label-tertiary dark:bg-gray-900">
            ยังไม่มีประวัติราคา — กด "อัปเดตมูลค่า" เพื่อบันทึกราคาต่อหน่วย
          </div>
        ) : (
          <div className="ios-card p-3">
            <div className="ios-chart h-64 w-full">
              <ResponsiveContainer
                key={`${history.length}-${history[0]?.date ?? ''}-${history[history.length - 1]?.date ?? ''}`}
                width="100%"
                height="100%"
              >
                <LineChart data={history} margin={{ top: 8, right: 4, bottom: 0, left: -8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--color-ios-label-tertiary)' }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={16}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    width={60}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `${(Number(value) / 1000).toFixed(0)}k`}
                    width={40}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      name === 'price'
                        ? formatPrice(Number(value), preferences)
                        : formatMoney(Number(value), preferences),
                      name === 'price' ? 'ราคาต่อหน่วย' : 'มูลค่าตลาดรวม',
                    ]}
                    contentStyle={{
                      borderRadius: 14,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-popover)',
                      color: 'var(--color-popover-foreground)',
                      fontSize: 12,
                    }}
                  />
                  <Legend
                    formatter={(value) => (value === 'price' ? 'ราคาต่อหน่วย' : 'มูลค่าตลาดรวม')}
                    wrapperStyle={{ fontSize: 12 }}
                  />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="price"
                    stroke="var(--color-ios-green)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={history.length <= 180}
                    animationDuration={800}
                    animationEasing="ease-out"
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="marketValue"
                    stroke="var(--color-ios-blue)"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={false}
                    isAnimationActive={history.length <= 180}
                    animationDuration={800}
                    animationEasing="ease-out"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {history.length > 0 && (
          <div className="ios-card overflow-hidden">
            <div className="border-b border-ios-gray-5 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary dark:border-gray-800">
              ประวัติราคา
            </div>
            <div className="max-h-56 overflow-y-auto">
              <table className="w-full min-w-[420px]">
                <thead className="sticky top-0 bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="วันที่" columnKey="date" sortKey={historySortKey} sortDir={historySortDir} onSort={toggleHistorySort} />
                    <SortableTh label="ราคา/หน่วย" columnKey="price" sortKey={historySortKey} sortDir={historySortDir} onSort={toggleHistorySort} align="right" />
                    <SortableTh label="หน่วย" columnKey="units" sortKey={historySortKey} sortDir={historySortDir} onSort={toggleHistorySort} align="right" />
                    <SortableTh label="มูลค่าตลาด" columnKey="marketValue" sortKey={historySortKey} sortDir={historySortDir} onSort={toggleHistorySort} align="right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {sortedHistory.map((row) => {
                    const prev = row.prevPrice
                    const up = prev !== undefined ? row.price >= prev : true
                    return (
                      <tr key={row.date}>
                        <td className="px-3 py-2 text-xs text-ios-label-secondary">
                          {formatDate(row.date, preferences)}
                        </td>
                        <td className="px-3 py-2 text-right text-xs font-medium text-ios-label-primary">
                          <span className="inline-flex items-center gap-1">
                            {formatPrice(row.price, preferences)}
                            {prev !== undefined &&
                              (up ? (
                                <TrendingUp className="h-3 w-3 text-ios-green" />
                              ) : (
                                <TrendingDown className="h-3 w-3 text-ios-red" />
                              ))}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                          {row.units.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                        </td>
                        <td className="px-3 py-2 text-right text-xs font-semibold text-ios-label-primary">
                          {formatMoney(row.marketValue, preferences)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
