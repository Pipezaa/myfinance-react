import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
import { ArrowLeft, TrendingDown } from 'lucide-react'
import { useData } from '@/lib/store'
import { formatCompact, formatMoney, formatShortDate } from '@/lib/format'
import {
  formatMonths,
  roundMoney,
  simulatePayoff,
  simulateDebtStrategy,
  type PayoffResult,
} from '@/lib/liabilityMath'
import { Button } from '@/components/ui/button'
import { ClickableLegend, useSeriesVisibility } from '@/components/charts/LegendFilter'
import { MilestoneStepper } from '@/components/common/MilestoneStepper'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

const QUICK_EXTRAS = [0, 500, 1000, 2000, 5000]

export function LiabilityPayoff() {
  const { liabilities, preferences } = useData()
  const { isHidden, toggle } = useSeriesVisibility()
  const active = useMemo(
    () =>
      liabilities
        .filter((item) => item.status === 'Active' && item.remaining > 0.005)
        .sort((a, b) => b.remaining - a.remaining),
    [liabilities]
  )

  const [liabilityId, setLiabilityId] = useState(() => active[0]?.id ?? '')
  const [extraMonthly, setExtraMonthly] = useState('1000')
  const [lumpSum, setLumpSum] = useState('')
  const liability = active.find((item) => item.id === liabilityId) ?? active[0]

  const extra = Math.max(0, Number(extraMonthly) || 0)
  const lump = Math.max(0, Number(lumpSum) || 0)

  const base = useMemo<PayoffResult | null>(() => {
    if (!liability) return null
    return simulatePayoff({
      balance: liability.remaining,
      annualRate: liability.rate,
      monthlyPayment: liability.monthly,
    })
  }, [liability])

  const custom = useMemo<PayoffResult | null>(() => {
    if (!liability) return null
    return simulatePayoff({
      balance: liability.remaining,
      annualRate: liability.rate,
      monthlyPayment: liability.monthly,
      extraMonthly: extra,
      lumpSum: lump,
    })
  }, [liability, extra, lump])

  const scenarios = useMemo(() => {
    if (!liability) return []
    return QUICK_EXTRAS.map((value) => ({
      label: value === 0 ? 'แผนปกติ' : `โปะเพิ่ม ${formatMoney(value, preferences)}/เดือน`,
      extra: value,
      result: simulatePayoff({
        balance: liability.remaining,
        annualRate: liability.rate,
        monthlyPayment: liability.monthly,
        extraMonthly: value,
      }),
    }))
  }, [liability, preferences])

  const chartData = useMemo(() => {
    if (!base || !custom) return []
    const maxMonths = Math.min(600, Math.max(base.months, custom.months))
    return Array.from({ length: maxMonths + 1 }, (_, month) => ({
      month,
      label: month % 6 === 0 ? `${month}` : '',
      base: base.schedule[month]?.balance ?? 0,
      custom: custom.schedule[month]?.balance ?? 0,
    }))
  }, [base, custom])

  const paidPercent =
    liability.principal > 0
      ? Math.max(0, Math.min(100, ((liability.principal - liability.remaining) / liability.principal) * 100))
      : 0

  const strategyResults = useMemo(() => {
    const debts = active.map((item) => ({
      id: item.id,
      name: item.name,
      balance: item.remaining,
      annualRate: item.rate,
      minPayment: item.monthly,
    }))
    return {
      avalanche: simulateDebtStrategy(debts, extra, 'avalanche'),
      snowball: simulateDebtStrategy(debts, extra, 'snowball'),
    }
  }, [active, extra])

  const interestSaved =
    base && custom && base.ok && custom.ok ? roundMoney(base.totalInterest - custom.totalInterest) : 0
  const monthsSaved = base && custom && base.ok && custom.ok ? base.months - custom.months : 0

  if (!liability) {
    return (
      <div className="space-y-4">
        <Link to="/liabilities" className="inline-flex items-center gap-1 text-sm text-ios-blue">
          <ArrowLeft className="h-4 w-4" />
          กลับหน้าหนี้สิน
        </Link>
        <div className="ios-card p-8 text-center text-sm text-ios-label-tertiary">
          ยังไม่มีหนี้ที่ต้องชำระ — เพิ่มหนี้สินก่อนใช้เครื่องจำลอง
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link to="/liabilities" className="inline-flex items-center gap-1 text-sm text-ios-blue">
            <ArrowLeft className="h-4 w-4" />
            กลับหน้าหนี้สิน
          </Link>
          <h1 className="mt-1 text-xl font-bold text-ios-label-primary">จำลองการโปะหนี้</h1>
          <p className="text-xs text-ios-label-tertiary">
            เปรียบเทียบแผนปกติกับการจ่ายเพิ่ม — ดอกเบี้ยคงที่ คำนวณแบบลดต้นลดดอก
          </p>
        </div>
      </div>

      <div className="ios-card space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>หนี้ที่ต้องการจำลอง</Label>
            <Select value={liability.id} onValueChange={setLiabilityId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {active.map((item) => (
                  <SelectItem key={item.id} value={item.id} textValue={item.name}>
                    <span className="flex items-center gap-2">
                      <span className="truncate">{item.name}</span>
                      <span className="shrink-0 text-[11px] text-ios-label-tertiary">
                        {formatMoney(item.remaining, preferences)}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>โปะเพิ่มต่อเดือน</Label>
            <Input
              inputMode="decimal"
              value={extraMonthly}
              onChange={(event) => setExtraMonthly(event.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="0"
            />
          </div>
          <div className="space-y-1.5">
            <Label>โปะก้อนเดียวตอนนี้</Label>
            <Input
              inputMode="decimal"
              value={lumpSum}
              onChange={(event) => setLumpSum(event.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="0"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_EXTRAS.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={extra === value ? 'default' : 'outline'}
              onClick={() => setExtraMonthly(String(value))}
            >
              {value === 0 ? 'ไม่โปะ' : `+${formatMoney(value, preferences)}`}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs text-ios-label-tertiary sm:grid-cols-4">
          <span>คงเหลือ {formatMoney(liability.remaining, preferences)}</span>
          <span>ดอกเบี้ย {liability.rate}%/ปี</span>
          <span>งวดปกติ {formatMoney(liability.monthly, preferences)}</span>
          <span>เริ่ม {liability.startDate ? formatShortDate(liability.startDate) : '—'}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          {
            label: 'ดอกเบี้ยแผนปกติ',
            value: formatMoney(base?.totalInterest ?? 0, preferences),
            tone: 'text-ios-red',
          },
          {
            label: 'ดอกเบี้ยเมื่อโปะ',
            value: formatMoney(custom?.totalInterest ?? 0, preferences),
            tone: 'text-ios-orange',
          },
          {
            label: 'ประหยัดดอกเบี้ย',
            value: formatMoney(Math.max(0, interestSaved), preferences),
            tone: 'text-ios-green',
          },
          {
            label: 'หมดหนี้เร็วขึ้น',
            value: monthsSaved > 0 ? formatMonths(monthsSaved) : '—',
            tone: 'text-ios-blue',
          },
        ].map((item) => (
          <div key={item.label} className="ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">{item.label}</p>
            <p className={cn('mt-0.5 truncate text-lg font-bold', item.tone)}>{item.value}</p>
          </div>
        ))}
      </div>

      <div className="ios-card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ios-label-primary">เส้นทางปลดหนี้</p>
          <span className="text-xs font-semibold text-ios-blue">{paidPercent.toFixed(0)}% ชำระแล้ว</span>
        </div>
        <MilestoneStepper
          progress={paidPercent / 100}
          steps={[
            { label: 'เริ่มต้น', done: true, detail: formatMoney(liability.principal, preferences) },
            { label: '25%', done: paidPercent >= 25 },
            { label: '50%', done: paidPercent >= 50 },
            { label: '75%', done: paidPercent >= 75 },
            {
              label: 'ปลดหนี้',
              done: paidPercent >= 100,
              detail: `เหลือ ${formatMoney(liability.remaining, preferences)}`,
            },
          ]}
        />
      </div>

      {active.length > 1 && (
        <div className="ios-card p-4">
          <h3 className="text-sm font-semibold text-ios-label-primary">เปรียบเทียบกลยุทธ์ปลดหนี้ทั้งพอร์ต ({active.length} รายการ)</h3>
          <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
            จ่ายขั้นต่ำทุกหนี้ แล้วโปะเพิ่ม {formatMoney(extra, preferences)}/เดือน เข้าเป้าหมายเดียว
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {([
              { key: 'avalanche' as const, label: 'Avalanche', hint: 'โปะหนี้ดอกเบี้ยสูงสุดก่อน', result: strategyResults.avalanche },
              { key: 'snowball' as const, label: 'Snowball', hint: 'โปะหนี้ยอดน้อยสุดก่อน', result: strategyResults.snowball },
            ]).map((strategy) => {
              const better =
                strategyResults.avalanche.ok &&
                strategyResults.snowball.ok &&
                strategyResults[strategy.key].months <
                  strategyResults[strategy.key === 'avalanche' ? 'snowball' : 'avalanche'].months
              return (
                <div
                  key={strategy.key}
                  className={cn(
                    'rounded-ios border p-3',
                    better ? 'border-ios-green/50 bg-ios-green/5' : 'border-ios-gray-5 dark:border-gray-800'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ios-label-primary">{strategy.label}</p>
                    {better && <span className="rounded-full bg-ios-green/15 px-2 py-0.5 text-[10px] font-semibold text-ios-green">เร็วสุด</span>}
                  </div>
                  <p className="text-[10px] text-ios-label-tertiary">{strategy.hint}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <p className="text-ios-label-tertiary">ใช้เวลา</p>
                      <p className="font-semibold text-ios-label-primary">
                        {strategy.result.ok ? formatMonths(strategy.result.months) : 'ไม่ลดต้น'}
                      </p>
                    </div>
                    <div>
                      <p className="text-ios-label-tertiary">ดอกเบี้ยรวม</p>
                      <p className="font-semibold text-ios-red">
                        {strategy.result.ok ? formatMoney(strategy.result.totalInterest, preferences) : '—'}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
          {strategyResults.avalanche.ok && strategyResults.snowball.ok && strategyResults.avalanche.totalInterest !== strategyResults.snowball.totalInterest && (
            <p className="mt-2 text-[11px] text-ios-label-secondary">
              {strategyResults.avalanche.totalInterest < strategyResults.snowball.totalInterest
                ? `Avalanche ประหยัดดอกเบี้ยกว่า ${formatMoney(strategyResults.snowball.totalInterest - strategyResults.avalanche.totalInterest, preferences)}`
                : `Snowball ประหยัดดอกเบี้ยกว่า ${formatMoney(strategyResults.avalanche.totalInterest - strategyResults.snowball.totalInterest, preferences)}`}
            </p>
          )}
        </div>
      )}

      <div className="ios-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-ios-gray-5 px-3 py-2.5 dark:border-gray-800">
          <p className="text-sm font-semibold text-ios-label-primary">เปรียบเทียบแผนการชำระ</p>
          <TrendingDown className="h-4 w-4 text-ios-green" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="bg-ios-bg-secondary dark:bg-gray-900">
              <tr>
                <th className="px-3 py-2 text-left text-[11px] text-ios-label-tertiary">แผน</th>
                <th className="px-3 py-2 text-right text-[11px] text-ios-label-tertiary">งวดที่ใช้</th>
                <th className="px-3 py-2 text-right text-[11px] text-ios-label-tertiary">ดอกเบี้ยรวม</th>
                <th className="px-3 py-2 text-right text-[11px] text-ios-label-tertiary">หมดหนี้</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
              {scenarios.map((scenario) => {
                const result = scenario.result
                const selected = scenario.extra === extra && lump === 0
                return (
                  <tr key={scenario.extra} className={cn(selected && 'bg-ios-blue/5')}>
                    <td className="px-3 py-2 text-xs font-medium text-ios-label-primary">
                      {scenario.label}
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                      {result.ok ? formatMonths(result.months) : 'ไม่ลดต้น'}
                    </td>
                    <td className="px-3 py-2 text-right text-xs font-semibold text-ios-red">
                      {result.ok ? formatMoney(result.totalInterest, preferences) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                      {result.ok && result.payoffDate
                        ? result.payoffDate.toLocaleDateString('th-TH', {
                            month: 'short',
                            year: '2-digit',
                          })
                        : '—'}
                    </td>
                  </tr>
                )
              })}
              <tr className="bg-ios-green/5">
                <td className="px-3 py-2 text-xs font-semibold text-ios-label-primary">
                  แผนที่ตั้งไว้
                  {extra > 0 || lump > 0 ? ` (โปะ ${formatMoney(extra, preferences)}/เดือน${lump > 0 ? ` + ก้อน ${formatMoney(lump, preferences)}` : ''})` : ''}
                </td>
                <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                  {custom?.ok ? formatMonths(custom.months) : 'ไม่ลดต้น'}
                </td>
                <td className="px-3 py-2 text-right text-xs font-semibold text-ios-red">
                  {custom?.ok ? formatMoney(custom.totalInterest, preferences) : '—'}
                </td>
                <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                  {custom?.ok && custom.payoffDate
                    ? custom.payoffDate.toLocaleDateString('th-TH', {
                        month: 'short',
                        year: '2-digit',
                      })
                    : '—'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="ios-card p-4">
        <p className="mb-2 text-sm font-semibold text-ios-label-primary">ยอดหนี้ตามเวลา</p>
        {chartData.length > 0 ? (
          <div className="ios-chart" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(value) => formatCompact(Number(value), preferences)}
                  tick={{ fontSize: 11, fill: 'var(--color-ios-label-tertiary)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  labelFormatter={(label, payload) => {
                    const month = (payload?.[0]?.payload as { month?: number } | undefined)?.month
                    return typeof month === 'number' ? `เดือนที่ ${month}` : String(label)
                  }}
                  formatter={(value, name) => [
                    formatMoney(Number(value), preferences),
                    name === 'base' ? 'แผนปกติ' : 'แผนโปะ',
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
                        { value: 'base', label: 'แผนปกติ', color: 'var(--color-ios-gray-1)', type: 'line' },
                        { value: 'custom', label: 'แผนโปะ', color: 'var(--color-ios-blue)', type: 'line' },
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
                  hide={isHidden('base')}
                  stroke="var(--color-ios-gray-1)"
                  strokeWidth={2}
                  dot={false}
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="custom"
                  hide={isHidden('custom')}
                  stroke="var(--color-ios-blue)"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-ios-label-tertiary">
            งวดชำระน้อยกว่าดอกเบี้ยต่อเดือน — ปรับยอดชำระก่อนจึงจะจำลองได้
          </p>
        )}
        <p className="mt-2 text-[11px] text-ios-label-tertiary">
          สมมติฐาน: ดอกเบี้ยคงที่ตลอดสัญญา, คำนวณแบบรายเดือน, ยังไม่รวมค่าธรรมเนียมหรือการปรับดอกเบี้ย
        </p>
      </div>
    </div>
  )
}
