import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { useDrilldown } from '@/components/reports/DrilldownProvider'
import {
  categoryBreakdown,
  filterTransactions,
  monthlyTotals,
  rangeFromKey,
  sumTransactions,
  yearOptions,
} from '@/lib/analytics'
import { formatMoney } from '@/lib/format'
import { DonutChart, type DonutSlice } from '@/components/charts/DonutChart'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { YearHeatmap } from '@/components/calendar/YearHeatmap'
import { TrendChart } from '@/components/charts/TrendChart'
import { YearlySlopeChart, type SlopeRow } from '@/components/charts/YearlySlopeChart'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ChevronLeft, ChevronRight, Download, PieChart } from 'lucide-react'

export function YearlyComparison() {
  const data = useData()
  const { transactions, categories, preferences } = data
  const { openDrilldown } = useDrilldown()

  const years = useMemo(() => yearOptions(transactions), [transactions])
  // A future-dated transaction can put a year with no activity first; a review
  // normally opens on the current year.
  const [year, setYear] = useState(() => {
    const current = new Date().getFullYear()
    return years.includes(current) ? current : years[0] ?? current
  })

  const range = useMemo(
    () => ({ start: new Date(year, 0, 1), end: new Date(year, 11, 31, 23, 59, 59, 999) }),
    [year]
  )
  const yearTx = useMemo(() => filterTransactions(transactions, { range }), [transactions, range])

  const income = sumTransactions(yearTx, 'income')
  const expense = sumTransactions(yearTx, 'expense')
  const savings = income - expense
  const savingsRate = income > 0 ? Math.round((savings / income) * 100) : 0

  const prevRange = useMemo(
    () => ({ start: new Date(year - 1, 0, 1), end: new Date(year - 1, 11, 31, 23, 59, 59, 999) }),
    [year]
  )
  const prevTx = useMemo(() => filterTransactions(transactions, { range: prevRange }), [transactions, prevRange])
  const prevIncome = sumTransactions(prevTx, 'income')
  const prevExpense = sumTransactions(prevTx, 'expense')
  const prevSavings = prevIncome - prevExpense

  const change = (current: number, previous: number) =>
    previous > 0 ? ((current - previous) / previous) * 100 : null

  const monthly = useMemo(
    () =>
      monthlyTotals(
        yearTx,
        12,
        new Date(year, 11, 31)
      ),
    [yearTx, year]
  )

  const incomeRows = useMemo(() => categoryBreakdown(yearTx, categories, 'income'), [yearTx, categories])
  const expenseRows = useMemo(() => categoryBreakdown(yearTx, categories, 'expense'), [yearTx, categories])
  const prevExpenseRows = useMemo(
    () => categoryBreakdown(prevTx, categories, 'expense'),
    [prevTx, categories]
  )
  const slopeRows = useMemo<SlopeRow[]>(() => {
    const map = new Map<string, SlopeRow>()
    const prevMap = new Map(prevExpenseRows.map((row) => [row.categoryId, row.amount]))
    expenseRows.forEach((row) =>
      map.set(row.categoryId, {
        id: row.categoryId,
        name: row.name,
        color: row.color || '#8e8e93',
        previous: prevMap.get(row.categoryId) ?? 0,
        current: row.amount,
      })
    )
    prevExpenseRows.forEach((row) => {
      if (map.has(row.categoryId)) return
      map.set(row.categoryId, {
        id: row.categoryId,
        name: row.name,
        color: row.color || '#8e8e93',
        previous: row.amount,
        current: 0,
      })
    })
    return [...map.values()]
  }, [expenseRows, prevExpenseRows])

  // Highlights for the selected year (null when there is no activity).
  const monthsWithData = monthly.filter((month) => month.income > 0 || month.expense > 0)
  const topExpenseMonth = monthsWithData.reduce<(typeof monthsWithData)[number] | null>(
    (best, month) => (!best || month.expense > best.expense ? month : best),
    null
  )
  const topSavingMonth = monthsWithData.reduce<(typeof monthsWithData)[number] | null>(
    (best, month) =>
      !best || month.income - month.expense > best.income - best.expense ? month : best,
    null
  )
  const averageExpense = monthsWithData.length > 0 ? expense / monthsWithData.length : 0
  const highlights = [
    {
      label: 'เดือนที่ใช้จ่ายสูงสุด',
      value: topExpenseMonth ? formatMoney(topExpenseMonth.expense, preferences) : '—',
      hint: topExpenseMonth?.label ?? 'ยังไม่มีข้อมูล',
    },
    {
      label: 'เดือนที่ออมได้มากสุด',
      value: topSavingMonth
        ? formatMoney(topSavingMonth.income - topSavingMonth.expense, preferences, { sign: true })
        : '—',
      hint: topSavingMonth?.label ?? 'ยังไม่มีข้อมูล',
    },
    {
      label: 'หมวดรายจ่ายสูงสุด',
      value: expenseRows[0] ? formatMoney(expenseRows[0].amount, preferences) : '—',
      hint: expenseRows[0]?.name ?? 'ยังไม่มีข้อมูล',
    },
    {
      label: 'รายจ่ายเฉลี่ย/เดือน',
      value: formatMoney(averageExpense, preferences),
      hint: `${yearTx.length} รายการในปีนี้`,
    },
  ]

  const incomeDonut: DonutSlice[] = incomeRows.map((row) => ({
    id: row.categoryId,
    name: row.name,
    value: row.amount,
    color: row.color,
    category: categories.find((item) => item.id === row.categoryId),
  }))

  const expenseDonut: DonutSlice[] = expenseRows.map((row) => ({
    id: row.categoryId,
    name: row.name,
    value: row.amount,
    color: row.color,
    category: categories.find((item) => item.id === row.categoryId),
  }))

  type MonthlySortKey = 'month' | 'income' | 'expense' | 'savings'
  const {
    sorted: sortedMonthly,
    sortKey: monthlySortKey,
    sortDir: monthlySortDir,
    toggleSort: toggleMonthlySort,
  } = useTableSort(monthly, (month, key: MonthlySortKey) => {
    switch (key) {
      case 'month':
        return month.key ?? month.label
      case 'income':
        return month.income
      case 'expense':
        return month.expense
      case 'savings':
        return month.income - month.expense
    }
  })

  const yearRows = useMemo(
    () =>
      years.map((value) => {
        const rangeForYear = {
          start: new Date(value, 0, 1),
          end: new Date(value, 11, 31, 23, 59, 59, 999),
        }
        const list = filterTransactions(transactions, { range: rangeForYear })
        const rowIncome = sumTransactions(list, 'income')
        const rowExpense = sumTransactions(list, 'expense')
        const rowSavings = rowIncome - rowExpense
        return {
          value,
          income: rowIncome,
          expense: rowExpense,
          savings: rowSavings,
          rate: rowIncome > 0 ? Math.round((rowSavings / rowIncome) * 100) : 0,
        }
      }),
    [years, transactions]
  )

  type YearSortKey = 'year' | 'income' | 'expense' | 'savings' | 'rate'
  const {
    sorted: sortedYearRows,
    sortKey: yearSortKey,
    sortDir: yearSortDir,
    toggleSort: toggleYearSort,
  } = useTableSort(yearRows, (row, key: YearSortKey) => {
    switch (key) {
      case 'year':
        return row.value
      case 'income':
        return row.income
      case 'expense':
        return row.expense
      case 'savings':
        return row.savings
      case 'rate':
        return row.rate
    }
  })

  const yearIndex = years.indexOf(year)
  const olderYear = yearIndex >= 0 && yearIndex < years.length - 1 ? years[yearIndex + 1] : null
  const newerYear = yearIndex > 0 ? years[yearIndex - 1] : null

  const summary = [
    { label: 'รายรับรวม', value: formatMoney(income, preferences), change: change(income, prevIncome), tone: 'text-ios-green' },
    { label: 'รายจ่ายรวม', value: formatMoney(expense, preferences), change: change(expense, prevExpense), tone: 'text-ios-red' },
    { label: 'เงินออมสุทธิ', value: formatMoney(savings, preferences), change: change(savings, prevSavings), tone: 'text-ios-blue' },
    { label: 'อัตราการออม', value: `${savingsRate}%`, change: null, tone: 'text-ios-purple' },
  ]

  const exportCsv = () => {
    const rows = [
      ['year', 'month', 'income', 'expense', 'savings'],
      ...monthly.map((month) => [
        String(year),
        month.label,
        String(month.income),
        String(month.expense),
        String(month.income - month.expense),
      ]),
    ]
    const csv = rows.map((row) => row.join(',')).join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `mywealth-year-${year}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success(`ส่งออกปี ${year} แล้ว`)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            disabled={!olderYear}
            onClick={() => olderYear && setYear(olderYear)}
            aria-label="ปีก่อน"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-center">
            <p className="text-xl font-bold text-ios-label-primary">{year + 543}</p>
            <p className="text-[11px] text-ios-label-tertiary">สรุปปี • ค.ศ. {year}</p>
          </div>
          <Button
            variant="outline"
            size="icon"
            disabled={!newerYear}
            onClick={() => newerYear && setYear(newerYear)}
            aria-label="ปีถัดไป"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <Select value={String(year)} onValueChange={(value) => setYear(Number(value))}>
          <SelectTrigger className="h-9 w-[130px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((value) => (
              <SelectItem key={value} value={String(value)}>
                {value + 543} ({value})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button variant="outline" className="gap-2" onClick={exportCsv}>
          <Download className="h-4 w-4" />
          ส่งออก
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {summary.map((card) => (
          <div key={card.label} className="ios-card p-3">
            <p className="text-[11px] font-medium text-ios-label-tertiary">{card.label}</p>
            <p className={cn('mt-0.5 truncate text-lg font-bold', card.tone)}>{card.value}</p>
            <p
              className={cn(
                'mt-0.5 text-[11px]',
                card.change === null
                  ? 'text-ios-label-tertiary'
                  : card.change >= 0
                    ? 'text-ios-green'
                    : 'text-ios-red'
              )}
            >
              {card.change === null
                ? 'เทียบกับปีก่อน'
                : `${card.change >= 0 ? '+' : ''}${card.change.toFixed(1)}% จากปีก่อน`}
            </p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid grid-cols-5">
          <TabsTrigger value="overview" className="px-1 text-[11px] sm:px-3 sm:text-sm">
            ภาพรวม
          </TabsTrigger>
          <TabsTrigger value="income" className="px-1 text-[11px] sm:px-3 sm:text-sm">
            รายรับ
          </TabsTrigger>
          <TabsTrigger value="expense" className="px-1 text-[11px] sm:px-3 sm:text-sm">
            รายจ่าย
          </TabsTrigger>
          <TabsTrigger value="monthly" className="px-1 text-[11px] sm:px-3 sm:text-sm">
            รายเดือน
          </TabsTrigger>
          <TabsTrigger value="compare" className="px-1 text-[11px] sm:px-3 sm:text-sm">
            เทียบปี
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="ios-card p-4">
            <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">รายจ่ายตามหมวด: ปี {year + 543} vs {year - 1 + 543} (Slope)</h3>
            <YearlySlopeChart rows={slopeRows} previousYear={year - 1} currentYear={year} preferences={preferences} />
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {highlights.map((item) => (
              <div key={item.label} className="ios-card p-3">
                <p className="text-[11px] font-medium text-ios-label-tertiary">{item.label}</p>
                <p className="mt-0.5 truncate text-base font-bold text-ios-label-primary">{item.value}</p>
                <p className="mt-0.5 truncate text-[11px] text-ios-label-tertiary">{item.hint}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <PieChart className="h-4 w-4" />
                  รายรับตามหมวด
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DonutChart
                  data={incomeDonut}
                  preferences={preferences}
                  centerLabel="รายรับ"
                  onSelect={(slice) =>
                    openDrilldown({ title: `รายรับ ${slice.name}`, type: 'income', categoryId: slice.id, range })
                  }
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <PieChart className="h-4 w-4" />
                  รายจ่ายตามหมวด
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DonutChart
                  data={expenseDonut}
                  preferences={preferences}
                  centerLabel="รายจ่าย"
                  onSelect={(slice) =>
                    openDrilldown({ title: `รายจ่าย ${slice.name}`, type: 'expense', categoryId: slice.id, range })
                  }
                />
              </CardContent>
            </Card>
          </div>

          <div className="ios-card p-4">
            <h3 className="mb-3 text-sm font-semibold text-ios-label-primary">ปฏิทินการใช้จ่าย</h3>
            <YearHeatmap
              year={year}
              onDayClick={(key) =>
                openDrilldown({ title: `รายการ ${key}`, type: 'all', range: rangeFromKey(key) })
              }
            />
          </div>
        </TabsContent>

        <TabsContent value="income" className="mt-4">
          <CategoryYearTable
            title="รายรับรายปี"
            rows={incomeRows}
            total={income}
            preferences={preferences}
            onRowClick={(row) =>
              openDrilldown({ title: `รายรับ ${row.name}`, type: 'income', categoryId: row.categoryId, range })
            }
          />
        </TabsContent>

        <TabsContent value="expense" className="mt-4">
          <CategoryYearTable
            title="รายจ่ายรายปี"
            rows={expenseRows}
            total={expense}
            preferences={preferences}
            onRowClick={(row) =>
              openDrilldown({ title: `รายจ่าย ${row.name}`, type: 'expense', categoryId: row.categoryId, range })
            }
          />
        </TabsContent>

        <TabsContent value="monthly" className="mt-4 space-y-4">
          <div className="ios-card p-4">
            <h3 className="mb-2 text-sm font-semibold text-ios-label-primary">รายรับ vs รายจ่ายรายเดือน</h3>
            <TrendChart
              data={monthly}
              preferences={preferences}
              height={320}
              onSelect={(key) =>
                openDrilldown({ title: `กระแสเงินสด ${key}`, type: 'all', range: rangeFromKey(key) })
              }
            />
          </div>

          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="เดือน" columnKey="month" sortKey={monthlySortKey} sortDir={monthlySortDir} onSort={toggleMonthlySort} />
                    <SortableTh label="รายรับ" columnKey="income" sortKey={monthlySortKey} sortDir={monthlySortDir} onSort={toggleMonthlySort} align="right" />
                    <SortableTh label="รายจ่าย" columnKey="expense" sortKey={monthlySortKey} sortDir={monthlySortDir} onSort={toggleMonthlySort} align="right" />
                    <SortableTh label="เงินออม" columnKey="savings" sortKey={monthlySortKey} sortDir={monthlySortDir} onSort={toggleMonthlySort} align="right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {sortedMonthly.map((month) => {
                    const saving = month.income - month.expense
                    return (
                      <tr key={month.key ?? month.label}>
                        <td className="px-3 py-2 text-xs font-medium text-ios-label-primary">{month.label}</td>
                        <td className="px-3 py-2 text-right text-xs font-semibold text-ios-green">
                          {formatMoney(month.income, preferences)}
                        </td>
                        <td className="px-3 py-2 text-right text-xs font-semibold text-ios-red">
                          {formatMoney(month.expense, preferences)}
                        </td>
                        <td
                          className={cn(
                            'px-3 py-2 text-right text-xs font-semibold',
                            saving >= 0 ? 'text-ios-blue' : 'text-ios-red'
                          )}
                        >
                          {formatMoney(saving, preferences, { sign: true })}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="compare" className="mt-4">
          <div className="ios-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="ปี" columnKey="year" sortKey={yearSortKey} sortDir={yearSortDir} onSort={toggleYearSort} />
                    <SortableTh label="รายรับ" columnKey="income" sortKey={yearSortKey} sortDir={yearSortDir} onSort={toggleYearSort} align="right" />
                    <SortableTh label="รายจ่าย" columnKey="expense" sortKey={yearSortKey} sortDir={yearSortDir} onSort={toggleYearSort} align="right" />
                    <SortableTh label="เงินออม" columnKey="savings" sortKey={yearSortKey} sortDir={yearSortDir} onSort={toggleYearSort} align="right" />
                    <SortableTh label="อัตราออม" columnKey="rate" sortKey={yearSortKey} sortDir={yearSortDir} onSort={toggleYearSort} align="right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {sortedYearRows.map((row) => (
                    <tr key={row.value} className={cn(row.value === year && 'bg-ios-blue/5')}>
                      <td className="px-3 py-2 text-xs font-bold text-ios-label-primary">{row.value}</td>
                      <td className="px-3 py-2 text-right text-xs font-semibold text-ios-green">
                        {formatMoney(row.income, preferences)}
                      </td>
                      <td className="px-3 py-2 text-right text-xs font-semibold text-ios-red">
                        {formatMoney(row.expense, preferences)}
                      </td>
                      <td className="px-3 py-2 text-right text-xs font-semibold text-ios-blue">
                        {formatMoney(row.savings, preferences, { sign: true })}
                      </td>
                      <td className="px-3 py-2 text-right text-xs font-medium text-ios-purple">{row.rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function CategoryYearTable({
  title,
  rows,
  total,
  preferences,
  onRowClick,
}: {
  title: string
  rows: Array<{ categoryId: string; name: string; amount: number; count: number; color: string; icon: string }>
  total: number
  preferences: Parameters<typeof formatMoney>[1]
  onRowClick: (row: { categoryId: string; name: string }) => void
}) {
  type CategorySortKey = 'name' | 'amount' | 'count' | 'percent'
  const {
    sorted: sortedRows,
    sortKey,
    sortDir,
    toggleSort,
  } = useTableSort(
    rows,
    (row, key: CategorySortKey) => {
      switch (key) {
        case 'name':
          return row.name
        case 'amount':
          return row.amount
        case 'count':
          return row.count
        case 'percent':
          return total > 0 ? row.amount / total : 0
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
        <table className="w-full min-w-[420px]">
          <thead className="bg-ios-bg-secondary dark:bg-gray-900">
            <tr>
              <SortableTh label="หมวดหมู่" columnKey="name" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              <SortableTh label="จำนวนเงิน" columnKey="amount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
              <SortableTh label="รายการ" columnKey="count" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
              <SortableTh label="สัดส่วน" columnKey="percent" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-sm text-ios-label-tertiary">
                  ไม่มีข้อมูลในปีนี้
                </td>
              </tr>
            ) : (
              sortedRows.map((row) => (
                <tr
                  key={row.categoryId}
                  onClick={() => onRowClick(row)}
                  className="cursor-pointer transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                >
                  <td className="px-3 py-2.5 text-xs font-medium text-ios-label-primary">{row.name}</td>
                  <td className="px-3 py-2.5 text-right text-xs font-semibold text-ios-label-primary">
                    {formatMoney(row.amount, preferences)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-xs text-ios-label-secondary">{row.count}</td>
                  <td className="px-3 py-2.5 text-right text-xs text-ios-label-secondary">
                    {total > 0 ? `${((row.amount / total) * 100).toFixed(1)}%` : '0%'}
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
