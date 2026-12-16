import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { currentMonthKey } from '@/lib/format'
import { BudgetDetailDialog, type BudgetDetailTarget } from './BudgetDetailDialog'

interface BudgetDetailContextValue {
  openBudgetDetail: (categoryId: string, period?: string) => void
}

const BudgetDetailContext = createContext<BudgetDetailContextValue | null>(null)

export function BudgetDetailProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<BudgetDetailTarget | null>(null)

  const openBudgetDetail = useCallback((categoryId: string, period?: string) => {
    if (!categoryId) return
    setTarget({ categoryId, period: period ?? currentMonthKey() })
  }, [])

  const value = useMemo(() => ({ openBudgetDetail }), [openBudgetDetail])

  return (
    <BudgetDetailContext.Provider value={value}>
      {children}
      <BudgetDetailDialog target={target} onClose={() => setTarget(null)} />
    </BudgetDetailContext.Provider>
  )
}

export function useBudgetDetail(): BudgetDetailContextValue {
  const ctx = useContext(BudgetDetailContext)
  if (!ctx) throw new Error('useBudgetDetail must be used inside BudgetDetailProvider')
  return ctx
}
