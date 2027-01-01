import { useMemo } from 'react'
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { formatMoney } from '@/lib/format'
import type { Asset, Preferences } from '@/lib/types'
import type { AssetStats } from '@/lib/analytics'

const TYPE_COLORS: Record<string, string> = {
  หุ้น: '#5856d6',
  กองทุน: '#34c759',
  พันธบัตร: '#ffcc00',
  ทองคำ: '#ff9f0a',
  อสังหาริมทรัพย์: '#af52de',
  คริปโต: '#ff2d55',
  Stock: '#5856d6',
  Fund: '#34c759',
  Crypto: '#ff2d55',
}

function colorFor(asset: Asset): string {
  return TYPE_COLORS[asset.type] ?? '#8e8e93'
}

/** Bubble map: x = portfolio weight %, y = unrealised gain %, bubble size = value. */
export function PortfolioScatter({
  holdings,
  preferences,
  onSelectAsset,
}: {
  holdings: Array<{ asset: Asset; stats: AssetStats }>
  preferences: Pick<Preferences, 'currency'>
  onSelectAsset: (asset: Asset) => void
}) {
  const { points, total } = useMemo(() => {
    const sum = holdings.reduce((acc, item) => acc + item.stats.value, 0)
    return {
      total: sum,
      points: holdings
        .filter((item) => item.stats.value > 0.005)
        .map((item) => ({
          name: item.asset.name,
          asset: item.asset,
          weight: sum > 0 ? (item.stats.value / sum) * 100 : 0,
          gain: Number(item.stats.gainPercent.toFixed(2)),
          yield: Number(item.stats.dividendYield.toFixed(2)),
          value: item.stats.value,
          color: colorFor(item.asset),
        })),
    }
  }, [holdings])

  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-ios-label-tertiary">ยังไม่มีสินทรัพย์สำหรับแผนที่พอร์ต</p>
  }

  return (
    <div>
      <div className="ios-chart" style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 10, right: 16, bottom: 4, left: -8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
            <XAxis
              type="number"
              dataKey="weight"
              name="น้ำหนัก"
              unit="%"
              tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="number"
              dataKey="gain"
              name="กำไร"
              unit="%"
              tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
              axisLine={false}
              tickLine={false}
            />
            <ZAxis type="number" dataKey="value" range={[70, 420]} />
            <ReferenceLine y={0} stroke="var(--color-border)" strokeDasharray="4 4" />
            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              formatter={(value, name, item) => {
                const point = item?.payload as { name: string; weight: number; gain: number; yield: number; value: number } | undefined
                if (!point) return [String(value), String(name)]
                if (name === 'น้ำหนัก') {
                  return [
                    `${formatMoney(point.value, preferences)} • น้ำหนัก ${point.weight.toFixed(1)}% • กำไร ${point.gain >= 0 ? '+' : ''}${point.gain}% • Yield ${point.yield}%`,
                    point.name,
                  ]
                }
                return [String(value), String(name)]
              }}
              contentStyle={{
                borderRadius: 14,
                border: '1px solid var(--color-border)',
                background: 'var(--color-popover)',
                color: 'var(--color-popover-foreground)',
                fontSize: 12,
              }}
            />
            <Scatter
              data={points}
              onClick={(entry: unknown) => {
                const asset = (entry as { asset?: Asset }).asset
                if (asset) onSelectAsset(asset)
              }}
              className="cursor-pointer"
            >
              {points.map((point) => (
                <Cell key={point.asset.id} fill={point.color} fillOpacity={0.78} stroke={point.color} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-ios-label-tertiary">
        <span>แกน X = น้ำหนักในพอร์ต • แกน Y = กำไร/ขาดทุนที่ยังไม่เกิดขึ้น • ขนาดฟอง = มูลค่า</span>
        <span>มูลค่ารวม {formatMoney(total, preferences)} • คลิกฟองเพื่อเปิดกราฟราคา</span>
      </div>
    </div>
  )
}
