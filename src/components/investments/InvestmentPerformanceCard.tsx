import { useMemo } from 'react'
import { useData } from '@/lib/store'
import { formatMoney } from '@/lib/format'
import type { Asset } from '@/lib/types'
import type { AssetStats } from '@/lib/analytics'

function realizedGainForAsset(
  txs: Array<{ date: string; type: string; units: number; price: number; fees: number; amount: number; realizedGainLoss?: number }>
): number {
  let units = 0
  let cost = 0
  let realized = 0
  ;[...txs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((tx) => {
      if (tx.type === 'Buy') {
        const buyCost = tx.amount > 0 ? tx.amount : tx.units * tx.price + tx.fees
        units += tx.units
        cost += buyCost
      } else if (tx.type === 'Sell') {
        const avg = units > 0 ? cost / units : 0
        const proceeds = tx.units * tx.price - tx.fees
        realized += typeof tx.realizedGainLoss === 'number' ? tx.realizedGainLoss : proceeds - avg * tx.units
        cost -= avg * tx.units
        units -= tx.units
        if (units <= 0.00000001) {
          units = 0
          cost = 0
        }
      }
    })
  return realized
}

/** Compact investment performance summary: unrealised, realised, dividends, concentration.
 * Receives the already type-filtered holdings so KPIs follow the page filter. */
export function InvestmentPerformanceCard({
  holdings,
}: {
  holdings: Array<{ asset: Asset; stats: AssetStats }>
}) {
  const { investmentTransactions, preferences } = useData()

  const report = useMemo(() => {
    const totalValue = holdings.reduce((sum, item) => sum + item.stats.value, 0)
    const totalCost = holdings.reduce((sum, item) => sum + item.stats.invested, 0)
    const unrealized = totalValue - totalCost
    const unrealizedPercent = totalCost > 0 ? (unrealized / totalCost) * 100 : 0
    const dividends = holdings.reduce((sum, item) => sum + item.stats.ttmDividends, 0)
    const realized = holdings.reduce(
      (sum, item) =>
        sum + realizedGainForAsset(investmentTransactions.filter((tx) => tx.assetId === item.asset.id)),
      0
    )
    const top = [...holdings].sort((a, b) => b.stats.value - a.stats.value)[0]
    const concentration = top && totalValue > 0 ? (top.stats.value / totalValue) * 100 : 0
    return {
      unrealized,
      unrealizedPercent,
      dividends,
      realized,
      concentration,
      topName: top?.asset.name ?? '—',
      totalValue,
    }
  }, [holdings, investmentTransactions])

  const tiles = [
    {
      label: 'กำไร/ขาดทุนที่ยังไม่เกิด',
      value: formatMoney(report.unrealized, preferences, { sign: true }),
      hint: `${report.unrealizedPercent >= 0 ? '+' : ''}${report.unrealizedPercent.toFixed(2)}% ของต้นทุน`,
      tone: report.unrealized >= 0 ? 'text-ios-green' : 'text-ios-red',
    },
    {
      label: 'กำไรที่รับรู้แล้ว (จากการขาย)',
      value: formatMoney(report.realized, preferences, { sign: true }),
      hint: 'จากประวัติการขายสะสม',
      tone: report.realized >= 0 ? 'text-ios-green' : 'text-ios-red',
    },
    {
      label: 'ปันผลรับ (TTM)',
      value: formatMoney(report.dividends, preferences),
      hint: report.totalValue > 0 ? `Yield ${((report.dividends / report.totalValue) * 100).toFixed(2)}%` : 'Yield —',
      tone: 'text-ios-green',
    },
    {
      label: 'ความกระจุกตัวสูงสุด',
      value: `${report.concentration.toFixed(1)}%`,
      hint: `สินทรัพย์ใหญ่สุด: ${report.topName}`,
      tone: report.concentration > 50 ? 'text-ios-orange' : 'text-ios-blue',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="ios-card p-3">
          <p className="text-[11px] font-medium text-ios-label-tertiary">{tile.label}</p>
          <p className={`mt-0.5 truncate text-base font-bold ${tile.tone}`}>{tile.value}</p>
          <p className="mt-0.5 truncate text-[10px] text-ios-label-tertiary">{tile.hint}</p>
        </div>
      ))}
    </div>
  )
}
