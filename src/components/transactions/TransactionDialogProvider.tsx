import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Transaction, TxType } from '@/lib/types'
import { TransactionDialog } from './TransactionDialog'

interface TxDialogContextValue {
  /** `date` is an optional datetime-local value used to prefill the entry date. */
  openAdd: (type?: TxType, date?: string) => void
  openEdit: (transaction: Transaction) => void
  openCopy: (transaction: Transaction) => void
}

const TxDialogContext = createContext<TxDialogContextValue | null>(null)

function nowLocalValue(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function TransactionDialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [copyMode, setCopyMode] = useState(false)
  const [defaultType, setDefaultType] = useState<TxType>('expense')
  const [initialDate, setInitialDate] = useState<string | undefined>(undefined)

  const openAdd = useCallback((type: TxType = 'expense', date?: string) => {
    setEditing(null)
    setCopyMode(false)
    setDefaultType(type)
    setInitialDate(date)
    setOpen(true)
  }, [])

  const openEdit = useCallback((transaction: Transaction) => {
    setEditing(transaction)
    setCopyMode(false)
    setInitialDate(undefined)
    setOpen(true)
  }, [])

  const openCopy = useCallback((transaction: Transaction) => {
    // Open as a NEW transaction dated today, copying the payload fields (no attachments/installments)
    setEditing({
      ...transaction,
      id: '',
      date: nowLocalValue(),
      image: undefined,
      images: undefined,
      latitude: undefined,
      longitude: undefined,
      isPaid: false,
      serverRowIds: undefined,
      splitParentId: undefined,
      paymentTxId: undefined,
      installmentParentId: undefined,
      installmentNo: undefined,
      installmentTotal: undefined,
    })
    setCopyMode(true)
    setInitialDate(undefined)
    setDefaultType(transaction.type)
    setOpen(true)
  }, [])

  const value = useMemo(() => ({ openAdd, openEdit, openCopy }), [openAdd, openEdit, openCopy])

  return (
    <TxDialogContext.Provider value={value}>
      {children}
      <TransactionDialog
        open={open}
        copyMode={copyMode}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) {
            setEditing(null)
            setCopyMode(false)
            setInitialDate(undefined)
          }
        }}
        initial={editing}
        defaultType={defaultType}
        initialDate={initialDate}
      />
    </TxDialogContext.Provider>
  )
}

export function useTxDialog(): TxDialogContextValue {
  const ctx = useContext(TxDialogContext)
  if (!ctx) throw new Error('useTxDialog must be used inside TransactionDialogProvider')
  return ctx
}
