import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCompact, formatMoney } from '@/lib/format'
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion'
import type { Preferences } from '@/lib/types'

export interface TrendPoint {
  key?: string
  label: string
  income: number
  expense: number
  startKey?: string
  endKey?: string
  fullLabel?: string
}

interface TrendChartProps {
  data: TrendPoint[]
  preferences: Pick<Preferences, 'currency'>
  height?: number
  onSelect?: (key: string, point: TrendPoint) => void
}

export function TrendChart({
  data,
  preferences,
  height = 280,
  onSelect,
}: TrendChartProps) {
  const reduceMotion = usePrefersReducedMotion()

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-ios bg-ios-bg-secondary text-sm text-ios-label-tertiary dark:bg-gray-900"
        style={{ height }}
      >
        ยังไม่มีข้อมูลสำหรับแสดงกราฟ
      </div>
    )
  }

  // Remount when the bucket count/range changes so Recharts recalculates its scale.
  const containerKey = `${data.length}-${data[0]?.key ?? ''}-${data[data.length - 1]?.key ?? ''}`

  return (
    <div className="ios-chart w-full" style={{ height }}>
      <ResponsiveContainer key={containerKey} width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--color-ios-label-tertiary)' }}
            axisLine={false}
            tickLine={false}
            interval={data.length > 20 ? 'preserveStartEnd' : 0}
            minTickGap={6}
          />
            <YAxis
              tickFormatter={(value) => formatCompact(Number(value), preferences)}
              tick={{ fontSize: 11, fill: 'var(--color-ios-label-tertiary)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              labelFormatter={(label, payload) => {
                const point = payload?.[0]?.payload as TrendPoint | undefined
                return point?.fullLabel ?? String(label)
              }}
              formatter={(value, name) => [
                formatMoney(Number(value), preferences),
                name === 'income' ? 'รายรับ' : 'รายจ่าย',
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
              formatter={(value) => (value === 'income' ? 'รายรับ' : 'รายจ่าย')}
              wrapperStyle={{ fontSize: 12 }}
            />
            <Bar
              dataKey="income"
              fill="var(--color-ios-green)"
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
              isAnimationActive={!reduceMotion}
              animationBegin={0}
              animationDuration={reduceMotion ? 0 : 600}
              animationEasing="ease-out"
              className={onSelect ? 'cursor-pointer' : undefined}
              onClick={(entry: unknown) => {
                const payload = (entry as { payload?: TrendPoint }).payload
                if (payload) onSelect?.(payload.key ?? payload.label, payload)
              }}
            />
            <Bar
              dataKey="expense"
              animationBegin={90}
              fill="var(--color-ios-red)"
              radius={[6, 6, 0, 0]}
              maxBarSize={36}
              isAnimationActive={!reduceMotion}
              animationDuration={reduceMotion ? 0 : 650}
              animationEasing="ease-out"
              className={onSelect ? 'cursor-pointer' : undefined}
              onClick={(entry: unknown) => {
                const payload = (entry as { payload?: TrendPoint }).payload
                if (payload) onSelect?.(payload.key ?? payload.label, payload)
              }}
            />
          </BarChart>
        </ResponsiveContainer>
    </div>
  )
}
