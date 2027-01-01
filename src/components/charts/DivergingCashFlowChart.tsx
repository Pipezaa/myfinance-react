import { useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '@/lib/store'
import { buildCashFlowForecast } from '@/lib/forecast'
import { monthlyTotals } from '@/lib/analytics'
import { formatCompact, formatMoney } from '@/lib/format'
import { ClickableLegend, useSeriesVisibility } from '@/components/charts/LegendFilter'

/** Diverging monthly bars: income above zero, expense below, net line + free-cash summary. */
export function DivergingCashFlowChart({ months = 12 }: { months?: number }) {
  const data = useData()
  const { transactions, preferences } = data
  const { isHidden, toggle } = useSeriesVisibility()

  const rows = useMemo(
    () =>
      monthlyTotals(transactions, months, new Date()).map((row) => ({
        label: row.label,
        income: Math.round(row.income),
        expense: -Math.round(row.expense),
        net: Math.round(row.income - row.expense),
      })),
    [transactions, months]
  )

  const forecast = useMemo(() => buildCashFlowForecast(data, 30), [data])
  const freeCash = forecast.startingCash - forecast.committedTotal

  return (
    <div className="ios-card p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ios-label-primary">กระแสเงินสดรายเดือน (แท่งขึ้น–ลง)</h3>
        <p className="text-[11px] text-ios-label-tertiary">รายรับแท่งขึ้น • รายจ่ายแท่งลง • เส้นน้ำเงิน = สุทธิ</p>
      </div>
      <div className="ios-chart" style={{ height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} stackOffset="sign">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={(value) => formatCompact(Number(value), preferences)} tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
            <Tooltip
              formatter={(value, name) => [
                formatMoney(Math.abs(Number(value)), preferences),
                name === 'income' ? 'รายรับ' : name === 'expense' ? 'รายจ่าย' : 'สุทธิ',
              ]}
              contentStyle={{ borderRadius: 14, border: '1px solid var(--color-border)', background: 'var(--color-popover)', color: 'var(--color-popover-foreground)', fontSize: 12 }}
            />
             <Legend
              content={
                <ClickableLegend
                  items={[
                    { value: 'income', label: 'รายรับ', color: 'var(--color-ios-green)' },
                    { value: 'expense', label: 'รายจ่าย', color: 'var(--color-ios-red)' },
                    { value: 'net', label: 'สุทธิ', color: 'var(--color-ios-blue)', type: 'line' },
                  ]}
                  isHidden={isHidden}
                  onToggle={toggle}
                />
              }
              wrapperStyle={{ fontSize: 11 }}
            />
            <Bar dataKey="income" hide={isHidden('income')} stackId="flow" radius={[5, 5, 0, 0]} maxBarSize={26} fill="var(--color-ios-green)" />
            <Bar dataKey="expense" hide={isHidden('expense')} stackId="flow" radius={[0, 0, 5, 5]} maxBarSize={26} fill="var(--color-ios-red)" />
            <Line type="monotone" dataKey="net" hide={isHidden('net')} stroke="var(--color-ios-blue)" strokeWidth={2.2} dot={{ r: 2.5 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-ios bg-ios-bg-secondary px-3 py-2 dark:bg-gray-900">
          <p className="text-[10px] text-ios-label-tertiary">เงินสดตอนนี้</p>
          <p className="truncate text-sm font-bold text-ios-label-primary">{formatMoney(forecast.startingCash, preferences)}</p>
        </div>
        <div className="rounded-ios bg-ios-bg-secondary px-3 py-2 dark:bg-gray-900">
          <p className="text-[10px] text-ios-label-tertiary">ภาระที่กันไว้ 30 วัน (บัตร/หนี้)</p>
          <p className="truncate text-sm font-bold text-ios-orange">{formatMoney(forecast.committedTotal, preferences)}</p>
        </div>
        <div className="rounded-ios bg-ios-bg-secondary px-3 py-2 dark:bg-gray-900">
          <p className="text-[10px] text-ios-label-tertiary">เงินสดเหลือใช้จริงหลังกันภาระ</p>
          <p className={freeCash < 0 ? 'truncate text-sm font-bold text-ios-red' : 'truncate text-sm font-bold text-ios-green'}>
            {formatMoney(freeCash, preferences)}
          </p>
        </div>
      </div>
    </div>
  )
}
