import { CalendarClock, ChevronRight, Landmark } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatMoney } from '@/lib/format'
import { CountUp } from '@/components/common/CountUp'
import { Progress } from '@/components/ui/progress'
import type { Preferences } from '@/lib/types'

export interface LiabilityDueRow {
  id: string
  name: string
  /** Installment amount due for this period. */
  amount: number
  remaining: number
  rate: number
  dueDate: Date
  daysLeft: number
  paidPercent: number
}

interface LiabilityDueCardProps {
  rows: LiabilityDueRow[]
  total: number
  preferences: Preferences
  onOpen: () => void
}

function dueTone(daysLeft: number): string {
  if (daysLeft <= 3) return 'bg-ios-red/10 text-ios-red'
  if (daysLeft <= 7) return 'bg-ios-orange/10 text-ios-orange'
  return 'bg-ios-purple/10 text-ios-purple'
}

export function LiabilityDueCard({ rows, total, preferences, onOpen }: LiabilityDueCardProps) {
  return (
    <div className="ios-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ios-label-primary">
          <Landmark className="h-4 w-4 text-ios-purple" />
          หนี้ถึงกำหนด
        </h2>
        <button
          type="button"
          onClick={onOpen}
          className="flex items-center gap-1 text-xs font-medium text-ios-blue"
        >
          ไปหน้าหนี้สิน
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-ios-label-tertiary">ไม่มีหนี้ที่ครบกำหนดใน 30 วัน</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 rounded-ios bg-ios-bg-secondary px-3 py-2.5 dark:bg-gray-900">
            <div className="min-w-0">
              <p className="text-[11px] text-ios-label-tertiary">ต้องจ่ายใน 30 วัน</p>
              <p className="text-xl font-bold text-ios-label-primary">
                <CountUp value={total} format={(next) => formatMoney(next, preferences)} />
              </p>
            </div>
            <div className="mini-card-stack shrink-0" aria-hidden="true">
              {rows.slice(0, 3).map((row, index) => (
                <span
                  key={row.id}
                  className="mini-card mini-card-liability"
                  style={{
                    transform: `translate(${index * -5}px, ${index * -4}px) rotate(${index * -4}deg) scale(${1 - index * 0.06})`,
                    opacity: 1 - index * 0.12,
                    zIndex: 10 - index,
                  }}
                >
                  <Landmark className="h-3 w-3" />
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
                className="block w-full py-2 text-left first:pt-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate font-semibold text-ios-label-primary">
                    {row.name}
                  </span>
                  <span className="shrink-0 font-semibold text-ios-label-primary">
                    {formatMoney(row.amount, preferences)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ios-label-tertiary">
                  <CalendarClock className="h-3 w-3" />
                  <span>
                    {row.dueDate.toLocaleDateString('th-TH', { day: '2-digit', month: 'short' })}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 font-medium',
                      row.daysLeft === 0 ? 'bg-ios-red/15 text-ios-red' : dueTone(row.daysLeft)
                    )}
                  >
                    {row.daysLeft < 0
                      ? `เลย ${Math.abs(row.daysLeft)} วัน`
                      : row.daysLeft === 0
                        ? 'วันนี้'
                        : `อีก ${row.daysLeft} วัน`}
                  </span>
                  <span className="ml-auto">
                    ผ่อนแล้ว {Math.min(100, Math.round(row.paidPercent))}%
                  </span>
                </div>
                <Progress
                  value={Math.min(100, row.paidPercent)}
                  label={`ผ่อนแล้ว ${row.name} ${Math.round(row.paidPercent)}%`}
                  indicatorClassName={
                    row.paidPercent >= 80
                      ? 'bg-ios-green'
                      : row.paidPercent >= 40
                        ? 'bg-ios-orange'
                        : 'bg-ios-blue'
                  }
                  className="mt-1.5 h-1"
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
