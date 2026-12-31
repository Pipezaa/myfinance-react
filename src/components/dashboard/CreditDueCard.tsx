import { CalendarClock, ChevronRight, CreditCard } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatMoney } from '@/lib/format'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CountUp } from '@/components/common/CountUp'
import type { Preferences } from '@/lib/types'

export interface CreditDueRow {
  id: string
  name: string
  image?: string
  /** Statement balance that must be paid this cycle. */
  amount: number
  unbilled: number
  dueDate: Date
  daysLeft: number
  limit: number
}

interface CreditDueCardProps {
  rows: CreditDueRow[]
  total: number
  preferences: Preferences
  onOpen: () => void
}

/** How soon the bill is due decides the tone of the countdown pill. */
function dueTone(daysLeft: number): string {
  if (daysLeft <= 3) return 'bg-ios-red/10 text-ios-red'
  if (daysLeft <= 7) return 'bg-ios-orange/10 text-ios-orange'
  return 'bg-ios-blue/10 text-ios-blue'
}

export function CreditDueCard({ rows, total, preferences, onOpen }: CreditDueCardProps) {
  return (
    <div className="ios-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <CreditCard className="h-4 w-4 text-ios-blue" />
          บัตรครบกำหนด
        </h2>
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          ไปหน้าบัตร
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-ios-label-tertiary">ไม่มีบัตรที่มียอดค้างชำระ</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 rounded-ios bg-ios-bg-secondary px-3 py-2.5 dark:bg-gray-900">
            <div className="min-w-0">
              <p className="text-[11px] text-ios-label-tertiary">ยอดที่ต้องชำระรอบนี้</p>
              <p className="text-xl font-bold text-ios-label-primary">
                <CountUp value={total} format={(next) => formatMoney(next, preferences)} />
              </p>
            </div>
            <div className="mini-card-stack shrink-0" aria-hidden="true">
              {rows.slice(0, 3).map((row, index) => (
                <span
                  key={row.id}
                  className="mini-card"
                  style={{
                    transform: `translate(${index * -5}px, ${index * -4}px) rotate(${index * -4}deg) scale(${1 - index * 0.06})`,
                    opacity: 1 - index * 0.12,
                    zIndex: 10 - index,
                  }}
                >
                  <CreditCard className="h-3 w-3" />
                </span>
              ))}
            </div>
          </div>

          <div className="mt-2 divide-y divide-ios-gray-5 dark:divide-gray-800">
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={onOpen}
                className="flex w-full items-center gap-2.5 py-2 text-left first:pt-1"
              >
                <EntityAvatar
                  image={row.image}
                  fallback={<CreditCard className="h-3.5 w-3.5" />}
                  color="#007aff"
                  size="sm"
                  shape="rounded"
                  alt={row.name}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-ios-label-primary">
                    {row.name}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] text-ios-label-tertiary">
                    <CalendarClock className="h-3 w-3" />
                    {row.dueDate.toLocaleDateString('th-TH', {
                      day: '2-digit',
                      month: 'short',
                    })}
                    {row.unbilled > 0.005 && ` • รอบใหม่ ${formatMoney(row.unbilled, preferences)}`}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-xs font-semibold text-ios-label-primary">
                    {formatMoney(row.amount, preferences)}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 inline-block rounded-full px-1.5 text-[10px] font-medium',
                      row.daysLeft === 0 ? 'bg-ios-red/15 text-ios-red' : dueTone(row.daysLeft)
                    )}
                  >
                    {row.daysLeft < 0
                      ? `เลยกำหนด ${Math.abs(row.daysLeft)} วัน`
                      : row.daysLeft === 0
                        ? 'ครบกำหนดวันนี้'
                        : `อีก ${row.daysLeft} วัน`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
