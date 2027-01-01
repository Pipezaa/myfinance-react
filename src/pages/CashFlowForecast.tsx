import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowLeft, CalendarClock, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useData } from '@/lib/store'
import { formatCompact, formatMoney, formatShortDate } from '@/lib/format'
import { CountUp } from '@/components/common/CountUp'
import { ClickableLegend, useSeriesVisibility } from '@/components/charts/LegendFilter'
import { buildCashFlowForecast, forecastDueLabel } from '@/lib/forecast'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const HORIZONS = [30, 60, 90]

export function CashFlowForecast() {
  const data = useData()
  const { preferences } = data
  const { isHidden, toggle } = useSeriesVisibility()
  const [horizon, setHorizon] = useState(30)
  const [manual, setManual] = useState(false)
  const [incomeInput, setIncomeInput] = useState('')
  const [expenseInput, setExpenseInput] = useState('')

  // One-day forecast gives us the 90-day historical averages without extra math.
  const history = useMemo(() => buildCashFlowForecast(data, 1, {}), [data])
  const defaultIncome = String(Math.round(history.historicalIncome))
  const defaultExpense = String(Math.round(history.historicalExpense))

  const assumptions = useMemo(
    () =>
      manual
        ? {
            monthlyIncome: Math.max(0, Number(incomeInput) || 0),
            monthlyExpense: Math.max(0, Number(expenseInput) || 0),
          }
        : {},
    [manual, incomeInput, expenseInput]
  )

  const forecast = useMemo(
    () => buildCashFlowForecast(data, horizon, assumptions),
    [data, horizon, assumptions]
  )

  const chartData = forecast.points.map((point) => ({
    label: point.label,
    fullDate: point.date,
    base: point.balance,
    low: point.low,
    high: point.high,
    band: Math.max(0, point.high - point.low),
  }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-ios-blue">
            <ArrowLeft className="h-4 w-4" />
            กลับหน้าภาพรวม
          </Link>
          <h1 className="mt-1 text-xl font-bold text-ios-label-primary">พยากรณ์กระแสเงินสด</h1>
          <p className="text-xs text-ios-label-tertiary">
            ยอดที่รู้แน่นอน + ค่าเฉลี่ยการใช้จ่ายจริง เพื่อดูเงินเหลือล่วงหน้า
          </p>
        </div>
        <div className="flex rounded-full bg-ios-bg-secondary p-1 dark:bg-gray-900">
          {HORIZONS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setHorizon(value)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                horizon === value
                  ? 'bg-ios-bg-primary text-ios-label-primary shadow-sm dark:bg-gray-800'
                  : 'text-ios-label-tertiary'
              )}
            >
              {value} วัน
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="ios-card p-3">
          <p className="text-[11px] text-ios-label-tertiary">คาดการณ์คงเหลือ</p>
          <p
            className={cn(
              'mt-0.5 truncate text-lg font-bold',
              forecast.endingBalance < 0 ? 'text-ios-red' : 'text-ios-green'
            )}
          >
            <CountUp value={forecast.endingBalance} format={(next) => formatMoney(next, preferences)} />
          </p>
          <p className="mt-0.5 text-[10px] text-ios-label-tertiary">
            ช่วง {formatCompact(forecast.lowEnding, preferences)} –{' '}
            {formatCompact(forecast.highEnding, preferences)}
          </p>
        </div>
        <div className="ios-card p-3">
          <p className="text-[11px] text-ios-label-tertiary">เงินสดวันนี้</p>
          <p className="mt-0.5 truncate text-lg font-bold text-ios-label-primary">
            <CountUp value={forecast.startingCash} format={(next) => formatMoney(next, preferences)} />
          </p>
          <p className="mt-0.5 text-[10px] text-ios-label-tertiary">ไม่รวมบัตร/ลงทุน</p>
        </div>
        <div className="ios-card p-3">
          <p className="text-[11px] text-ios-label-tertiary">รายจ่ายที่รู้แน่นอน</p>
          <p className="mt-0.5 truncate text-lg font-bold text-ios-orange">
            <CountUp value={forecast.committedTotal} format={(next) => formatMoney(next, preferences)} />
          </p>
          <p className="mt-0.5 text-[10px] text-ios-label-tertiary">บัตร + หนี้ใน {horizon} วัน</p>
        </div>
        <div className="ios-card p-3">
          <p className="text-[11px] text-ios-label-tertiary">รายรับ–รายจ่าย/เดือน</p>
          <p className="mt-0.5 truncate text-sm font-bold text-ios-label-primary">
            <CountUp value={forecast.monthlyIncome} format={(next) => formatMoney(next, preferences)} /> –{' '}
            <CountUp value={forecast.monthlyExpense} format={(next) => formatMoney(next, preferences)} />
          </p>
          <p className="mt-0.5 text-[10px] text-ios-label-tertiary">ใช้ค่าเฉลี่ย 90 วัน</p>
        </div>
      </div>

      <div className="ios-card p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ios-label-primary">เส้นทางเงินสด</p>
          <div className="flex items-center gap-3 text-[10px] text-ios-label-tertiary">
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-4 rounded-full bg-ios-blue" /> คาดการณ์
            </span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-4 rounded-full bg-ios-gray-3" /> ช่วงต่ำ–สูง
            </span>
          </div>
        </div>
        <div className="ios-chart" style={{ height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <Area type="monotone" dataKey="low" stackId="band" stroke="none" fill="transparent" tooltipType="none" legendType="none" isAnimationActive={false} />
              <Area type="monotone" dataKey="band" name="band" stackId="band" hide={isHidden('band')} stroke="none" fill="var(--color-ios-blue)" fillOpacity={0.14} tooltipType="none" legendType="square" isAnimationActive={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
                axisLine={false}
                tickLine={false}
                interval={Math.max(0, Math.floor(chartData.length / 7))}
              />
              <YAxis
                tickFormatter={(value) => formatCompact(Number(value), preferences)}
                tick={{ fontSize: 11, fill: 'var(--color-ios-label-tertiary)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                labelFormatter={(label, payload) => {
                  const date = (payload?.[0]?.payload as { fullDate?: string } | undefined)?.fullDate
                  return date ? formatShortDate(date) : String(label)
                }}
                formatter={(value, name) => [
                  formatMoney(Number(value), preferences),
                  name === 'base' ? 'คาดการณ์' : name === 'low' ? 'ต่ำ' : 'สูง',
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
                content={
                  <ClickableLegend
                    items={[
                      { value: 'base', label: 'คาดการณ์', color: 'var(--color-ios-blue)', type: 'line' },
                      { value: 'band', label: 'ช่วงคาดการณ์ (±)', color: 'var(--color-ios-blue)' },
                    ]}
                    isHidden={isHidden}
                    onToggle={toggle}
                  />
                }
                wrapperStyle={{ fontSize: 12 }}
              />
              <Line
                type="monotone"
                dataKey="base"
                name="base"
                hide={isHidden('base')}
                stroke="var(--color-ios-blue)"
                strokeWidth={2.5}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="ios-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
              <Wallet className="h-4 w-4 text-ios-blue" />
              สมมติฐานรายรับ–รายจ่าย
            </p>
            <div className="flex rounded-full bg-ios-bg-secondary p-0.5 dark:bg-gray-900">
              <button
                type="button"
                onClick={() => setManual(false)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  !manual
                    ? 'bg-ios-bg-primary text-ios-label-primary shadow-sm dark:bg-gray-800'
                    : 'text-ios-label-tertiary'
                )}
              >
                อัตโนมัติ
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!manual) {
                    setIncomeInput(defaultIncome)
                    setExpenseInput(defaultExpense)
                    setManual(true)
                  }
                }}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  manual
                    ? 'bg-ios-bg-primary text-ios-label-primary shadow-sm dark:bg-gray-800'
                    : 'text-ios-label-tertiary'
                )}
              >
                กำหนดเอง
              </button>
            </div>
          </div>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>รายรับต่อเดือน</Label>
              <Input
                inputMode="decimal"
                value={manual ? incomeInput : defaultIncome}
                readOnly={!manual}
                onChange={(event) => setIncomeInput(event.target.value.replace(/[^0-9.]/g, ''))}
                className={cn(!manual && 'opacity-70')}
              />
              <p className="text-[10px] text-ios-label-tertiary">
                ค่าเฉลี่ยย้อนหลัง 90 วัน {formatMoney(history.historicalIncome, preferences)}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>รายจ่ายต่อเดือน</Label>
              <Input
                inputMode="decimal"
                value={manual ? expenseInput : defaultExpense}
                readOnly={!manual}
                onChange={(event) => setExpenseInput(event.target.value.replace(/[^0-9.]/g, ''))}
                className={cn(!manual && 'opacity-70')}
              />
              <p className="text-[10px] text-ios-label-tertiary">
                ค่าเฉลี่ยย้อนหลัง 90 วัน {formatMoney(history.historicalExpense, preferences)}
              </p>
            </div>
          </div>
        </div>

        <div className="ios-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-ios-gray-5 px-3 py-2.5 dark:border-gray-800">
            <p className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
              <CalendarClock className="h-4 w-4 text-ios-orange" />
              รายการที่รู้แน่นอน
            </p>
            <span className="text-xs text-ios-label-tertiary">
              {formatMoney(forecast.committedTotal, preferences)}
            </span>
          </div>
          {forecast.committed.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-ios-label-tertiary">
              ไม่มีบัตรหรือหนี้ครบกำหนดในช่วงนี้
            </p>
          ) : (
            <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
              {forecast.committed.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ios-label-primary">{item.name}</p>
                    <p className="text-[10px] text-ios-label-tertiary">
                      {formatShortDate(item.date)} • {forecastDueLabel(item.date)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-ios-red">
                    -{formatMoney(item.amount, preferences)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="ios-card p-3 text-[11px] leading-relaxed text-ios-label-tertiary">
        <p className="mb-1 flex items-center gap-1 font-semibold text-ios-label-secondary">
          {forecast.endingBalance < 0 ? (
            <TrendingDown className="h-3.5 w-3.5 text-ios-red" />
          ) : (
            <TrendingUp className="h-3.5 w-3.5 text-ios-green" />
          )}
          วิธีคำนวณ
        </p>
        เงินสดวันนี้ + ค่าเฉลี่ยรายรับ/รายจ่ายจาก 90 วัน − ยอดบัตรและหนี้ที่ครบกำหนด
        ช่วงต่ำ–สูงคำนวณจากรายรับ −15% และรายจ่าย +15% (และกลับกันในกรณีสูง)
        ยังไม่รวมรายการประจำที่ยังไม่ได้บันทึกเป็นรายการจริง
      </div>
    </div>
  )
}
