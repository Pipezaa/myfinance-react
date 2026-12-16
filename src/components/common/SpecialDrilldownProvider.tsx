import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { formatMoney } from '@/lib/format'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDate } from '@/lib/format'
import type { Transaction } from '@/lib/types'

export type SpecialDrilldownTone = 'income' | 'expense' | 'transfer' | 'neutral'

export interface SpecialDrilldownRow {
  id: string
  date: string
  title: string
  subtitle?: string
  meta?: string[]
  amount: number
  image?: string
  fallback?: string
  tone?: SpecialDrilldownTone
  /** Open this transaction in the standard detail dialog when the row is clicked. */
  transactionId?: string
}

export interface SpecialDrilldownPayload {
  title: string
  description?: string
  totalLabel?: string
  total: number
  totalTone?: SpecialDrilldownTone
  rows: SpecialDrilldownRow[]
  emptyText?: string
}

interface SpecialDrilldownContextValue {
  openSpecialDrilldown: (payload: SpecialDrilldownPayload) => void
}

interface SpecialDrilldownStateValue {
  payload: SpecialDrilldownPayload | null
  close: () => void
}

const SpecialDrilldownContext = createContext<SpecialDrilldownContextValue | null>(null)
const SpecialDrilldownStateContext = createContext<SpecialDrilldownStateValue | null>(null)

const TONE_CLASS: Record<SpecialDrilldownTone, string> = {
  income: 'text-ios-green',
  expense: 'text-ios-red',
  transfer: 'text-ios-blue',
  neutral: 'text-ios-label-primary',
}

const TOTAL_TONE_CLASS: Record<SpecialDrilldownTone, string> = {
  income: 'bg-ios-green/10 text-ios-green',
  expense: 'bg-ios-red/10 text-ios-red',
  transfer: 'bg-ios-blue/10 text-ios-blue',
  neutral: 'bg-ios-bg-secondary text-ios-label-primary dark:bg-gray-800',
}

/**
 * Reusable drilldown for non-transaction data (investment trades, credit-card
 * payments, loan proceeds/repayments, etc.). Rows can open their linked
 * transaction detail while keeping the list open underneath.
 */
export function SpecialDrilldownProvider({ children }: { children: ReactNode }) {
  const [payload, setPayload] = useState<SpecialDrilldownPayload | null>(null)
  const openSpecialDrilldown = useCallback((next: SpecialDrilldownPayload) => {
    setPayload(next)
  }, [])
  const close = useCallback(() => setPayload(null), [])
  const value = useMemo(() => ({ openSpecialDrilldown }), [openSpecialDrilldown])
  const stateValue = useMemo(() => ({ payload, close }), [payload, close])

  return (
    <SpecialDrilldownContext.Provider value={value}>
      <SpecialDrilldownStateContext.Provider value={stateValue}>
        {children}
      </SpecialDrilldownStateContext.Provider>
    </SpecialDrilldownContext.Provider>
  )
}

/**
 * Renders the specialized drilldown. Place this component inside the regular
 * DrilldownProvider so its TransactionDetailDialog can still cross-filter.
 */
export function SpecialDrilldownHost() {
  const state = useContext(SpecialDrilldownStateContext)
  if (!state) return null
  return <SpecialDrilldownDialog payload={state.payload} onClose={state.close} />
}

export function useSpecialDrilldown(): SpecialDrilldownContextValue {
  const ctx = useContext(SpecialDrilldownContext)
  if (!ctx) throw new Error('useSpecialDrilldown must be used inside SpecialDrilldownProvider')
  return ctx
}

function SpecialDrilldownDialog({
  payload,
  onClose,
}: {
  payload: SpecialDrilldownPayload | null
  onClose: () => void
}) {
  const { transactions, preferences } = useData()
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const rows = payload?.rows ?? []
  const total = payload?.total ?? 0

  const openRow = (row: SpecialDrilldownRow) => {
    if (!row.transactionId) return
    const tx = transactions.find((item) => item.id === row.transactionId)
    if (tx) setDetailTx(tx)
  }

  return (
    <>
      <Dialog open={Boolean(payload)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{payload?.title ?? 'รายละเอียด'}</DialogTitle>
            <DialogDescription>
              {payload?.description ?? `${rows.length} รายการ`}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-ios-bg-secondary px-3 py-1 text-xs font-medium text-ios-label-secondary dark:bg-gray-800">
              {rows.length} รายการ
            </span>
            <span
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold',
                TOTAL_TONE_CLASS[
                  payload?.totalTone ?? (total >= 0 ? 'income' : 'expense')
                ]
              )}
            >
              {payload?.totalLabel ?? 'รวม'} {formatMoney(total, preferences)}
            </span>
          </div>

          {rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-ios-label-tertiary">
              {payload?.emptyText ?? 'ไม่มีรายการ'}
            </p>
          ) : (
            <ul className="max-h-[58vh] divide-y divide-ios-gray-5 overflow-y-auto rounded-ios border border-ios-gray-5 dark:divide-gray-800 dark:border-gray-800">
              {rows.map((row) => {
                const clickable = Boolean(row.transactionId)
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => openRow(row)}
                      className={cn(
                        'flex w-full items-center gap-2.5 px-3 py-2.5 text-left',
                        clickable && 'transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
                      )}
                    >
                      <EntityAvatar
                        image={row.image}
                        fallback={row.fallback ?? '📄'}
                        size="sm"
                        shape="rounded"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-ios-label-primary">
                            {row.title}
                          </span>
                          {row.date && (
                            <span className="shrink-0 text-[10px] text-ios-label-tertiary">
                              {formatDate(row.date, preferences)}
                            </span>
                          )}
                        </span>
                        {row.subtitle && (
                          <span className="block truncate text-[11px] text-ios-label-tertiary">
                            {row.subtitle}
                          </span>
                        )}
                        {row.meta && row.meta.length > 0 && (
                          <span className="mt-1 flex flex-wrap gap-1">
                            {row.meta.map((item) => (
                              <span
                                key={item}
                                className="rounded-full bg-ios-bg-secondary px-1.5 py-0.5 text-[10px] text-ios-label-tertiary dark:bg-gray-800"
                              >
                                {item}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-sm font-semibold',
                          TONE_CLASS[row.tone ?? (row.amount >= 0 ? 'income' : 'expense')]
                        )}
                      >
                        {formatMoney(row.amount, preferences)}
                      </span>
                      {clickable && <ChevronRight className="h-4 w-4 shrink-0 text-ios-label-tertiary" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="flex justify-end">
            <Button variant="outline" className="gap-2" onClick={onClose}>
              <X className="h-4 w-4" />
              ปิด
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
    </>
  )
}
