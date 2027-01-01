import { useMemo } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { balanceSheet } from '@/lib/analytics'
import { useData } from '@/lib/store'
import { formatCompact, formatMoney, monthLabel } from '@/lib/format'

/** Stacked area of assets (cash / investments) vs liabilities with net-worth line, last 12 months. */
export function NetWorthComposition({ months = 12 }: { months?: number }) {
  const data = useData()
  const { preferences } = data

  const rows = useMemo(() => {
    const now = new Date()
    return Array.from({ length: months }, (_, index) => {
      const offset = months - 1 - index
      // Snapshots are taken at each month end; the current month is clamped to
      // today so future-dated rows are not counted yet.
      const date =
        offset === 0
          ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
          : new Date(now.getFullYear(), now.getMonth() - offset + 1, 0, 23, 59, 59, 999)
      const sheet = balanceSheet(data, date)
      const cash = sheet.assets.filter((item) => item.kind === 'account').reduce((sum, item) => sum + item.value, 0)
      const investments = sheet.assets.filter((item) => item.kind === 'asset').reduce((sum, item) => sum + item.value, 0)
      const liabilities = sheet.totalLiabilities
      return {
        label: monthLabel(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`),
        cash: Math.max(0, Math.round(cash)),
        investments: Math.max(0, Math.round(investments)),
        debt: -Math.round(liabilities),
        equity: Math.round(sheet.equity),
      }
    })
  }, [data, months])

  const hasData = rows.some((row) => row.cash > 0 || row.investments > 0 || row.debt < 0)
  const first = rows[0]
  const last = rows[rows.length - 1]
  const change = last && first ? last.equity - first.equity : 0
  const changePercent = first && first.equity !== 0 ? (change / Math.abs(first.equity)) * 100 : null

  return (
    <div className="ios-card p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-ios-label-primary">องค์ประกอบความมั่งคั่งย้อนหลัง {months} เดือน</h3>
        <p className="text-[11px] text-ios-label-tertiary">
          เงินสด + ลงทุน − หนี้สิน/บัตร = สุทธิ • เส้นน้ำเงินใช้สเกลขวาอัตโนมัติ
        </p>
      </div>
      {!hasData ? (
        <p className="py-10 text-center text-sm text-ios-label-tertiary">ยังไม่มีข้อมูลพอสำหรับแสดงองค์ประกอบความมั่งคั่ง</p>
      ) : (
        <div className="ios-chart" style={{ height: 280 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <defs>
                <linearGradient id="nwc-cash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-ios-green)" stopOpacity={0.85} />
                  <stop offset="100%" stopColor="var(--color-ios-green)" stopOpacity={0.35} />
                </linearGradient>
                <linearGradient id="nwc-inv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-ios-purple)" stopOpacity={0.85} />
                  <stop offset="100%" stopColor="var(--color-ios-purple)" stopOpacity={0.35} />
                </linearGradient>
                <linearGradient id="nwc-debt" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor="var(--color-ios-red)" stopOpacity={0.7} />
                  <stop offset="100%" stopColor="var(--color-ios-red)" stopOpacity={0.25} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="assets" tickFormatter={(value) => formatCompact(Number(value), preferences)} tick={{ fontSize: 10, fill: 'var(--color-ios-label-tertiary)' }} axisLine={false} tickLine={false} />
              {/* Net-worth line uses its own auto-scaled right axis so its movement stays visible even when assets are large. */}
              <YAxis yAxisId="equity" orientation="right" domain={['auto', 'auto']} hide />
              <Tooltip
                formatter={(value, name) => [
                  formatMoney(Math.abs(Number(value)), preferences),
                  name === 'cash' ? 'เงินสด/บัญชี' : name === 'investments' ? 'เงินลงทุน' : name === 'debt' ? 'หนี้สิน/บัตร' : 'ความมั่งคั่งสุทธิ',
                ]}
                contentStyle={{ borderRadius: 14, border: '1px solid var(--color-border)', background: 'var(--color-popover)', color: 'var(--color-popover-foreground)', fontSize: 12 }}
              />
              <Area yAxisId="assets" type="monotone" dataKey="cash" stackId="assets" stroke="var(--color-ios-green)" fill="url(#nwc-cash)" strokeWidth={1.5} />
              <Area yAxisId="assets" type="monotone" dataKey="investments" stackId="assets" stroke="var(--color-ios-purple)" fill="url(#nwc-inv)" strokeWidth={1.5} />
              <Area yAxisId="assets" type="monotone" dataKey="debt" stackId="debt" stroke="var(--color-ios-red)" fill="url(#nwc-debt)" strokeWidth={1.5} />
              <Line yAxisId="equity" type="monotone" dataKey="equity" name="equity" stroke="var(--color-ios-blue)" strokeWidth={2.6} dot={{ r: 2.5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      {hasData && last && first && (
        <p className="mt-2 text-[11px] text-ios-label-tertiary">
          สุทธิ {first.label} {formatMoney(first.equity, preferences)} → {last.label}{' '}
          <span className="font-semibold text-ios-label-primary">{formatMoney(last.equity, preferences)}</span>
          {' '}
          <span className={change >= 0 ? 'font-semibold text-ios-green' : 'font-semibold text-ios-red'}>
            ({change >= 0 ? '+' : '−'}
            {formatMoney(Math.abs(change), preferences)}
            {changePercent !== null ? ` • ${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(1)}%` : ''})
          </span>
          {' • '}คำนวณจากยอดบัญชี + มูลค่าลงทุน − หนี้สิน/บัตร ณ สิ้นแต่ละเดือน (เดือนปัจจุบันถึงวันนี้)
        </p>
      )}
    </div>
  )
}
