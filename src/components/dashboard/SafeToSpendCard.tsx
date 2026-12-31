import { ChevronRight, ShieldCheck, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatMoney } from '@/lib/format'
import { CountUp } from '@/components/common/CountUp'
import type { Preferences } from '@/lib/types'

interface SafeToSpendCardProps {
  /** Cash minus everything already committed to cards and loans. */
  value: number
  cash: number
  cardDue: number
  liabilityDue: number
  preferences: Preferences
  onOpen: () => void
}

export function SafeToSpendCard({
  value,
  cash,
  cardDue,
  liabilityDue,
  preferences,
  onOpen,
}: SafeToSpendCardProps) {
  const negative = value < 0
  const Icon = negative ? ShieldAlert : ShieldCheck

  return (
    <div className="ios-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <Icon className={cn('h-4 w-4', negative ? 'text-ios-red' : 'text-ios-green')} />
          เงินใช้ได้จริง
        </h2>
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          ดูเงินสด
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <p
        className={cn(
          'text-2xl font-bold tracking-tight',
          negative ? 'text-ios-red' : 'text-ios-green'
        )}
      >
        <CountUp value={value} format={(next) => formatMoney(next, preferences)} />
      </p>
      <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
        เงินสดหักยอดที่ต้องจ่ายแล้ว
      </p>

      <div className="mt-3 space-y-1 border-t border-ios-gray-5 pt-2 text-[11px] dark:border-gray-800">
        <div className="flex items-center justify-between">
          <span className="text-ios-label-tertiary">เงินสด</span>
          <span className="font-medium text-ios-label-primary">{formatMoney(cash, preferences)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-ios-label-tertiary">หักยอดค้างบัตร</span>
          <span className="font-medium text-ios-red">-{formatMoney(cardDue, preferences)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-ios-label-tertiary">หักหนี้ถึงกำหนด</span>
          <span className="font-medium text-ios-red">-{formatMoney(liabilityDue, preferences)}</span>
        </div>
      </div>

      {negative && (
        <p className="mt-2 rounded-ios bg-ios-red/10 px-2 py-1.5 text-[11px] text-ios-red">
          เงินสดไม่พอสำหรับยอดที่ต้องจ่าย — ควรเลี่ยงรายจ่ายที่ไม่จำเป็น
        </p>
      )}
    </div>
  )
}
