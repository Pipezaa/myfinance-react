import { useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '@/lib/store'
import { budgetStatuses } from '@/lib/analytics'
import { formatCompact, formatMoney } from '@/lib/format'
import { MilestoneStepper } from '@/components/common/MilestoneStepper'

/** Cumulative budget burn-down: actual vs ideal pace + overspend callouts. */
export function BudgetBurnDown({ monthKey }: { monthKey: string }) {
  const data = useData()
  const { transactions, preferences } = data

  const goals = useMemo(() => budgetStatuses(data, monthKey), [data, monthKey])
  const totalBudget = goals.reduce((sum, goal) => sum + goal.budget.amount, 0)
  const budgetedIds = new Set(goals.map((goal) => goal.budget.categoryId))

  const { rows, spentSoFar, dayIndex } = useMemo(() => {
    const [year, month] = monthKey.split('-').map(Number)
    if (!year || !month) return { rows: [], spentSoFar: 0, dayIndex: 0 }
    const daysInMonth = new Date(year, month, 0).getDate()
    const now = new Date()
    const isCurrent = now.getFullYear() === year && now.getMonth() + 1 === month
    const isPast = new Date(year, month, 0, 23, 59, 59).getTime() < now.getTime()
    const today = isCurrent ? now.getDate() : isPast ? daysInMonth : 0
    const dailySpend = Array.from({ length: daysInMonth + 1 }, () => 0)
    transactions.forEach((tx) => {
      if (tx.type !== 'expense' || !tx.date.startsWith(monthKey)) return
      const day = Number(tx.date.slice(8, 10)) || 1
      const add = (categoryId: string | undefined, amount: number) => {
        if (categoryId && budgetedIds.has(categoryId)) dailySpend[day] += amount
      }
      if (tx.splits?.length) tx.splits.forEach((split) => add(split.categoryId, split.amount))
      else add(tx.categoryId, tx.amount)
    })
    let cumulative = 0
    const chartRows = Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1
      cumulative += dailySpend[day]
      return {
        day: String(day),
        actual: day <= today ? Math.round(cumulative) : null,
        ideal: Math.round((totalBudget * day) / daysInMonth),
      }
    })
    return { rows: chartRows, spentSoFar: cumulative, dayIndex: today }
  }, [transactions, monthKey, totalBudget, budgetedIds])

  if (goals.length === 0 || totalBudget <= 0) {
    return (
      <div className="ios-card p-4">
        <p className="text-sm font-semibold text-ios-label-primary">Budget Burn-down</p>
        <p className="mt-2 text-sm text-ios-label-tertiary">ยังไม่มีงบประมาณในเดือนนี้ — กด “วางแผนอัตโนมัติ” เพื่อเริ่มต้น</p>
      </div>
    )
  }

  const [year, month] = monthKey.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  const percent = totalBudget > 0 ? (spentSoFar / totalBudget) * 100 : 0
  const idealNow = dayIndex > 0 ? (totalBudget * dayIndex) / daysInMonth : 0
  const overPace = spentSoFar > idealNow && idealNow > 0
  const overGoals = goals.filter((goal) => goal.percent > 100).sort((a, b) => b.percent - a.percent)

  return (
    <div className="ios-card p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ios-label-primary">Budget Burn-down</h3>
        <p className="text-xs text-ios-label-tertiary">
          ใช้ไป <span className={overPace ? 'font-semibold text-ios-red' : 'font-semibold text-ios-green'}>{formatMoney(spentSoFar, preferences)}</span>{' '}
          / {formatMoney(totalBudget, preferences)} ({percent.toFixed(0)}%)
        </p>
      </div>
      <div className="ios-chart" style={{ height: 230 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} interval={4} />
            <YAxis tickFormatter={(value) => formatCompact(Number(value), preferences)} tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
            <Tooltip
              formatter={(value, name) => [formatMoney(Number(value), preferences), name === 'actual' ? 'ใช้จริงสะสม' : 'เส้นงบประมาณ (pace)']}
              labelFormatter={(label) => `วันที่ ${label}`}
              contentStyle={{ borderRadius: 14, border: '1px solid var(--color-border)', background: 'var(--color-popover)', color: 'var(--color-popover-foreground)', fontSize: 12 }}
            />
            <Line type="monotone" dataKey="ideal" stroke="var(--color-ios-gray-3)" strokeWidth={1.8} strokeDasharray="5 4" dot={false} />
            <Line type="monotone" dataKey="actual" stroke={overPace ? 'var(--color-ios-red)' : 'var(--color-ios-green)'} strokeWidth={2.6} dot={{ r: 2 }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {overGoals.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {overGoals.map((goal) => (
            <span key={goal.budget.id} className="rounded-full bg-ios-red/10 px-2 py-0.5 text-[10px] font-medium text-ios-red">
              {goal.category?.name ?? 'ไม่ระบุ'} เกิน {formatMoney(Math.abs(goal.remaining), preferences)} ({goal.percent.toFixed(0)}%)
            </span>
          ))}
        </div>
      )}
      <MilestoneStepper
        compact
        className="mt-3"
        progress={Math.min(1, percent / 100)}
        steps={[
          { label: '25%', done: percent >= 25 },
          { label: '50%', done: percent >= 50 },
          { label: '80%', done: percent >= 80 },
          { label: '100%', done: percent >= 100 },
        ]}
      />
      <p className="mt-2 text-[10px] text-ios-label-tertiary">
        เส้นประ = งบที่ควรใช้ต่อวันตลอดเดือน • {overPace ? 'ตอนนี้ใช้เร็วกว่าแผน' : 'ตอนนี้อยู่ในแผน'}
      </p>
    </div>
  )
}
