import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { useDrilldown } from '@/components/reports/DrilldownProvider'
import {
  autoTrendBucket,
  budgetStatuses,
  categoryBreakdown,
  customDateRange,
  filterTransactions,
  periodRange,
  rangeFromKey,
  resolveTrendRange,
  sumTransactions,
  trendTotals,
  type Period,
} from '@/lib/analytics'
import { formatDate, formatMoney, monthLabel, currentMonthKey, toISODate, todayISO } from '@/lib/format'
import type { Category } from '@/lib/types'
import { DonutChart, type DonutSlice } from '@/components/charts/DonutChart'
import { TrendChart, type TrendPoint } from '@/components/charts/TrendChart'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { CountUp } from '@/components/common/CountUp'
import { CustomDateRangeFields } from '@/components/common/CustomDateRangeFields'
import { BudgetPeriodPicker } from '@/components/common/BudgetPeriodPicker'
import { ProfitLossReport } from '@/components/reports/ProfitLossReport'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { BalanceSheetReport } from '@/components/reports/BalanceSheetReport'
import { CashFlowReport } from '@/components/reports/CashFlowReport'
import { PivotReport } from '@/components/reports/PivotReport'
import { GroupedEntityReport } from '@/components/reports/GroupedEntityReport'
import { FinancialCalendar } from '@/components/calendar/FinancialCalendar'
import { MoneyFlowSankey } from '@/components/charts/MoneyFlowSankey'
import { NetWorthComposition } from '@/components/charts/NetWorthComposition'
import { DivergingCashFlowChart } from '@/components/charts/DivergingCashFlowChart'
import { ExpenseTreemap } from '@/components/charts/ExpenseTreemap'
import { CategoryStackedBars } from '@/components/charts/CategoryStackedBars'
import { SpendingHeatmap } from '@/components/charts/SpendingHeatmap'
import { BudgetBurnDown } from '@/components/charts/BudgetBurnDown'
import { MonthlyMoneyReport } from '@/components/reports/MonthlyMoneyReport'
import { RecurringTransactions } from '@/components/reports/RecurringTransactions'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Download, FileText, LayoutDashboard, ArrowUpRight, ArrowDownRight, TrendingUp, Scale, Target, Landmark, Waves, Table2, Tags, Users, CalendarDays, Sparkles } from 'lucide-react'

type PresetReportPeriod = Extract<Period, 'month' | 'lastMonth' | 'quarter' | 'year' | 'lastYear' | 'all'>
type ReportPeriod = PresetReportPeriod | 'custom'
type GroupBy = 'category' | 'month'

const PERIOD_LABELS: Record<PresetReportPeriod, string> = {
  month: 'เดือนนี้',
  lastMonth: 'เดือนที่แล้ว',
  quarter: '3 เดือน',
  year: 'ปีนี้',
  lastYear: 'ปีที่แล้ว',
  all: 'ทั้งหมด',
}

interface Row {
  id: string
  label: string
  amount: number
  count: number
  percent: number
  category?: Category
}

