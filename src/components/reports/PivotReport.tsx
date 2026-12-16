import { Fragment, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import type { DateRange } from '@/lib/analytics'
import { formatMoney, monthLabel } from '@/lib/format'
import { buildPivot, type PivotContribution, type PivotGroupBy, type PivotRow, type PivotReportType } from '@/lib/pivot'
import { useSpecialDrilldown, type SpecialDrilldownRow } from '@/components/common/SpecialDrilldownProvider'
import { AnimatedSegmentedControl } from '@/components/common/AnimatedSegmentedControl'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { ChevronRight, Table2 } from 'lucide-react'

interface PivotReportProps {
  range: DateRange
  periodLabel: string
}

const TYPE_OPTIONS = [
  { value: 'pl', label: 'กำไรขาดทุน' },
  { value: 'cashflow', label: 'กระแสเงินสด' },
]

const GROUP_OPTIONS = [
  { value: 'month', label: 'รายเดือน' },
  { value: 'year', label: 'รายปี' },
]

export function PivotReport({ range, periodLabel }: PivotReportProps) {
  const data = useData()
  const { transactions, categories, accounts, payees, preferences } = data
  const { openSpecialDrilldown } = useSpecialDrilldown()

  const [reportType, setReportType] = useState<PivotReportType>('pl')
  const [groupBy, setGroupBy] = useState<PivotGroupBy>('month')

  const pivot = useMemo(
    () => buildPivot({ transactions, categories, accounts, payees }, range, reportType, groupBy),
    [transactions, categories, accounts, payees, range, reportType, groupBy]
  )

  const { rows, columns, columnTotals, grandTotal } = pivot

  const periodLabelFor = (key: string) =>
    groupBy === 'month' ? monthLabel(key) : `พ.ศ. ${Number(key) + 543}`

  const toneOf = (value: number) =>
    value > 0 ? 'income' : value < 0 ? 'expense' : 'neutral'

  const toSpecialRows = (contributions: PivotContribution[]): SpecialDrilldownRow[] =>
    contributions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((item) => ({
        id: item.id,
        date: item.date,
        title: item.title,
        subtitle: item.subtitle,
        amount: item.amount,
        image: item.image,
        fallback: item.fallback ?? (reportType === 'pl' ? '🏷️' : '🏦'),
        tone: item.amount >= 0 ? 'income' : 'expense',
        transactionId: item.transactionId,
      }))

  const openCell = (row: PivotRow, column: string) => {
    const contributions = row.contributions[column] ?? []
    if (contributions.length === 0) return
    const value = row.values[column] ?? 0
    openSpecialDrilldown({
      title: `${row.name} • ${periodLabelFor(column)}`,
      description: `${contributions.length} รายการ • ${periodLabel}`,
      totalLabel: 'ยอดรวม',
      total: value,
      totalTone: toneOf(value),
      rows: toSpecialRows(contributions),
      emptyText: 'ไม่มีรายการในช่องนี้',
    })
  }

  const openRow = (row: PivotRow) => {
    const contributions = Object.values(row.contributions).flat()
    if (contributions.length === 0) return
    openSpecialDrilldown({
      title: row.name,
      description: `${contributions.length} รายการ • ${periodLabel}`,
      totalLabel: 'ยอดรวม',
      total: row.total,
      totalTone: toneOf(row.total),
      rows: toSpecialRows(contributions),
      emptyText: 'ไม่มีรายการ',
    })
  }

  const cellClass = (value: number) =>
    cn(
      'rounded-md px-1.5 py-0.5 tabular-nums',
      value > 0
        ? 'text-ios-green'
        : value < 0
          ? 'text-ios-red'
          : 'text-ios-label-tertiary'
    )

  return (
    <div className="ios-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-ios-gray-5 p-4 dark:border-gray-800">
        <AnimatedSegmentedControl
          options={TYPE_OPTIONS}
          value={reportType}
          onChange={(value) => setReportType(value as PivotReportType)}
        />
        <AnimatedSegmentedControl
          options={GROUP_OPTIONS}
          value={groupBy}
          onChange={(value) => setGroupBy(value as PivotGroupBy)}
        />
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-ios-label-tertiary">
          <Table2 className="h-3.5 w-3.5" />
          {rows.length} แถว • {columns.length} คอลัมน์
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 p-10 text-center">
          <Table2 className="h-6 w-6 text-ios-label-tertiary" />
          <p className="text-sm text-ios-label-tertiary">ไม่พบข้อมูลในช่วงเวลานี้</p>
        </div>
      ) : (
        <div className="max-h-[72vh] overflow-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-30 min-w-[160px] border-b border-ios-gray-5 bg-ios-card px-3 py-2.5 text-left text-[11px] font-semibold text-ios-label-tertiary dark:border-gray-800">
                  {reportType === 'pl' ? 'หมวดหมู่' : 'บัญชี'}
                </th>
                {columns.map((column) => (
                  <th
                    key={column}
                    className="sticky top-0 z-20 whitespace-nowrap border-b border-ios-gray-5 bg-ios-card px-3 py-2.5 text-right text-[11px] font-semibold text-ios-label-tertiary dark:border-gray-800"
                  >
                    {periodLabelFor(column)}
                  </th>
                ))}
                <th className="sticky top-0 z-20 whitespace-nowrap border-b border-l border-ios-gray-5 bg-ios-card px-3 py-2.5 text-right text-[11px] font-semibold text-ios-label-secondary dark:border-gray-800">
                  รวม
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const previous = rows[index - 1]
                const showGroupHeader =
                  reportType === 'pl' && (!previous || previous.group !== row.group)
                return (
                  <Fragment key={row.id}>
                    {showGroupHeader && (
                      <tr>
                        <td
                          colSpan={columns.length + 2}
                          className="border-b border-ios-gray-5 bg-ios-bg-secondary/60 px-3 py-1.5 text-[11px] font-semibold text-ios-label-secondary dark:border-gray-800 dark:bg-gray-900/60"
                        >
                          {row.group === 'Income' ? 'รายรับ' : 'รายจ่าย'}
                        </td>
                      </tr>
                    )}
                    <tr className="group/row">
                      <td className="sticky left-0 z-10 border-b border-ios-gray-5 bg-ios-card px-2 py-1.5 dark:border-gray-800">
                        <button
                          type="button"
                          onClick={() => openRow(row)}
                          className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                          title="ดูรายการทั้งหมดของแถวนี้"
                        >
                          <EntityAvatar
                            image={row.image}
                            fallback={reportType === 'pl' ? '🏷️' : '🏦'}
                            size="xs"
                            shape="rounded"
                          />
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-ios-label-primary">
                            {row.name}
                          </span>
                          <ChevronRight className="h-3 w-3 shrink-0 text-ios-label-tertiary opacity-0 transition-opacity group-hover/row:opacity-100" />
                        </button>
                      </td>
                      {columns.map((column) => {
                        const value = row.values[column] ?? 0
                        return (
                          <td
                            key={column}
                            className="whitespace-nowrap border-b border-ios-gray-5 px-2 py-1.5 text-right dark:border-gray-800"
                          >
                            {value !== 0 ? (
                              <button
                                type="button"
                                onClick={() => openCell(row, column)}
                                className={cn(
                                  cellClass(value),
                                  'transition-colors hover:bg-ios-blue/10'
                                )}
                                title="ดูรายละเอียดช่องนี้"
                              >
                                {formatMoney(value, preferences)}
                              </button>
                            ) : (
                              <span className="px-1.5 text-ios-label-tertiary">–</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="whitespace-nowrap border-b border-l border-ios-gray-5 px-3 py-1.5 text-right font-semibold dark:border-gray-800">
                        <button
                          type="button"
                          onClick={() => openRow(row)}
                          className={cn(cellClass(row.total), 'font-semibold')}
                        >
                          {formatMoney(row.total, preferences)}
                        </button>
                      </td>
                    </tr>
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="sticky bottom-0 left-0 z-30 border-t border-ios-gray-5 bg-ios-bg-secondary/80 px-3 py-2.5 text-[11px] font-semibold text-ios-label-secondary backdrop-blur dark:border-gray-800 dark:bg-gray-900/80">
                  รวมทั้งสิ้น
                </td>
                {columns.map((column) => {
                  const value = columnTotals[column] ?? 0
                  return (
                    <td
                      key={column}
                      className={cn(
                        'sticky bottom-0 z-20 whitespace-nowrap border-t border-ios-gray-5 bg-ios-bg-secondary/80 px-3 py-2.5 text-right text-xs font-semibold backdrop-blur dark:border-gray-800 dark:bg-gray-900/80',
                        cellClass(value)
                      )}
                    >
                      {formatMoney(value, preferences)}
                    </td>
                  )
                })}
                <td
                  className={cn(
                    'sticky bottom-0 z-20 whitespace-nowrap border-l border-t border-ios-gray-5 bg-ios-bg-secondary/90 px-3 py-2.5 text-right text-sm font-bold backdrop-blur dark:border-gray-800 dark:bg-gray-900/90',
                    cellClass(grandTotal)
                  )}
                >
                  {formatMoney(grandTotal, preferences)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  )
}
