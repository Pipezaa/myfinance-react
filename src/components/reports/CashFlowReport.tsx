import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { useDrilldown } from './DrilldownProvider'
import { cashFlowStatement, type CashFlowLine, type CashFlowSection, type DateRange } from '@/lib/analytics'
import { formatMoney, formatPrice } from '@/lib/format'
import { WaterfallChart, type WaterfallStep } from '@/components/charts/WaterfallChart'
import { useSpecialDrilldown, type SpecialDrilldownRow } from '@/components/common/SpecialDrilldownProvider'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { ArrowDownRight, ArrowUpRight, Landmark, PiggyBank, Wallet } from 'lucide-react'

interface CashFlowReportProps {
  range: DateRange
  periodLabel: string
}

export function CashFlowReport({ range, periodLabel }: CashFlowReportProps) {
  const data = useData()
  const { preferences } = data
  const { transactions, investmentTransactions, assets, accounts, liabilities } = data
  const { openDrilldown } = useDrilldown()
  const { openSpecialDrilldown } = useSpecialDrilldown()
  const flow = useMemo(() => cashFlowStatement(data, range), [data, range])

  const openCategory = (line: CashFlowLine) => {
    if (!line.categoryId) return
    openDrilldown({
      title: line.name,
      type: line.type === 'inflow' ? 'income' : 'expense',
      categoryId: line.categoryId,
      transactionIds: line.transactionIds,
      range,
    })
  }

  const includeDate = (date: string) => {
    const time = new Date(date).getTime()
    return time >= range.start.getTime() && time <= range.end.getTime()
  }

  const openSpecial = (line: CashFlowLine) => {
    if (!line.recordType || !line.transactionIds?.length) return
    const ids = new Set(line.transactionIds)
    const rows: SpecialDrilldownRow[] = []

    if (line.recordType === 'investment') {
      investmentTransactions
        .filter((tx) => ids.has(tx.id))
        .forEach((tx) => {
          if (!includeDate(tx.date)) return
          const asset = assets.find((item) => item.id === tx.assetId)
          const signed = line.type === 'inflow' ? tx.amount : -tx.amount
          rows.push({
            id: tx.id,
            date: tx.date,
            title: `${tx.type === 'Buy' ? 'ซื้อ' : 'ขาย'} ${asset?.name ?? 'สินทรัพย์'}`,
            subtitle: plainNote(tx.note) || asset?.symbol,
            meta: [
              `${tx.units.toLocaleString('en-US', { maximumFractionDigits: 8 })} หน่วย`,
              `@ ${formatPrice(tx.price, preferences)}`,
              ...(tx.fees > 0 ? [`ค่าธรรมเนียม ${formatMoney(tx.fees, preferences)}`] : []),
            ],
            amount: signed,
            image: asset?.image,
            fallback: '📈',
            tone: tx.type === 'Buy' ? 'expense' : 'income',
            transactionId: tx.linkedTxId,
          })
        })
    } else {
      transactions
        .filter((tx) => ids.has(tx.id))
        .forEach((tx) => {
          if (!includeDate(tx.date)) return
          const from = accounts.find((item) => item.id === tx.accountId)
          const to = accounts.find((item) => item.id === tx.toAccountId)
          const liabilityFrom = liabilities.find((item) => `liability_${item.id}` === tx.accountId)
          const liabilityTo = liabilities.find((item) => `liability_${item.id}` === tx.toAccountId)
          const fromLabel = from?.name ?? liabilityFrom?.name ?? 'บัญชี'
          const toLabel = to?.name ?? liabilityTo?.name ?? 'บัญชี'
          const signed = line.type === 'inflow' ? tx.amount : -tx.amount
          rows.push({
            id: tx.id,
            date: tx.date,
            title: plainNote(tx.note) || line.name,
            subtitle: `${fromLabel} → ${toLabel}`,
            meta: plainNote(tx.note) ? [line.name] : [],
            amount: signed,
            image: to?.image ?? from?.image ?? liabilityFrom?.image ?? liabilityTo?.image,
            fallback: '💳',
            tone: line.type === 'inflow' ? 'income' : 'expense',
            transactionId: tx.id,
          })
        })
    }

    rows.sort((a, b) => b.date.localeCompare(a.date))
    openSpecialDrilldown({
      title: line.name,
      description: `${periodLabel} • ${rows.length} รายการ`,
      totalLabel: line.type === 'inflow' ? 'รวมรับ' : 'รวมจ่าย',
      total: line.amount,
      rows,
      emptyText: 'ไม่มีรายการ',
    })
  }

  const renderSection = (
    title: string,
    icon: ReactNode,
    section: CashFlowSection,
    options: {
      signed?: boolean
      clickable?: boolean
      emptyText: string
      direction?: 'inflow' | 'outflow'
    }
  ) => {
    const isSigned = options.signed ?? false
    const sectionIsOutflow = options.direction === 'outflow'
    const sign = (amount: number) => (isSigned ? (amount >= 0 ? '+' : '') : '')
    return (
      <div className="ios-card p-4">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          {icon}
          {title}
        </h3>
        {section.details.length === 0 ? (
          <p className="py-5 text-center text-sm text-ios-label-tertiary">{options.emptyText}</p>
        ) : (
          <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
            {section.details.map((line) => {
              const clickable =
                Boolean(line.recordType && line.transactionIds?.length) ||
                Boolean(options.clickable && line.categoryId)
              return (
                <li key={line.id}>
                  <button
                    type="button"
                    disabled={!clickable}
                    onClick={() => (line.recordType ? openSpecial(line) : openCategory(line))}
                    className={cn(
                      'flex w-full items-center gap-2.5 py-2.5 text-left text-sm',
                      clickable && 'transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
                    )}
                  >
                    <EntityAvatar
                      image={line.image}
                      fallback={line.type === 'inflow' ? '💰' : '🧾'}
                      color={line.type === 'inflow' ? '#34c759' : '#ff3b30'}
                      size="sm"
                      shape="rounded"
                    />
                    <span className="min-w-0 flex-1 truncate text-ios-label-primary">{line.name}</span>
                    <span
                      className={cn(
                        'shrink-0 font-semibold',
                        (isSigned ? line.amount < 0 : line.type === 'outflow')
                          ? 'text-ios-red'
                          : 'text-ios-green'
                      )}
                    >
                      {sign(line.amount)}
                      {formatMoney(line.amount, preferences)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <div className="mt-3 flex items-center justify-between rounded-ios bg-ios-bg-secondary px-3 py-2.5 dark:bg-gray-900">
          <span className="text-xs font-semibold uppercase tracking-wide text-ios-label-secondary">รวม</span>
          <span
            className={cn(
              'text-base font-bold',
              (isSigned ? section.total < 0 : sectionIsOutflow)
                ? 'text-ios-red'
                : 'text-ios-green'
            )}
          >
            {sign(section.total)}
            {formatMoney(section.total, preferences)}
          </span>
        </div>
      </div>
    )
  }

  const waterfallSteps: WaterfallStep[] = [
    {
      label: 'เงินสดต้นงวด',
      shortLabel: 'ต้นงวด',
      value: flow.startingBalance,
      kind: 'total',
      detail: 'ยอดคงเหลือยกมา',
    },
    {
      label: 'รับดำเนินงาน',
      shortLabel: 'รับ',
      value: flow.operatingInflows.total,
      kind: 'change',
      detail: 'กระแสเงินสดรับจากการดำเนินงาน',
    },
    {
      label: 'จ่ายดำเนินงาน',
      shortLabel: 'จ่าย',
      value: -flow.operatingOutflows.total,
      kind: 'change',
      detail: 'กระแสเงินสดจ่ายจากการดำเนินงาน',
    },
    {
      label: 'กิจกรรมลงทุน',
      shortLabel: 'ลงทุน',
      value: flow.investing.total,
      kind: 'change',
      detail: 'ซื้อ/ขายสินทรัพย์และเงินปันผล',
    },
    {
      label: 'กิจกรรมจัดหาเงิน',
      shortLabel: 'จัดหาเงิน',
      value: flow.financing.total,
      kind: 'change',
      detail: 'ชำระบัตรเครดิต/เงินกู้',
    },
    {
      label: 'เงินสดปลายงวด',
      shortLabel: 'ปลายงวด',
      value: flow.endingBalance,
      kind: 'total',
      detail: 'ยอดคงเหลือยกไป',
    },
  ]

  return (
    <div className="space-y-4">
      <div className="ios-card flex flex-wrap items-center justify-between gap-2 p-3">
        <div>
          <h3 className="text-base font-bold text-ios-label-primary">งบกระแสเงินสด (Cash Flow Statement)</h3>
          <p className="text-xs text-ios-label-tertiary">
            แสดงการเคลื่อนไหวของเงินสดจริง • {periodLabel} • ไม่รวมรายจ่ายบัตรเครดิตที่ยังไม่ชำระ
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span
            className={cn(
              'rounded-full px-3 py-1 font-medium',
              flow.netCashFlow >= 0 ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-red/10 text-ios-red'
            )}
          >
            กระแสเงินสดสุทธิ {formatMoney(flow.netCashFlow, preferences, { sign: true })}
          </span>
          <span className="rounded-full bg-ios-blue/10 px-3 py-1 font-medium text-ios-blue">
            เงินสดปลายงวด {formatMoney(flow.endingBalance, preferences)}
          </span>
        </div>
      </div>

      {/* Cash-flow waterfall (range bars like the original chart) */}
      <div className="ios-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
            <Wallet className="h-4 w-4 text-ios-blue" />
            กระแสเงินสด (Waterfall)
          </p>
          <div className="flex items-center gap-3 text-[10px] text-ios-label-tertiary">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-ios-blue" />
              ยอดคงเหลือ
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-ios-green" />
              เพิ่มขึ้น
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-ios-red" />
              ลดลง
            </span>
          </div>
        </div>

        <WaterfallChart steps={waterfallSteps} preferences={preferences} height={320} />

        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-ios-gray-5 pt-3 dark:border-gray-800">
          <div className="rounded-ios bg-ios-blue/10 p-3">
            <p className="text-[11px] text-ios-label-tertiary">กระแสเงินสดสุทธิ</p>
            <p
              className={cn(
                'text-lg font-bold',
                flow.netCashFlow >= 0 ? 'text-ios-blue' : 'text-ios-red'
              )}
            >
              {formatMoney(flow.netCashFlow, preferences, { sign: true })}
            </p>
          </div>
          <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
            <p className="text-[11px] text-ios-label-tertiary">เงินสดคงเหลือปลายงวด</p>
            <p className="text-lg font-bold text-ios-label-primary">
              {formatMoney(flow.endingBalance, preferences)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {renderSection(
          'กระแสเงินสดรับ (ดำเนินงาน)',
          <ArrowUpRight className="h-4 w-4 text-ios-green" />,
          flow.operatingInflows,
          { emptyText: 'ไม่มีรายรับในช่วงนี้', clickable: true, direction: 'inflow' }
        )}
        {renderSection(
          'กระแสเงินสดจ่าย (ดำเนินงาน)',
          <ArrowDownRight className="h-4 w-4 text-ios-red" />,
          flow.operatingOutflows,
          { emptyText: 'ไม่มีรายจ่ายในช่วงนี้', clickable: true, direction: 'outflow' }
        )}
        {renderSection(
          'กระแสเงินสดจากกิจกรรมลงทุน',
          <PiggyBank className="h-4 w-4 text-ios-purple" />,
          flow.investing,
          { signed: true, emptyText: 'ไม่มีรายการลงทุนในช่วงนี้' }
        )}
        {renderSection(
          'กระแสเงินสดจากกิจกรรมจัดหาเงิน',
          <Landmark className="h-4 w-4 text-ios-orange" />,
          flow.financing,
          { signed: true, emptyText: 'ไม่มีรายการจัดหาเงินในช่วงนี้' }
        )}
      </div>

      <p className="text-center text-[11px] text-ios-label-tertiary">
        รายจ่ายบัตรเครดิตจะนับตอนชำระบิล • เงินปันผลนับครั้งเดียว • รายการโอนระหว่างบัญชีเงินสดไม่นับ • คลิกหมวดหมู่เพื่อดูรายการ (drilldown)
      </p>
    </div>
  )
}
