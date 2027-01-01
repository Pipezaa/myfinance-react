import { useMemo } from 'react'
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '@/lib/store'
import { assetValueAsOf } from '@/lib/analytics'
import { formatCompact, formatMoney, monthLabel } from '@/lib/format'
import type { Asset } from '@/lib/types'
import type { AssetStats } from '@/lib/analytics'
import { ClickableLegend, useSeriesVisibility } from '@/components/charts/LegendFilter'

const PALETTE = ['#5856d6', '#34c759', '#ff9f0a', '#af52de', '#007aff', '#8e8e93']

/** Stacked area of monthly portfolio valuation by asset (top 5 + other). */
export function PortfolioGrowthChart({
  holdings,
  months = 8,
}: {
  holdings: Array<{ asset: Asset; stats: AssetStats }>
  months?: number
}) {
  const data = useData()
  const { preferences } = data
  const { isHidden, toggle } = useSeriesVisibility()

  const { rows, series } = useMemo(() => {
    const sorted = [...holdings].filter((item) => item.stats.value > 0.005).sort((a, b) => b.stats.value - a.stats.value)
    if (sorted.length === 0) return { rows: [], series: [] }
    const top = sorted.slice(0, 5)
    const rest = sorted.slice(5)
    const now = new Date()
    const monthDates = Array.from({ length: months }, (_, index) => {
      const offset = months - 1 - index
      const date = new Date(now.getFullYear(), now.getMonth() - offset + 1, 0, 23, 59, 59)
      return {
        label: monthLabel(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`),
        date,
      }
    })
    const seriesDefs = [
      ...top.map((item, index) => ({ key: `a${index}`, name: item.asset.name, color: PALETTE[index % PALETTE.length] })),
      ...(rest.length > 0 ? [{ key: 'other', name: 'อื่น ๆ', color: '#8e8e93' }] : []),
    ]
    const chartRows = monthDates.map(({ label, date }) => {
      const row: Record<string, string | number> = { label }
      top.forEach((item, index) => {
        row[`a${index}`] = Math.round(assetValueAsOf(data, item.asset, date))
      })
      if (rest.length > 0) {
        row.other = Math.round(rest.reduce((sum, item) => sum + assetValueAsOf(data, item.asset, date), 0))
      }
      return row
    })
    return { rows: chartRows, series: seriesDefs }
  }, [holdings, months, data])

  const hasValue = rows.some((row) => series.some((item) => Number(row[item.key]) > 0))

  return (
    <div>
      {!hasValue ? (
        <p className="py-10 text-center text-sm text-ios-label-tertiary">ยังไม่มีประวัติมูลค่าพอร์ตพอสำหรับแสดงกราฟ</p>
      ) : (
        <div className="ios-chart" style={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(value) => formatCompact(Number(value), preferences)} tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(value, name) => [formatMoney(Number(value), preferences), series.find((item) => item.key === name)?.name ?? String(name)]}
                contentStyle={{ borderRadius: 14, border: '1px solid var(--color-border)', background: 'var(--color-popover)', color: 'var(--color-popover-foreground)', fontSize: 12 }}
              />
               <Legend
                content={
                  <ClickableLegend
                    items={series.map((item) => ({ value: item.key, label: item.name, color: item.color }))}
                    isHidden={isHidden}
                    onToggle={toggle}
                  />
                }
                wrapperStyle={{ fontSize: 11 }}
              />
              {series.map((item) => (
                <Area
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  hide={isHidden(item.key)}
                  stackId="portfolio"
                  stroke={item.color}
                  fill={item.color}
                  fillOpacity={0.28}
                  strokeWidth={1.8}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-2 text-[10px] text-ios-label-tertiary">
        คำนวณจากหน่วยลงทุน ณ สิ้นเดือน × ราคาล่าสุดที่บันทึกไว้ ณ เดือนนั้น (สินทรัพย์ 5 อันดับแรก + อื่น ๆ)
      </p>
    </div>
  )
}
