import { useNavigate } from 'react-router-dom'
import { ChevronRight, Landmark } from 'lucide-react'
import { useData } from '@/lib/store'
import { accountBalance, creditUsed } from '@/lib/analytics'
import { formatMoney } from '@/lib/format'

const SEGMENT_COLORS = ['#2bb8d0', '#ff9f6b', '#7d9cff', '#2dd4a7', '#9fb6c6']

/** Kinlo-style dark "money in the bank" summary card for the dashboard. */
export function BankSummaryCard() {
  const data = useData()
  const { accounts, liabilities, preferences } = data
  const navigate = useNavigate()

  const cashAccounts = accounts
    .filter(
      (account) =>
        account.status === 'Active' && account.type !== 'credit' && account.type !== 'investment'
    )
    .map((account) => ({ ...account, balance: accountBalance(data, account.id) }))
    .sort((a, b) => b.balance - a.balance)
  const totalCash = cashAccounts.reduce((sum, account) => sum + account.balance, 0)
  const positiveAccounts = cashAccounts.filter((account) => account.balance > 0)
  const segmentBase = positiveAccounts.reduce((sum, account) => sum + account.balance, 0) || 1
  const creditDebt = accounts
    .filter((account) => account.type === 'credit')
    .reduce((sum, account) => sum + Math.max(0, creditUsed(data, account.id)), 0)
  const debtTotal = liabilities
    .filter((item) => item.status === 'Active')
    .reduce((sum, item) => sum + Math.max(0, item.remaining), 0)

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden rounded-ios-xl p-4 text-white shadow-ios-lg"
      style={{
        backgroundImage: 'linear-gradient(140deg, #14384a 0%, #0d2435 52%, #0a1826 100%)',
      }}
    >
      <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[#2bb8d0]/25 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#ff9f6b]/15 blur-2xl" />

      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">
            เงินในบัญชี
          </p>
          <p className="mt-0.5 text-xs text-white/70">
            {cashAccounts.length} บัญชีเงินสด/ธนาคารที่ใช้งาน
          </p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white ring-1 ring-white/15">
          <Landmark className="h-4 w-4" />
        </span>
      </div>

      <p className="relative mt-3 truncate text-2xl font-bold tracking-tight sm:text-[26px]">
        {formatMoney(totalCash, preferences)}
      </p>

      {positiveAccounts.length > 0 && (
        <div className="relative mt-2.5 flex h-2.5 overflow-hidden rounded-full bg-white/10">
          {positiveAccounts.map((account, index) => (
            <span
              key={account.id}
              title={`${account.name}: ${formatMoney(account.balance, preferences)}`}
              style={{
                width: `${(account.balance / segmentBase) * 100}%`,
                backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
              }}
            />
          ))}
        </div>
      )}

      <div className="relative mt-3 min-h-0 flex-1 space-y-1.5">
        {cashAccounts.length === 0 ? (
          <p className="text-xs text-white/60">ยังไม่มีบัญชีเงินสดหรือธนาคาร</p>
        ) : (
          cashAccounts.slice(0, 3).map((account, index) => (
            <div key={account.id} className="flex items-center gap-2 text-[11px]">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }}
              />
              <span className="min-w-0 flex-1 truncate text-white/75">{account.name}</span>
              <span className="shrink-0 font-semibold tabular-nums text-white">
                {formatMoney(account.balance, preferences)}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="relative mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => navigate('/credit-cards')}
          className="rounded-xl bg-white/10 p-2.5 text-left ring-1 ring-white/10 transition-colors hover:bg-white/15"
        >
          <span className="block text-[10px] text-white/60">บัตรเครดิตคงค้าง</span>
          <span className="mt-0.5 block truncate text-sm font-bold tabular-nums">
            {formatMoney(creditDebt, preferences)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/liabilities')}
          className="rounded-xl bg-white/10 p-2.5 text-left ring-1 ring-white/10 transition-colors hover:bg-white/15"
        >
          <span className="block text-[10px] text-white/60">หนี้สินคงเหลือ</span>
          <span className="mt-0.5 block truncate text-sm font-bold tabular-nums">
            {formatMoney(debtTotal, preferences)}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => navigate('/masters?tab=account')}
        className="relative mt-2 flex items-center justify-center gap-1 rounded-full bg-white/10 py-1.5 text-[11px] font-semibold text-white/90 transition-colors hover:bg-white/15"
      >
        จัดการบัญชี
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
