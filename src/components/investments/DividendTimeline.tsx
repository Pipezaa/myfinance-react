import { useMemo } from 'react'
import { useData } from '@/lib/store'
import { formatMoney, monthLabel } from '@/lib/format'

/** 12-month dividend bars + recent dividend entries (optionally filtered to assetIds). */
export function DividendTimeline({ assetIds }: { assetIds?: string[] }) {
  const { investmentTransactions, assets, preferences } = useData()

  const { bars, total, recent } = useMemo(() => {
    const now = new Date()
    const months = Array.from({ length: 12 }, (_, index) => {
      const offset = 11 - index
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    })
    const totals = new Map(months.map((month) => [month, 0]))
    const allowed = assetIds ? new Set(assetIds) : null
    const entries = investmentTransactions
      .filter(
        (tx) =>
          tx.type === 'Dividend' &&
          totals.has(tx.date.slice(0, 7)) &&
          (!allowed || allowed.has(tx.assetId))
      )
      .map((tx) => ({
        id: tx.id,
        date: tx.date.slice(0, 10),
        amount: tx.amount,
        name: assets.find((asset) => asset.id === tx.assetId)?.name ?? 'ไม่ระบุ',
      }))
    entries.forEach((entry) => {
      const month = entry.date.slice(0, 7)
      totals.set(month, (totals.get(month) ?? 0) + entry.amount)
    })
    const chartBars = months.map((month) => ({ month, label: monthLabel(month), amount: totals.get(month) ?? 0 }))
    return {
      bars: chartBars,
      total: entries.reduce((sum, entry) => sum + entry.amount, 0),
      recent: entries.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4),
    }
  }, [investmentTransactions, assets, assetIds])

  const max = Math.max(1, ...bars.map((bar) => bar.amount))

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ios-label-primary">ปันผลรายเดือน (12 เดือน)</h3>
        <span className="text-xs font-semibold text-ios-green">รวม {formatMoney(total, preferences)}</span>
      </div>
      <div className="flex h-28 items-end gap-1.5">
        {bars.map((bar) => (
          <div key={bar.month} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${bar.label}: ${formatMoney(bar.amount, preferences)}`}>
            <span className="text-[9px] font-medium text-ios-label-tertiary opacity-0 transition-opacity group-hover:opacity-100">
              {bar.amount > 0 ? formatMoney(bar.amount, preferences) : ''}
            </span>
            <div
              className="w-full rounded-t-md bg-ios-green/80 transition-[height] group-hover:bg-ios-green"
              style={{ height: `${Math.max(bar.amount > 0 ? 6 : 2, (bar.amount / max) * 100)}%`, opacity: bar.amount > 0 ? 1 : 0.25 }}
            />
            <span className="truncate text-[8px] text-ios-label-tertiary">{bar.label.split(' ')[0]}</span>
          </div>
        ))}
      </div>
      {recent.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-ios-gray-5 pt-2 dark:border-gray-800">
          {recent.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate text-ios-label-secondary">{entry.name} <span className="text-ios-label-tertiary">• {entry.date.split('-').reverse().join('/')}</span></span>
              <span className="shrink-0 font-semibold text-ios-green">+{formatMoney(entry.amount, preferences)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
