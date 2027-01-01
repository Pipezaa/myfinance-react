import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '@/lib/store'
import { formatCompact, formatMoney, monthLabel } from '@/lib/format'
import { ClickableLegend, useSeriesVisibility } from '@/components/charts/LegendFilter'

const EXTRA_COLORS = ['#007aff', '#af52de', '#ff9f0a', '#34c759', '#ff3b30', '#5ac8fa', '#5856d6', '#ff2d55', '#8e8e93']

/** Stacked bars of monthly expenses by top categories (last N months). */
export function CategoryStackedBars({ months = 6 }: { months?: number }) {
  const { transactions, categories, preferences } = useData()
  const { isHidden, toggle } = useSeriesVisibility()

  const { rows, keys } = useMemo(() => {
    const now = new Date()
    const monthKeys = Array.from({ length: months }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (months - 1 - index), 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    })
    const totalsByCat = new Map<string, number>()
    const perMonth = monthKeys.map(() => new Map<string, number>())
    transactions.forEach((tx) => {
      if (tx.type !== 'expense') return
      const monthIndex = monthKeys.indexOf(tx.date.slice(0, 7))
      if (monthIndex < 0) return
      const add = (categoryId: string | undefined, amount: number) => {
        if (!categoryId) return
        perMonth[monthIndex].set(categoryId, (perMonth[monthIndex].get(categoryId) ?? 0) + amount)
        totalsByCat.set(categoryId, (totalsByCat.get(categoryId) ?? 0) + amount)
      }
      if (tx.splits && tx.splits.length > 0) tx.splits.forEach((split) => add(split.categoryId, split.amount))
      else add(tx.categoryId, tx.amount)
    })
    const topCats = [...totalsByCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id]) => id)
    const series = [
      ...topCats.map((id, index) => {
        const category = categories.find((item) => item.id === id)
        return {
          id,
          name: category?.name ?? 'อื่น ๆ',
          color: category?.color || EXTRA_COLORS[index % EXTRA_COLORS.length],
          key: `c${index}`,
        }
      }),
      { id: '__other', name: 'อื่น ๆ', color: '#8e8e93', key: 'other' },
    ]
    const chartRows = monthKeys.map((monthKey, monthIndex) => {
      const row: Record<string, string | number> = { label: monthLabel(monthKey) }
      let other = 0
      perMonth[monthIndex].forEach((amount, categoryId) => {
        const found = series.find((item) => item.id === categoryId)
        if (found) row[found.key] = (Number(row[found.key]) || 0) + Math.round(amount)
        else other += amount
      })
      row.other = Math.round(other)
      return row
    })
    return { rows: chartRows, keys: series }
  }, [transactions, categories, months])

  if (!rows.some((row) => keys.some((key) => Number(row[key.key]) > 0))) {
    return <p className="py-10 text-center text-sm text-ios-label-tertiary">ยังไม่มีรายจ่ายพอสำหรับแสดงแนวโน้มตามหมวด</p>
  }

  return (
    <div className="ios-chart" style={{ height: 280 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(value) => formatCompact(Number(value), preferences)} tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
          <Tooltip
            formatter={(value, name) => [formatMoney(Number(value), preferences), keys.find((key) => key.key === name)?.name ?? String(name)]}
            contentStyle={{ borderRadius: 14, border: '1px solid var(--color-border)', background: 'var(--color-popover)', color: 'var(--color-popover-foreground)', fontSize: 12 }}
          />
           <Legend
            content={
              <ClickableLegend
                items={keys.map((key) => ({ value: key.key, label: key.name, color: key.color }))}
                isHidden={isHidden}
                onToggle={toggle}
              />
            }
            wrapperStyle={{ fontSize: 11 }}
          />
          {keys.map((key) => (
            <Bar
              key={key.key}
              dataKey={key.key}
              hide={isHidden(key.key)}
              stackId="spend"
              fill={key.color}
              maxBarSize={34}
              radius={[0, 0, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
