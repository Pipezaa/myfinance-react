import { useMemo } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { addMonths, formatDate, formatMoney, monthKey, monthLabel, parseISODate } from '@/lib/format'
import { LIABILITY_TYPE_LABELS, type Liability } from '@/lib/types'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { useSpecialDrilldown, type SpecialDrilldownRow } from '@/components/common/SpecialDrilldownProvider'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Landmark, Wallet } from 'lucide-react'

interface LiabilityDetailDialogProps {
  liability: Liability | null
  onClose: () => void
  onPay?: (liability: Liability) => void
  onOpenTransaction?: (transactionId: string) => void
}

export function LiabilityDetailDialog({
  liability,
  onClose,
  onPay,
  onOpenTransaction,
}: LiabilityDetailDialogProps) {
  const { accounts, preferences } = useData()
  const { openSpecialDrilldown } = useSpecialDrilldown()

  const payments = useMemo(
    () =>
      (liability?.payments ?? [])
        .map((payment) => ({
          ...payment,
          principal: payment.principal ?? payment.amount,
          interest: payment.interest ?? 0,
        }))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [liability]
  )

  const totalPrincipalPaid = payments.reduce((sum, payment) => sum + payment.principal, 0)
  const totalInterestPaid = payments.reduce((sum, payment) => sum + payment.interest, 0)
  const totalPaid = totalPrincipalPaid + totalInterestPaid

  const openFullPaymentHistory = () => {
    if (!liability) return
    const rows: SpecialDrilldownRow[] = payments.map((payment) => {
      const account = accounts.find((item) => item.id === payment.accountId)
      const grouped = payment.principal > 0 && payment.interest > 0
      return {
        id: payment.id,
        date: payment.date,
        title: `ชำระคืน: ${liability.name}`,
        subtitle: `${account?.name ?? 'บัญชี'} → ${liability.name}`,
        meta: [
          `เงินต้น ${formatMoney(payment.principal, preferences)}`,
          ...(payment.interest > 0 ? [`ดอกเบี้ย ${formatMoney(payment.interest, preferences)}`] : []),
          ...(grouped ? ['2 รายการ'] : []),
        ],
        amount: payment.amount,
        image: liability.image ?? account?.image,
        fallback: '🏦',
        tone: 'transfer',
        transactionId: payment.id,
      }
    })
    rows.sort((a, b) => b.date.localeCompare(a.date))
    openSpecialDrilldown({
      title: `ประวัติการชำระคืน: ${liability.name}`,
      description: `${rows.length} รายการ`,
      totalLabel: 'รวมชำระ',
      total: totalPaid,
      totalTone: 'transfer',
      rows,
      emptyText: 'ยังไม่มีประวัติการชำระคืน',
    })
  }

  const paidPercent =
    liability && liability.principal > 0
      ? Math.min(100, (totalPrincipalPaid / liability.principal) * 100)
      : 0

  type PaymentSortKey = 'date' | 'principal' | 'interest' | 'amount' | 'account'
  const {
    sorted: sortedPayments,
    sortKey: paymentSortKey,
    sortDir: paymentSortDir,
    toggleSort: togglePaymentSort,
  } = useTableSort(
    payments,
    (payment, key: PaymentSortKey) => {
      switch (key) {
        case 'date':
          return payment.date
        case 'principal':
          return payment.principal
        case 'interest':
          return payment.interest
        case 'amount':
          return payment.amount
        case 'account':
          return accounts.find((account) => account.id === payment.accountId)?.name ?? payment.accountId
      }
    },
    'date',
    'desc'
  )

  const chartData = useMemo(() => {
    const groups = new Map<string, { principal: number; interest: number }>()
    payments.forEach((payment) => {
      const key = monthKey(payment.date)
      const current = groups.get(key) ?? { principal: 0, interest: 0 }
      groups.set(key, {
        principal: current.principal + payment.principal,
        interest: current.interest + payment.interest,
      })
    })
    const months = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    const initialPrincipal = liability?.principal ?? 0
    let balance = initialPrincipal

    interface ChartRow {
      key: string
      label: string
      principal?: number
      interest?: number
      remaining?: number
      trend?: number
    }
    const rows: ChartRow[] = []

    const startDate = liability?.startDate
    if (startDate) {
      const startKey = startDate.slice(0, 7)
      const firstPaymentKey = months[0]?.[0] ?? ''
      if (!firstPaymentKey || startKey < firstPaymentKey) {
        rows.push({
          key: `start-${startKey}`,
          label: `เริ่ม ${monthLabel(startKey)}`,
          remaining: balance,
          trend: balance,
        })
      }
    }

    months.forEach(([key, value]) => {
      balance = Math.max(0, balance - value.principal)
      if (Math.abs(balance) < 0.01) balance = 0
      rows.push({
        key,
        label: monthLabel(key),
        principal: value.principal,
        interest: value.interest,
        remaining: balance,
      })
    })

    // Trend line: average monthly principal paid projected into the future (like the original chart)
    if (months.length > 0 && balance > 0) {
      const firstDate = parseISODate(payments[payments.length - 1].date)
      const lastDate = parseISODate(payments[0].date)
      const monthsElapsed =
        (lastDate.getFullYear() - firstDate.getFullYear()) * 12 + (lastDate.getMonth() - firstDate.getMonth())
      const effectiveMonths = Math.max(1, monthsElapsed)
      const avgMonthlyPrincipal = totalPrincipalPaid / effectiveMonths
      if (avgMonthlyPrincipal > 0) {
        const lastRow = rows[rows.length - 1]
        if (lastRow) lastRow.trend = balance
        const lastMonthKey = months[months.length - 1][0]
        const lastMonthStart = parseISODate(`${lastMonthKey}-01`)
        let trendBalance = balance
        let cursor = 0
        while (trendBalance > 0 && cursor < 60) {
          cursor += 1
          trendBalance = Math.max(0, trendBalance - avgMonthlyPrincipal)
          if (Math.abs(trendBalance) < 0.01) trendBalance = 0
          const next = addMonths(lastMonthStart, cursor)
          const key = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
          const existing = rows.find((row) => row.key === key)
          if (existing) {
            existing.trend = trendBalance
          } else {
            rows.push({ key, label: monthLabel(key), trend: trendBalance })
          }
        }
      }
    }

    return rows
  }, [payments, liability, totalPrincipalPaid])

  return (
    <Dialog open={Boolean(liability)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <EntityAvatar
              image={liability?.image}
              fallback={<Landmark className="h-5 w-5 text-ios-red" />}
              color="#ff3b30"
              size="lg"
              shape="rounded"
              alt={liability?.name}
            />
            <div className="min-w-0">
              <DialogTitle className="truncate">รายละเอียด: {liability?.name}</DialogTitle>
              <p className="truncate text-xs text-ios-label-tertiary">
                {liability ? LIABILITY_TYPE_LABELS[liability.type] : ''} • ดอกเบี้ย {liability?.rate ?? 0}% •{' '}
                คงเหลือ {liability ? formatMoney(liability.remaining, preferences) : '-'}
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* Summary cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="ios-card p-3 text-center">
            <p className="text-[11px] font-medium text-ios-label-tertiary">เงินต้นเริ่มต้น</p>
            <p className="mt-1 text-lg font-bold text-ios-label-primary">
              {liability ? formatMoney(liability.principal, preferences) : '-'}
            </p>
          </div>
          <div className="ios-card p-3 text-center">
            <p className="text-[11px] font-medium text-ios-label-tertiary">ชำระเงินต้นแล้ว</p>
            <p className="mt-1 text-lg font-bold text-ios-green">
              {formatMoney(totalPrincipalPaid, preferences)}
            </p>
          </div>
          <div className="ios-card p-3 text-center">
            <p className="text-[11px] font-medium text-ios-label-tertiary">ดอกเบี้ยที่จ่ายแล้ว</p>
            <p className="mt-1 text-lg font-bold text-ios-orange">
              {formatMoney(totalInterestPaid, preferences)}
            </p>
          </div>
        </div>

        {/* Progress */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-ios-label-primary">ความคืบหน้าการชำระเงินต้น</span>
            <span className="font-semibold text-ios-green">{paidPercent.toFixed(2)}%</span>
          </div>
          <Progress value={paidPercent} indicatorClassName="bg-ios-green" className="h-6" />
          <div className="mt-1 flex justify-between text-[11px] text-ios-label-tertiary">
            <span>ชำระแล้ว {formatMoney(totalPrincipalPaid, preferences)}</span>
            <span>
              เหลือ {liability ? formatMoney(liability.remaining, preferences) : '-'}
            </span>
          </div>
        </div>

        {/* Monthly chart */}
        <div>
          <p className="mb-2 text-sm font-semibold text-ios-label-primary">
            การชำระเงินต้นและดอกเบี้ยรายเดือน
          </p>
          {payments.length === 0 ? (
            <div className="flex h-40 items-center justify-center rounded-ios bg-ios-bg-secondary text-sm text-ios-label-tertiary dark:bg-gray-900">
              ยังไม่มีข้อมูลการชำระ — เมื่อชำระเงินจะแสดงกราฟที่นี่
            </div>
          ) : (
            <div className="ios-card min-w-0 p-3">
              <div className="ios-chart w-full" style={{ height: 250 }}>
              <ResponsiveContainer
                key={`${chartData.length}-${chartData[0]?.label ?? ''}-${chartData[chartData.length - 1]?.label ?? ''}`}
                width="100%"
                height="100%"
              >
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
                    axisLine={false}
                    tickLine={false}
                    interval="preserveStartEnd"
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) =>
                      Number(value) >= 1000 ? `${(Number(value) / 1000).toFixed(0)}k` : String(value)
                    }
                  />
                  <Tooltip
                    formatter={(value, name) => {
                      const labels: Record<string, string> = {
                        principal: 'เงินต้นที่ชำระ',
                        interest: 'ดอกเบี้ยที่ชำระ',
                        remaining: 'เงินต้นคงเหลือ',
                        trend: 'แนวโน้ม',
                      }
                      if (value === null || value === undefined) return ['-', labels[String(name)] ?? String(name)]
                      return [formatMoney(Number(value), preferences), labels[String(name)] ?? String(name)]
                    }}
                    contentStyle={{
                      borderRadius: 14,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-popover)',
                      color: 'var(--color-popover-foreground)',
                      fontSize: 12,
                    }}
                  />
                  <Legend
                    formatter={(value) => {
                      const labels: Record<string, string> = {
                        principal: 'เงินต้นที่ชำระ',
                        interest: 'ดอกเบี้ยที่ชำระ',
                        remaining: 'เงินต้นคงเหลือ',
                        trend: 'แนวโน้ม',
                      }
                      return labels[String(value)] ?? String(value)
                    }}
                    wrapperStyle={{ fontSize: 11 }}
                  />
                  <Bar dataKey="principal" fill="var(--color-ios-green)" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={chartData.length <= 80} animationDuration={700} animationEasing="ease-out" />
                  <Bar dataKey="interest" fill="var(--color-ios-orange)" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={chartData.length <= 80} animationDuration={700} animationEasing="ease-out" />
                  <Line
                    type="monotone"
                    dataKey="remaining"
                    stroke="var(--color-ios-blue)"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    connectNulls
                    isAnimationActive={chartData.length <= 80}
                    animationDuration={800}
                    animationEasing="ease-out"
                  />
                  <Line
                    type="monotone"
                    dataKey="trend"
                    stroke="var(--color-ios-purple)"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls
                    isAnimationActive={chartData.length <= 80}
                    animationDuration={800}
                    animationEasing="ease-out"
                  />
                </ComposedChart>
              </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {/* History table */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ios-label-primary">ประวัติการชำระคืน</p>
            {payments.length > 0 && (
              <button
                type="button"
                onClick={openFullPaymentHistory}
                className="text-xs font-medium text-ios-blue"
              >
                ดูทั้งหมด
              </button>
            )}
          </div>
          <div className="ios-card min-w-0 max-h-72 overflow-auto">
            <table className="w-full min-w-[600px]">
              <thead className="sticky top-0 bg-ios-bg-secondary dark:bg-gray-900">
                <tr>
                  <SortableTh label="วันที่ชำระ" columnKey="date" sortKey={paymentSortKey} sortDir={paymentSortDir} onSort={togglePaymentSort} />
                  <SortableTh label="เงินต้น" columnKey="principal" sortKey={paymentSortKey} sortDir={paymentSortDir} onSort={togglePaymentSort} align="right" />
                  <SortableTh label="ดอกเบี้ย" columnKey="interest" sortKey={paymentSortKey} sortDir={paymentSortDir} onSort={togglePaymentSort} align="right" />
                  <SortableTh label="รวม" columnKey="amount" sortKey={paymentSortKey} sortDir={paymentSortDir} onSort={togglePaymentSort} align="right" />
                  <SortableTh label="ชำระจาก" columnKey="account" sortKey={paymentSortKey} sortDir={paymentSortDir} onSort={togglePaymentSort} />
                </tr>
              </thead>
              <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-ios-label-tertiary">
                      ยังไม่มีประวัติการชำระคืน
                    </td>
                  </tr>
                ) : (
                  sortedPayments.map((payment) => {
                    const account = accounts.find((item) => item.id === payment.accountId)
                    const grouped = payment.principal > 0 && payment.interest > 0
                    return (
                      <tr
                        key={payment.id}
                        onClick={onOpenTransaction ? () => onOpenTransaction(payment.id) : undefined}
                        className={cn(
                          onOpenTransaction && 'cursor-pointer transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
                        )}
                        title={onOpenTransaction ? 'คลิกเพื่อดูรายละเอียดรายการ' : undefined}
                      >
                        <td className="whitespace-nowrap px-3 py-2.5 text-xs text-ios-label-secondary">
                          {formatDate(payment.date, preferences)}
                          {grouped && (
                            <span className="ml-1.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 text-[9px] font-medium text-ios-label-secondary dark:bg-gray-800">
                              2 รายการ
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs font-medium text-ios-green">
                          {formatMoney(payment.principal, preferences)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs font-medium text-ios-orange">
                          {formatMoney(payment.interest, preferences)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-xs font-bold text-ios-label-primary">
                          {formatMoney(payment.amount, preferences)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-1.5 text-xs text-ios-label-secondary">
                            <EntityAvatar
                              image={account?.image}
                              fallback="💳"
                              color="#007aff"
                              size="xs"
                              shape="rounded"
                            />
                            {account?.name ?? '-'}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
              {payments.length > 0 && (
                <tfoot className="sticky bottom-0 bg-ios-bg-secondary dark:bg-gray-900">
                  <tr className="text-xs font-bold">
                    <td className="px-3 py-2.5 text-right text-ios-label-secondary">ยอดรวม:</td>
                    <td className="px-3 py-2.5 text-right text-ios-green">
                      {formatMoney(totalPrincipalPaid, preferences)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ios-orange">
                      {formatMoney(totalInterestPaid, preferences)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-ios-label-primary">
                      {formatMoney(totalPaid, preferences)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        <DialogFooter className="justify-between sm:justify-between">
          <Button variant="outline" onClick={onClose}>
            ปิด
          </Button>
          {onPay && (
            <Button
              className={cn('gap-2')}
              disabled={!liability || liability.remaining <= 0}
              onClick={() => {
                if (liability) {
                  onClose()
                  onPay(liability)
                }
              }}
            >
              <Wallet className="h-4 w-4" />
              ชำระเงิน
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