export function Reports() {
  const data = useData()
  const { transactions, categories, preferences, payees } = data
  const { openDrilldown } = useDrilldown()

  const [period, setPeriod] = useState<ReportPeriod>('month')
  const [customStart, setCustomStart] = useState(() => {
    const now = new Date()
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1))
  })
  const [customEnd, setCustomEnd] = useState(() => todayISO())
  const [budgetPeriod, setBudgetPeriod] = useState(() => currentMonthKey())
  const [groupBy, setGroupBy] = useState<GroupBy>('category')
  const [treemapDimension, setTreemapDimension] = useState<'category' | 'payee'>('category')

  const range = useMemo(
    () => (period === 'custom' ? customDateRange(customStart, customEnd) : periodRange(period)),
    [period, customStart, customEnd]
  )
  const periodLabel =
    period === 'custom'
      ? `${formatDate(customStart, preferences)} – ${formatDate(customEnd, preferences)}`
      : PERIOD_LABELS[period]
  const periodTx = useMemo(
    () => filterTransactions(transactions, { range }),
    [transactions, range]
  )

  const income = sumTransactions(periodTx, 'income')
  const expense = sumTransactions(periodTx, 'expense')
  const net = income - expense
  const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0
  const goals = useMemo(() => budgetStatuses(data, budgetPeriod), [data, budgetPeriod])

  const groupRows = (type: 'income' | 'expense'): Row[] => {
    if (groupBy === 'category') {
      return categoryBreakdown(periodTx, categories, type).map((row) => ({
        id: row.categoryId,
        label: row.name,
        amount: row.amount,
        count: row.count,
        percent: 0,
        category: categories.find((item) => item.id === row.categoryId),
      }))
    }
    const totals = new Map<string, { amount: number; count: number }>()
    periodTx
      .filter((tx) => tx.type === type)
      .forEach((tx) => {
        const key = tx.date.slice(0, 7)
        const current = totals.get(key) ?? { amount: 0, count: 0 }
        totals.set(key, { amount: current.amount + tx.amount, count: current.count + 1 })
      })
    return [...totals.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, value]) => ({
        id: key,
        label: monthLabel(key),
        amount: value.amount,
        count: value.count,
        percent: 0,
      }))
  }

  const incomeRows = useMemo(() => groupRows('income'), [periodTx, groupBy, categories])
  const expenseRows = useMemo(() => groupRows('expense'), [periodTx, groupBy, categories])

  const incomeTotal = incomeRows.reduce((sum, row) => sum + row.amount, 0)
  const expenseTotal = expenseRows.reduce((sum, row) => sum + row.amount, 0)
  const withPercent = (rows: Row[], total: number): Row[] =>
    rows.map((row) => ({ ...row, percent: total > 0 ? (row.amount / total) * 100 : 0 }))

  const incomeDonut = useMemo<DonutSlice[]>(
    () =>
      categoryBreakdown(periodTx, categories, 'income').map((row) => ({
        id: row.categoryId,
        name: row.name,
        value: row.amount,
        color: row.color,
        category: categories.find((category) => category.id === row.categoryId),
      })),
    [periodTx, categories]
  )

  const expenseDonut = useMemo<DonutSlice[]>(
    () =>
      categoryBreakdown(periodTx, categories, 'expense').map((row) => ({
        id: row.categoryId,
        name: row.name,
        value: row.amount,
        color: row.color,
        category: categories.find((category) => category.id === row.categoryId),
      })),
    [periodTx, categories]
  )

  const payeeTreemap = useMemo<DonutSlice[]>(() => {
    const palette = ['#5856d6', '#ff9f0a', '#34c759', '#007aff', '#af52de', '#ff2d55', '#5ac8fa', '#ff3b30', '#8e8e93']
    const map = new Map<string, { name: string; value: number; image?: string }>()
    periodTx.forEach((tx) => {
      if (tx.type !== 'expense') return
      const payee = payees.find((item) => item.id === tx.payeeId)
      const key = payee?.id ?? 'unknown'
      const entry =
        map.get(key) ?? {
          name: payee?.name || plainNote(tx.note).trim() || 'ไม่ระบุผู้รับ',
          value: 0,
          image: payee?.image,
        }
      entry.value += tx.amount
      map.set(key, entry)
    })
    return [...map.entries()]
      .sort((a, b) => b[1].value - a[1].value)
      .map(([id, entry], index) => ({
        id,
        name: entry.name,
        value: entry.value,
        color: palette[index % palette.length],
        image: entry.image,
      }))
  }, [periodTx, payees])

  const trendRange = useMemo(
    () => resolveTrendRange(transactions, range),
    [transactions, range]
  )
  const trendBucket = autoTrendBucket(trendRange)
  const trend = useMemo<TrendPoint[]>(
    () => trendTotals(transactions, trendBucket, range),
    [transactions, trendBucket, range]
  )

  const exportCsv = () => {
    if (periodTx.length === 0) {
      toast.error('ไม่มีข้อมูลให้ส่งออก')
      return
    }
    const rows = [
      ['date', 'type', 'category', 'note', 'place', 'amount'],
      ...periodTx.map((tx) => [
        tx.date,
        tx.type,
        categories.find((item) => item.id === tx.categoryId)?.name ?? '',
        plainNote(tx.note),
        tx.placeName ?? '',
        String(tx.amount),
      ]),
    ]
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `mywealth-report-${todayISO()}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('ส่งออกรายงานแล้ว', { description: `${periodTx.length} รายการ` })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onValueChange={(value) => setPeriod(value as ReportPeriod)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PERIOD_LABELS) as PresetReportPeriod[]).map((value) => (
                <SelectItem key={value} value={value}>
                  {PERIOD_LABELS[value]}
                </SelectItem>
              ))}
              <SelectItem value="custom">กำหนดเอง</SelectItem>
            </SelectContent>
          </Select>

          <Select value={groupBy} onValueChange={(value) => setGroupBy(value as GroupBy)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="category">จัดกลุ่มตามหมวด</SelectItem>
              <SelectItem value="month">จัดกลุ่มตามเดือน</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            ส่งออก CSV
          </Button>
          <Button
            className="gap-2"
            onClick={() =>
              toast.success('สร้างรายงานสรุปแล้ว', {
                description: `${periodTx.length} รายการ • สุทธิ ${formatMoney(net, preferences, { sign: true })}`,
              })
            }
          >
            <FileText className="h-4 w-4" />
            สร้างรายงาน
          </Button>
        </div>
      </div>

      {period === 'custom' && (
        <div className="ios-card p-3">
          <CustomDateRangeFields
            start={customStart}
            end={customEnd}
            onStartChange={setCustomStart}
            onEndChange={setCustomEnd}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          { label: 'รายรับ', value: income, kind: 'money', tone: 'text-ios-green' },
          { label: 'รายจ่าย', value: expense, kind: 'money', tone: 'text-ios-red' },
          { label: 'สุทธิ', value: net, kind: 'signed', tone: 'text-ios-blue' },
          { label: 'อัตราออม', value: savingsRate, kind: 'percent', tone: savingsRate < 0 ? 'text-ios-red' : 'text-ios-purple' },
        ] as Array<{ label: string; value: number; kind: 'money' | 'signed' | 'percent'; tone: string }>).map((card) => (
          <div key={card.label} className="ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">{card.label}</p>
            <p className={cn('mt-0.5 truncate text-lg font-bold', card.tone)}>
              <CountUp
                value={card.value}
                format={(next) =>
                  card.kind === 'percent'
                    ? `${Math.round(next)}%`
                    : formatMoney(next, preferences, { sign: card.kind === 'signed' })
                }
              />
            </p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="no-scrollbar flex h-auto flex-nowrap justify-start gap-1 overflow-x-auto sm:flex-wrap">
          <TabsTrigger value="overview"><LayoutDashboard className="h-3.5 w-3.5" />ภาพรวม</TabsTrigger>
          <TabsTrigger value="income"><ArrowUpRight className="h-3.5 w-3.5" />รายรับ</TabsTrigger>
          <TabsTrigger value="expense"><ArrowDownRight className="h-3.5 w-3.5" />รายจ่าย</TabsTrigger>
          <TabsTrigger value="trend"><TrendingUp className="h-3.5 w-3.5" />แนวโน้ม</TabsTrigger>
          <TabsTrigger value="pl"><Scale className="h-3.5 w-3.5" />P/L</TabsTrigger>
          <TabsTrigger value="budgets"><Target className="h-3.5 w-3.5" />งบประมาณ</TabsTrigger>
          <TabsTrigger value="bs"><Landmark className="h-3.5 w-3.5" />งบดุล</TabsTrigger>
          <TabsTrigger value="cf"><Waves className="h-3.5 w-3.5" />กระแสเงินสด</TabsTrigger>
          <TabsTrigger value="pivot"><Table2 className="h-3.5 w-3.5" />Pivot</TabsTrigger>
          <TabsTrigger value="tags"><Tags className="h-3.5 w-3.5" />ตามแท็ก</TabsTrigger>
          <TabsTrigger value="payees"><Users className="h-3.5 w-3.5" />ตามผู้รับ/จ่าย</TabsTrigger>
          <TabsTrigger value="calendar"><CalendarDays className="h-3.5 w-3.5" />ปฏิทิน</TabsTrigger>
          <TabsTrigger value="monthly"><Sparkles className="h-3.5 w-3.5" />สรุปรายเดือน</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="ios-card p-4">
              <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">รายรับตามหมวด</h3>
              <DonutChart
                data={incomeDonut}
                preferences={preferences}
                centerLabel="รายรับ"
                collapsibleLegend
                onSelect={(slice) =>
                  openDrilldown({ title: `รายรับ ${slice.name}`, type: 'income', categoryId: slice.id, range })
                }
              />
            </div>
            <div className="ios-card p-4">
              <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">รายจ่ายตามหมวด</h3>
              <DonutChart
                data={expenseDonut}
                preferences={preferences}
                centerLabel="รายจ่าย"
                collapsibleLegend
                onSelect={(slice) =>
                  openDrilldown({ title: `รายจ่าย ${slice.name}`, type: 'expense', categoryId: slice.id, range })
                }
              />
            </div>
          </div>
        
          <div className="ios-card p-4">
            <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">เงินไหลไปไหน (Sankey)</h3>
            <MoneyFlowSankey range={range} preferences={preferences} />
          </div>
      </TabsContent>

        <TabsContent value="income" className="mt-4">
          <ReportTable
            title="รายละเอียดรายรับ"
            rows={withPercent(incomeRows, incomeTotal)}
            preferences={preferences}
            tone="green"
            groupBy={groupBy}
            onRowClick={(row) =>
              openDrilldown({
                title: `รายรับ ${row.label}`,
                type: 'income',
                categoryId: groupBy === 'category' ? row.id : undefined,
                range,
              })
            }
          />
        </TabsContent>

        <TabsContent value="expense" className="mt-4">

          <div className="ios-card mb-4 p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ios-label-primary">
                Treemap รายจ่ายตาม{treemapDimension === 'category' ? 'หมวด' : 'ผู้รับเงิน'}
              </h3>
              <div className="flex rounded-full bg-ios-bg-secondary p-0.5 text-[11px] dark:bg-gray-900">
                {([
                  { key: 'category' as const, label: 'ตามหมวด' },
                  { key: 'payee' as const, label: 'ตามผู้รับเงิน' },
                ]).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={treemapDimension === option.key}
                    onClick={() => setTreemapDimension(option.key)}
                    className={cn(
                      'rounded-full px-2.5 py-1 font-medium transition-colors',
                      treemapDimension === option.key
                        ? 'bg-ios-blue text-white shadow-sm'
                        : 'text-ios-label-tertiary'
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <ExpenseTreemap
              data={treemapDimension === 'category' ? expenseDonut : payeeTreemap}
              preferences={preferences}
              onSelect={(slice) => {
                if (treemapDimension === 'category') {
                  openDrilldown({ title: `รายจ่าย ${slice.name}`, type: 'expense', categoryId: slice.id, range })
                } else if (slice.id !== 'unknown') {
                  openDrilldown({ title: `ผู้รับ ${slice.name}`, type: 'expense', payeeId: slice.id, range })
                }
              }}
            />
          </div>
          <ReportTable
            title="รายละเอียดรายจ่าย"
            rows={withPercent(expenseRows, expenseTotal)}
            preferences={preferences}
            tone="red"
            groupBy={groupBy}
            onRowClick={(row) =>
              openDrilldown({
                title: `รายจ่าย ${row.label}`,
                type: 'expense',
                categoryId: groupBy === 'category' ? row.id : undefined,
                range,
              })
            }
          />
        </TabsContent>

        <TabsContent value="trend" className="mt-4">
          <div className="ios-card p-4">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-sm font-semibold text-ios-label-primary">รายรับ vs รายจ่าย</h3>
              <p className="text-[11px] text-ios-label-tertiary">
                {formatDate(toISODate(trendRange.start), preferences)} –{' '}
                {formatDate(toISODate(trendRange.end), preferences)}
              </p>
            </div>
            <TrendChart
              data={trend}
              preferences={preferences}
              height={320}
              onSelect={(key, point) =>
                openDrilldown({
                  title: `กระแสเงินสด ${point.fullLabel ?? point.label}`,
                  type: 'all',
                  range:
                    point.startKey && point.endKey
                      ? customDateRange(point.startKey, point.endKey)
                      : rangeFromKey(key),
                })
              }
            />
          </div>
        
          <div className="ios-card mt-4 p-4">
            <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">รายจ่ายตามหมวดรายเดือน (6 เดือนล่าสุด)</h3>
            <CategoryStackedBars months={6} />
          </div>
      </TabsContent>

        <TabsContent value="pl" className="mt-4">
          <ProfitLossReport range={range} />
        </TabsContent>

        <TabsContent value="budgets" className="mt-4 space-y-3">

          <div className="mb-3">
            <BudgetBurnDown monthKey={budgetPeriod} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BudgetPeriodPicker value={budgetPeriod} onChange={setBudgetPeriod} />
            </div>
            <span className="text-xs text-ios-label-tertiary">{monthLabel(budgetPeriod)}</span>
          </div>
          {goals.length === 0 ? (
            <div className="ios-card p-8 text-center text-sm text-ios-label-tertiary">
              ยังไม่มีงบประมาณในเดือนนี้ — เพิ่มได้ที่หน้าจัดการข้อมูล
            </div>
          ) : (
            goals.map((item) => {
              const percent = Math.min(100, item.percent)
              return (
                <button
                  key={item.budget.id}
                  type="button"
                  onClick={() =>
                    openDrilldown({
                      title: `งบ ${item.category?.name ?? ''}`,
                      type: 'expense',
                      categoryId: item.budget.categoryId,
                      range,
                    })
                  }
                  className="ios-card block w-full p-4 text-left"
                >
                  <div className="flex items-center gap-3">
                    <CategoryAvatar category={item.category} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ios-label-primary">
                        {item.category?.name}
                      </p>
                      <p className="text-xs text-ios-label-tertiary">
                        ใช้ไป {formatMoney(item.spent, preferences)} จาก {formatMoney(item.budget.amount, preferences)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-xs font-semibold',
                        item.over ? 'text-ios-red' : 'text-ios-green'
                      )}
                    >
                      {item.over
                        ? `เกิน ${formatMoney(Math.abs(item.remaining), preferences)}`
                        : `เหลือ ${formatMoney(item.remaining, preferences)}`}
                    </span>
                  </div>
                  <Progress
                    value={percent}
                    indicatorClassName={item.over ? 'bg-ios-red' : percent > 80 ? 'bg-ios-orange' : 'bg-ios-green'}
                    className="mt-2 h-1.5"
                  />
                </button>
              )
            })
          )}
        </TabsContent>

        <TabsContent value="bs" className="mt-4">
          <BalanceSheetReport />
        
          <div className="mt-4">
            <NetWorthComposition />
          </div>
      </TabsContent>

        <TabsContent value="cf" className="mt-4">

          <div className="mb-3">
            <DivergingCashFlowChart />
          </div>
          <CashFlowReport range={range} periodLabel={periodLabel} />
        </TabsContent>

        <TabsContent value="pivot" className="mt-4">
          <PivotReport range={range} periodLabel={periodLabel} />
        </TabsContent>

        <TabsContent value="tags" className="mt-4">
          <GroupedEntityReport entity="tag" range={range} periodLabel={periodLabel} />
        </TabsContent>

        <TabsContent value="payees" className="mt-4">
          <GroupedEntityReport entity="payee" range={range} periodLabel={periodLabel} />
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <div className="ios-card p-4">
            <h3 className="mb-3 text-sm font-semibold text-ios-label-primary">ปฏิทินการเงินรายเดือน</h3>
            <FinancialCalendar
              onDayClick={(key) =>
                openDrilldown({ title: `รายการ ${key}`, type: 'all', range: rangeFromKey(key) })
              }
            />
          </div>
        
          <div className="ios-card mt-4 p-4">
            <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">Heatmap วันในสัปดาห์ × หมวดรายจ่าย</h3>
            <SpendingHeatmap transactions={periodTx} categories={categories} preferences={preferences} />
          </div>
          <div className="mt-4">
            <RecurringTransactions />
          </div>
      </TabsContent>
        <TabsContent value="monthly" className="mt-4">
          <MonthlyMoneyReport />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ReportTable({
  title,
  rows,
  preferences,
  tone,
  groupBy,
  onRowClick,
}: {
  title: string
  rows: Row[]
  preferences: Parameters<typeof formatMoney>[1]
  tone: 'green' | 'red'
  groupBy: GroupBy
  onRowClick: (row: Row) => void
}) {
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  type ReportSortKey = 'label' | 'amount' | 'count' | 'percent'
  const {
    sorted: sortedRows,
    sortKey,
    sortDir,
    toggleSort,
  } = useTableSort(
    rows,
    (row, key: ReportSortKey) => {
      switch (key) {
        case 'label':
          return row.label
        case 'amount':
          return row.amount
        case 'count':
          return row.count
        case 'percent':
          return row.percent
      }
    },
    'amount',
    'desc'
  )

  return (
    <div className="ios-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-ios-gray-5 p-3 dark:border-gray-800">
        <h3 className="text-sm font-semibold text-ios-label-primary">{title}</h3>
        <span className="text-sm font-semibold text-ios-label-primary">{formatMoney(total, preferences)}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px]">
          <thead className="bg-ios-bg-secondary dark:bg-gray-900">
            <tr>
              <SortableTh
                label={groupBy === 'month' ? 'เดือน' : 'หมวดหมู่'}
                columnKey="label"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={toggleSort}
              />
              <SortableTh label="จำนวนเงิน" columnKey="amount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
              <SortableTh label="รายการ" columnKey="count" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
              <SortableTh label="สัดส่วน" columnKey="percent" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-ios-label-tertiary">
                  ไม่มีข้อมูลในช่วงนี้
                </td>
              </tr>
            ) : (
              sortedRows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onRowClick(row)}
                  className="cursor-pointer transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                >
                  <td className="px-3 py-2.5 text-xs font-medium text-ios-label-primary">
                    <span className="flex items-center gap-2">
                      {row.category && <CategoryAvatar category={row.category} size="xs" />}
                      <span className="truncate">{row.label}</span>
                    </span>
                  </td>
                  <td
                    className={cn(
                      'px-3 py-2.5 text-right text-xs font-semibold',
                      tone === 'green' ? 'text-ios-green' : 'text-ios-red'
                    )}
                  >
                    {formatMoney(row.amount, preferences)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-xs text-ios-label-secondary">{row.count}</td>
                  <td className="px-3 py-2.5 text-right text-xs text-ios-label-secondary">
                    {row.percent.toFixed(1)}%
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
