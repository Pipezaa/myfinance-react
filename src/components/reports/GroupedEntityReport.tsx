import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import type { DateRange } from '@/lib/analytics'
import { formatMoney } from '@/lib/format'
import { useDrilldown } from './DrilldownProvider'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { Users } from 'lucide-react'

interface GroupedEntityReportProps {
  entity: 'tag' | 'payee'
  range: DateRange
  periodLabel: string
}

interface EntityRow {
  id: string
  name: string
  image?: string
  income: number
  expense: number
  count: number
  ids: string[]
}

/**
 * Mirrors Code.gs `generateIncomeExpenseByTagReport` / `...ByPayeeReport`:
 * income/expense per tag (a transaction counts under every tag) or per payee.
 */
export function GroupedEntityReport({ entity, range, periodLabel }: GroupedEntityReportProps) {
  const data = useData()
  const { transactions, tags, payees, preferences } = data
  const { openDrilldown } = useDrilldown()

  const { rows, totals } = useMemo(() => {
    const start = range.start.getTime()
    const end = range.end.getTime()
    const tagById = new Map(tags.map((tag) => [tag.id, tag]))
    const payeeById = new Map(payees.map((payee) => [payee.id, payee]))
    const map = new Map<string, EntityRow>()
    let totalIncome = 0
    let totalExpense = 0

    transactions.forEach((tx) => {
      if (tx.type !== 'income' && tx.type !== 'expense') return
      const time = new Date(tx.date).getTime()
      if (Number.isNaN(time) || time < start || time > end) return

      if (entity === 'tag') {
        const ids = (tx.tagIds ?? []).filter((id) => tagById.has(id))
        if (ids.length === 0) return
        if (tx.type === 'income') totalIncome += tx.amount
        else totalExpense += tx.amount

        ids.forEach((id) => {
          const tag = tagById.get(id)!
          const row = map.get(id) ?? { id, name: tag.name, image: tag.image, income: 0, expense: 0, count: 0, ids: [] }
          if (tx.type === 'income') row.income += tx.amount
          else row.expense += tx.amount
          row.count += 1
          if (!row.ids.includes(tx.id)) row.ids.push(tx.id)
          map.set(id, row)
        })
        return
      }

      const id = tx.payeeId ?? 'unknown'
      const payee = tx.payeeId ? payeeById.get(tx.payeeId) : undefined
      const row =
        map.get(id) ?? {
          id,
          name: payee?.name ?? 'ไม่ระบุผู้รับ/จ่าย',
          image: payee?.image,
          income: 0,
          expense: 0,
          count: 0,
          ids: [],
        }
      if (tx.type === 'income') {
        row.income += tx.amount
        totalIncome += tx.amount
      } else {
        row.expense += tx.amount
        totalExpense += tx.amount
      }
      row.count += 1
      if (!row.ids.includes(tx.id)) row.ids.push(tx.id)
      map.set(id, row)
    })

    return {
      rows: [...map.values()].sort(
        (a, b) => b.income + b.expense - (a.income + a.expense)
      ),
      totals: { income: totalIncome, expense: totalExpense, net: totalIncome - totalExpense },
    }
  }, [transactions, tags, payees, range, entity])

  const openRow = (row: EntityRow) => {
    openDrilldown({
      title: entity === 'tag' ? `#${row.name}` : row.name,
      type: 'all',
      tagId: entity === 'tag' ? row.id : undefined,
      payeeId: entity === 'payee' && row.id !== 'unknown' ? row.id : undefined,
      transactionIds: row.ids,
      range,
    })
  }

  return (
    <div className="space-y-4">
      <div className="ios-card flex flex-wrap items-center gap-2 p-3">
        <span className="text-[11px] text-ios-label-tertiary">
          รวมตาม{entity === 'tag' ? 'แท็ก' : 'ผู้รับ/จ่าย'}
        </span>
        <span className="rounded-full bg-ios-green/10 px-2.5 py-1 text-[11px] font-semibold text-ios-green">
          รับ {formatMoney(totals.income, preferences)}
        </span>
        <span className="rounded-full bg-ios-red/10 px-2.5 py-1 text-[11px] font-semibold text-ios-red">
          จ่าย {formatMoney(totals.expense, preferences)}
        </span>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-[11px] font-semibold',
            totals.net >= 0 ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-red/10 text-ios-red'
          )}
        >
          สุทธิ {formatMoney(totals.net, preferences, { sign: true })}
        </span>
      </div>

      <div className="ios-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ios-gray-5 p-4 dark:border-gray-800">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
              <Users className="h-4 w-4 text-ios-blue" />
              {entity === 'tag' ? 'รายรับ-รายจ่ายตามแท็ก' : 'รายรับ-รายจ่ายตามผู้รับ/จ่าย'}
            </h3>
            <p className="text-[10px] text-ios-label-tertiary">{periodLabel} • {rows.length} รายการ</p>
          </div>
          <span className="text-[11px] text-ios-label-tertiary">คลิกแถวเพื่อดูรายการ</span>
        </div>

        {rows.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-ios-label-tertiary">
            ไม่พบข้อมูลในช่วงเวลาที่เลือก
          </p>
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-20 border-b border-ios-gray-5 bg-ios-card px-3 py-2.5 text-left text-[11px] font-semibold text-ios-label-tertiary dark:border-gray-800">
                    {entity === 'tag' ? 'แท็ก' : 'ผู้รับ/จ่าย'}
                  </th>
                  <th className="sticky top-0 z-10 border-b border-ios-gray-5 bg-ios-card px-3 py-2.5 text-right text-[11px] font-semibold text-ios-green dark:border-gray-800">
                    รายรับ
                  </th>
                  <th className="sticky top-0 z-10 border-b border-ios-gray-5 bg-ios-card px-3 py-2.5 text-right text-[11px] font-semibold text-ios-red dark:border-gray-800">
                    รายจ่าย
                  </th>
                  <th className="sticky top-0 z-10 border-b border-ios-gray-5 bg-ios-card px-3 py-2.5 text-right text-[11px] font-semibold text-ios-label-secondary dark:border-gray-800">
                    สุทธิ
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const net = row.income - row.expense
                  return (
                    <tr
                      key={row.id}
                      onClick={() => openRow(row)}
                      className="cursor-pointer transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                    >
                      <td className="sticky left-0 z-10 border-b border-ios-gray-5 bg-ios-card px-3 py-2 dark:border-gray-800">
                        <span className="flex items-center gap-2">
                          <EntityAvatar
                            image={row.image}
                            fallback={entity === 'tag' ? '🏷️' : '🏪'}
                            size="xs"
                            shape="rounded"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-medium text-ios-label-primary">
                              {entity === 'tag' ? `#${row.name}` : row.name}
                            </span>
                            <span className="text-[10px] text-ios-label-tertiary">{row.count} รายการ</span>
                          </span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap border-b border-ios-gray-5 px-3 py-2 text-right text-xs text-ios-green dark:border-gray-800">
                        {row.income > 0 ? formatMoney(row.income, preferences) : '–'}
                      </td>
                      <td className="whitespace-nowrap border-b border-ios-gray-5 px-3 py-2 text-right text-xs text-ios-red dark:border-gray-800">
                        {row.expense > 0 ? formatMoney(row.expense, preferences) : '–'}
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap border-b border-ios-gray-5 px-3 py-2 text-right text-xs font-semibold dark:border-gray-800',
                          net >= 0 ? 'text-ios-green' : 'text-ios-red'
                        )}
                      >
                        {formatMoney(net, preferences, { sign: true })}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
