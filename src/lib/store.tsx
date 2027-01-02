import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { addMonths, currentMonthKey, formatMoney } from './format'
import { backend, fetchAssetValues, fetchState } from './backend'
import { idbDelete, idbGet, idbSet } from './idb'
import { buildDemoState } from './demoData'
import { richNoteToHtml } from './richNote'
import { PageSkeleton } from '@/components/common/Skeleton'
import {
  CATEGORY_COLORS,
  DEFAULT_CATEGORY_COLORS,
  DEFAULT_CATEGORY_ICONS,
  type Account,
  type AppState,
  type Asset,
  type AssetValue,
  type Budget,
  type Category,
  type InvestmentTx,
  type Liability,
  type NewLoanInput,
  type Payee,
  type Preferences,
  type Tag,
  type Transaction,
} from './types'

/** Old localStorage demo state — read once and migrated into IndexedDB. */
const LEGACY_DEMO_KEY = 'myfin.react.state.v7'
const PREFS_KEY = 'myfin.react.prefs.v1'
const LIVE_CACHE_KEY = 'myfin:live-state:v4'
/**
 * Delta-sync cursor. v2 stores the *server* clock, and the key change forces one
 * full sync for clients whose old cursor was ahead of the server (which silently
 * skipped rows written near the boundary).
 */
const LAST_SYNC_KEY = 'myfin:last-sync:v2'
const LEGACY_LAST_SYNC_KEY = 'myfin:last-sync'
/** Demo state (sample data + any edits made while demoing) lives in IndexedDB. */
const DEMO_CACHE_KEY = 'myfin:demo-state:v2'
/** Superseded demo caches — cleared on boot so a new dataset is not masked by old rows. */
const DEMO_STALE_KEYS = ['myfin:demo-state:v1']
/** One-time full sync so cached transactions gain the server `timestamp` field. */
const RECORDED_AT_SYNC_KEY = 'myfin:recorded-at-sync'
/** Price history (assetValues) is fetched per asset, so track when it was last pulled. */
const ASSET_VALUES_SYNC_KEY = 'myfin:asset-values-sync'
const ASSET_VALUES_TTL_MS = 6 * 60 * 60 * 1000

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function datetime(date: Date, hour = 12, minute = 0): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** Demo dataset — deterministic, generated in ./demoData. */
function demoState(): AppState {
  const state = buildDemoState()
  // Mirror what a save does, so the demo also exercises the note_html path.
  return {
    ...state,
    transactions: state.transactions.map((tx) => ({ ...tx, noteHtml: richNoteToHtml(tx.note) })),
  }
}

/** Read persisted preferences only when the user actually has some. */
function storedPrefsOrNull(): Preferences | null {
  try {
    if (!localStorage.getItem(PREFS_KEY)) return null
  } catch {
    return null
  }
  return loadStoredPrefs()
}

/** Layer saved demo edits (IndexedDB / legacy localStorage) over a fresh dataset. */
function mergeDemoState(saved: Partial<AppState>, base: AppState): AppState {
  return {
    accounts: saved.accounts ?? base.accounts,
    categories: saved.categories ?? base.categories,
    assets: saved.assets ?? base.assets,
    payees: saved.payees ?? base.payees,
    tags: saved.tags ?? base.tags,
    liabilities: saved.liabilities ?? base.liabilities,
    budgets: saved.budgets ?? base.budgets,
    transactions: saved.transactions ?? base.transactions,
    investmentTransactions: saved.investmentTransactions ?? base.investmentTransactions,
    assetValues: saved.assetValues ?? base.assetValues,
    preferences: (() => {
      const merged = {
        ...base.preferences,
        ...(storedPrefsOrNull() ?? {}),
        ...(saved.preferences ?? {}),
      }
      return {
        ...merged,
        widgets: { ...base.preferences.widgets, ...(merged.widgets ?? {}) },
        widgetOrder: mergeWidgetOrder(base.preferences.widgetOrder, merged.widgetOrder),
      }
    })(),
  }
}

function emptyPreferences(): Preferences {
  return {
    displayName: 'ผู้ใช้ MyWealth',
    email: 'user@mywealth.app',
    phone: '081-234-5678',
    currency: 'THB',
    dateFormat: 'DD/MM/YYYY',
    language: 'th',
    savingsGoal: 30,
    notifications: { cardDue: true, budget: true, weekly: false, goal: true, marketing: false },
    widgets: {
      hero: true,
      bank: true,
      quick: true,
      stats: true,
      budget: true,
      charts: true,
      calendar: true,
      cards: true,
      recent: true,
      creditDue: true,
      liabilityDue: true,
      safeToSpend: true,
      forecast: true,
      waterfall: true,
    },
    widgetOrder: [
      'hero',
      'bank',
      'quick',
      'stats',
      'creditDue',
      'liabilityDue',
      'safeToSpend',
      'forecast',
      'budget',
      'charts',
      'waterfall',
      'calendar',
      'recent',
      'cards',
    ],
  }
}

/** Insert widgets introduced after the stored order at their recommended position. */
function mergeWidgetOrder(defaultOrder: string[], storedOrder: string[] | undefined): string[] {
  const order = Array.isArray(storedOrder) ? [...storedOrder] : []
  defaultOrder.forEach((key, index) => {
    if (order.includes(key)) return
    let insertAt = order.length
    for (let i = index - 1; i >= 0; i -= 1) {
      const previous = order.indexOf(defaultOrder[i])
      if (previous >= 0) {
        insertAt = previous + 1
        break
      }
    }
    order.splice(insertAt, 0, key)
  })
  return order
}

const RECENT_PAIR_KEY = 'myfin:widget-recent-pair-v2'

/** One-time layout tweak: put "รายการล่าสุด" next to the calendar card. */
function pairRecentWithCalendar(order: string[]): string[] {
  const next = [...order]
  const calendar = next.indexOf('calendar')
  const recent = next.indexOf('recent')
  if (calendar < 0 || recent < 0 || recent === calendar + 1) return next
  next.splice(recent, 1)
  next.splice(calendar + 1, 0, 'recent')
  return next
}

function loadStoredPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Preferences>
      const defaults = emptyPreferences()
      let widgetOrder = mergeWidgetOrder(defaults.widgetOrder, parsed.widgetOrder)
      try {
        if (localStorage.getItem(RECENT_PAIR_KEY) !== '1') {
          widgetOrder = pairRecentWithCalendar(widgetOrder)
          // Persist the one-time pair so the customize sheet and the dashboard
          // agree on the same row-major order.
          localStorage.setItem(
            PREFS_KEY,
            JSON.stringify({
              ...defaults,
              ...parsed,
              widgets: { ...defaults.widgets, ...(parsed.widgets ?? {}) },
              widgetOrder,
            })
          )
          localStorage.setItem(RECENT_PAIR_KEY, '1')
        }
      } catch {
        /* ignore */
      }
      return {
        ...defaults,
        ...parsed,
        widgets: { ...defaults.widgets, ...(parsed.widgets ?? {}) },
        widgetOrder,
      }
    }
  } catch {
    /* ignore */
  }
  return emptyPreferences()
}

function emptyState(): AppState {
  return {
    accounts: [],
    categories: [],
    assets: [],
    payees: [],
    tags: [],
    liabilities: [],
    budgets: [],
    transactions: [],
    investmentTransactions: [],
    assetValues: [],
    preferences: loadStoredPrefs(),
  }
}

export type MasterKind = 'account' | 'category' | 'asset' | 'payee' | 'tag' | 'liability' | 'budget'

export interface TransactionInput extends Omit<Transaction, 'id'> {
  installmentMonths?: number
  updateAllInstallments?: boolean
}

export type SyncState = 'idle' | 'saving' | 'syncing' | 'offline' | 'error'

export interface DataContextValue extends AppState {
  /** True when connected to the Apps Script backend, false for demo data */
  isLive: boolean
  syncState: SyncState
  isOnline: boolean
  pendingWrites: number
  lastSyncedAt: number | null
  syncError: string
  retrySync: () => void
  addTransaction: (input: TransactionInput) => void
  updateTransaction: (id: string, input: TransactionInput) => void
  deleteTransaction: (id: string) => void
  deleteInstallmentSeries: (parentId: string) => void

  saveAccount: (input: Account) => void
  deleteAccount: (id: string) => void
  saveCategory: (input: Category) => void
  deleteCategory: (id: string) => void
  saveAsset: (input: Asset) => void
  deleteAsset: (id: string) => void
  savePayee: (input: Payee) => void
  deletePayee: (id: string) => void
  /** Quick-create an active master inline from a transaction form */
  quickCreatePayee: (name: string) => Promise<Payee | null>
  saveTag: (input: Tag) => void
  deleteTag: (id: string) => void
  quickCreateTag: (name: string) => Promise<Tag | null>
  quickCreateCategory: (name: string, type: 'income' | 'expense') => Promise<Category | null>
  saveLiability: (input: Liability) => void
  deleteLiability: (id: string) => void
  saveBudget: (input: Budget) => void
  deleteBudget: (id: string) => void
  autoPlanBudgets: () => void

  addInvestmentTx: (input: Omit<InvestmentTx, 'id'>) => void
  deleteInvestmentTx: (id: string) => void
  addAssetValue: (input: Omit<AssetValue, 'id'>) => void
  /** Pull the latest price history for one asset (used when opening the price dialog). */
  refreshAssetValues: (assetId: string) => Promise<void>

  payCreditCard: (
    cardAccountId: string,
    fromAccountId: string,
    transactionIds: string[],
    date?: string,
    images?: string[],
    note?: string,
    noteHtml?: string
  ) => void
  payLiability: (
    liabilityId: string,
    accountId: string,
    input: {
      principal: number
      interest: number
      date?: string
      payeeId?: string
      note?: string
      noteHtml?: string
      images?: string[]
    }
  ) => void
  /** Create a new liability + the transfer that deposits the loan into an account. */
  recordNewLoan: (input: NewLoanInput) => void

  updatePreferences: (patch: Partial<Preferences>) => void
  toggleNotification: (key: string) => void
  toggleWidget: (key: string) => void
  moveWidget: (key: string, direction: 'up' | 'down') => void
  /** Move a widget onto another widget's position (drag & drop). */
  moveWidgetTo: (key: string, overKey: string) => void
  resetData: () => void
}

const DataContext = createContext<DataContextValue | null>(null)

type DataMode = 'demo' | 'live'

/** Show a friendly error and return true when a server write must be blocked (offline). */
function writeBlockedOffline(live: boolean): boolean {
  if (!live) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    toast.error('ออฟไลน์อยู่ — ยังบันทึกข้อมูลไม่ได้', {
      description: 'เชื่อมต่ออินเทอร์เน็ตแล้วลองบันทึกอีกครั้ง',
    })
    return true
  }
  return false
}

/**
 * Blocks context-level write methods while offline. Without a backend idempotency key,
 * replaying queued offline writes could duplicate transactions, so we stop them early
 * instead of silently saving a local-only change that disappears on the next sync.
 */
function guardOnlineWrite<T extends (...args: never[]) => unknown>(fn: T, live: boolean): T {
  return ((...args: Parameters<T>) => {
    if (writeBlockedOffline(live)) return undefined
    return fn(...args)
  }) as T
}

export function DataProvider({
  children,
  mode = 'demo',
}: {
  children: ReactNode
  mode?: DataMode
}) {
  const live = mode === 'live'
  // Demo boots from the in-code sample data (no I/O, instant paint), then saved
  // edits are layered on from IndexedDB.
  const [state, setState] = useState<AppState>(() => (live ? emptyState() : demoState()))
  const stateRef = useRef(state)
  stateRef.current = state
  const demoHydratedRef = useRef(live)

  const [backendStatus, setBackendStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    live ? 'loading' : 'ready'
  )
  /** A silent refresh after cached data is shown (first open / after writes). */
  const [backgroundSyncing, setBackgroundSyncing] = useState(false)
  const [backendError, setBackendError] = useState('')
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )
  const [pendingWrites, setPendingWrites] = useState(0)
  const pendingWritesRef = useRef(0)
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve())
  const [syncError, setSyncError] = useState('')
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => {
    try {
      // Drop the pre-2.7.2 cursor: it was the device clock and could be ahead of
      // the server, permanently skipping newly written rows.
      localStorage.removeItem(LEGACY_LAST_SYNC_KEY)
      const raw = localStorage.getItem(LAST_SYNC_KEY)
      const value = raw ? Number(raw) : NaN
      return Number.isFinite(value) ? value : null
    } catch {
      return null
    }
  })

  const refreshFromServer = useCallback(
    async (
      silent = false,
      options: { fullSync?: boolean; freshAssets?: boolean; optimisticIds?: string[] } = {}
    ): Promise<AppState | null> => {
      const { fullSync = false, freshAssets = false, optimisticIds } = options
      if (!silent) setBackendStatus('loading')
      else setBackgroundSyncing(true)
      try {
        let lastSyncTime: string | null = null
        try {
          const raw = localStorage.getItem(LAST_SYNC_KEY)
          const value = raw ? Number(raw) : NaN
          if (Number.isFinite(value)) {
            // 5-minute safety margin: duplicate rows are merged by id, missed rows are not.
            lastSyncTime = new Date(value - 300_000).toISOString()
          }
        } catch {
          /* ignore */
        }
        const previous = stateRef.current
        // Price history lives in its own sheet and is fetched per asset. Without this
        // check it would stay frozen at whatever the IndexedDB cache held.
        let historyIsFresh = false
        try {
          const raw = localStorage.getItem(ASSET_VALUES_SYNC_KEY)
          const at = raw ? Number(raw) : NaN
          historyIsFresh = Number.isFinite(at) && Date.now() - at < ASSET_VALUES_TTL_MS
        } catch {
          /* ignore */
        }
        const reuseHistory =
          !freshAssets && historyIsFresh && previous.assetValues.length > 0
        let serverSyncAt: number | null = null
        const mapped = await fetchState(loadStoredPrefs(), {
          previous,
          lastSyncTime,
          fullSync: fullSync || !lastSyncTime,
          optimisticIds,
          previousAssetValues: previous.assetValues,
          forceAssetValues: !reuseHistory,
          onServerTime: (iso) => {
            const ms = Date.parse(iso)
            if (Number.isFinite(ms)) serverSyncAt = ms
          },
        })
        if (!reuseHistory) {
          try {
            localStorage.setItem(ASSET_VALUES_SYNC_KEY, String(Date.now()))
          } catch {
            /* ignore */
          }
        }
        stateRef.current = mapped
        setState(mapped)
        setBackendStatus('ready')
        setBackendError('')
        setSyncError('')
        // Prefer the server clock so the next delta starts from a moment the server
        // itself produced (device clocks drift).
        const syncedAt = serverSyncAt ?? Date.now()
        setLastSyncedAt(syncedAt)
        try {
          localStorage.setItem(LAST_SYNC_KEY, String(syncedAt))
        } catch {
          /* best effort */
        }
        void idbSet(LIVE_CACHE_KEY, mapped)
        return mapped
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const hasCachedData =
          stateRef.current.accounts.length > 0 ||
          stateRef.current.categories.length > 0 ||
          stateRef.current.transactions.length > 0
        if (!silent || !hasCachedData) {
          setBackendStatus('error')
          setBackendError(message)
        }
        return null
      } finally {
        if (silent) setBackgroundSyncing(false)
      }
    },
    []
  )

  useEffect(() => {
    if (!live) return
    let cancelled = false
    const boot = async () => {
      let hadCache = false
      try {
        const cached = await idbGet<AppState>(LIVE_CACHE_KEY)
        if (cancelled) return
        if (
          cached &&
          (Array.isArray(cached.accounts) || Array.isArray(cached.categories) || Array.isArray(cached.transactions))
        ) {
          hadCache = true
          const merged: AppState = {
            ...emptyState(),
            ...cached,
            preferences: loadStoredPrefs(),
          }
          stateRef.current = merged
          setState(merged)
          setBackendStatus('ready')
        }
      } catch {
        /* ignore cache errors */
      }
      if (cancelled) return
      // Background refresh: delta-sync when a cache exists; full sync on first run.
      // One-time migration: cached rows were saved before `recordedAt` existed.
      let needsRecordedAtSync = false
      try {
        needsRecordedAtSync = localStorage.getItem(RECORDED_AT_SYNC_KEY) !== '1'
      } catch {
        /* ignore */
      }
      const refreshed = await refreshFromServer(hadCache, {
        freshAssets: !hadCache,
        fullSync: !hadCache || needsRecordedAtSync,
      })
      if (refreshed && needsRecordedAtSync) {
        try {
          localStorage.setItem(RECORDED_AT_SYNC_KEY, '1')
        } catch {
          /* ignore */
        }
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [live, refreshFromServer])

  /** Demo mode: restore edits saved in IndexedDB (or the pre-2.5 localStorage copy). */
  useEffect(() => {
    if (live) return
    let cancelled = false

    const hydrate = async () => {
      // The pre-2.5 demo stored the whole state in localStorage; drop it.
      try {
        localStorage.removeItem(LEGACY_DEMO_KEY)
      } catch {
        /* ignore */
      }
      DEMO_STALE_KEYS.forEach((key) => void idbDelete(key))

      let saved: Partial<AppState> | null = null
      try {
        saved = (await idbGet<AppState>(DEMO_CACHE_KEY)) ?? null
      } catch {
        saved = null
      }
      if (cancelled) return
      if (saved) {
        setState((previous) => mergeDemoState(saved as Partial<AppState>, previous))
      } else {
        // Nothing to restore: persist the generated set right away so edits made
        // in this session survive an immediate reload.
        void idbSet(DEMO_CACHE_KEY, stateRef.current)
      }
      demoHydratedRef.current = true
    }

    void hydrate()
    return () => {
      cancelled = true
    }
  }, [live])

  const runBackend = useCallback(
    async (
      fn: () => Promise<{ success?: boolean; message?: string } | void>,
      options: { fullSync?: boolean; optimisticIds?: string[] } = {}
    ) => {
      if (!live) return
      pendingWritesRef.current += 1
      setPendingWrites(pendingWritesRef.current)

      const execute = async () => {
        let failedMessage = ''
        try {
          const res = await fn()
          if (res && res.success === false) {
            failedMessage = res.message || 'บันทึกข้อมูลไม่สำเร็จ'
            toast.error(failedMessage)
          }
        } catch (err) {
          failedMessage = err instanceof Error ? err.message : String(err)
          toast.error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ', { description: failedMessage })
        }

        // Always re-read the server state: on success this picks up new ids/fields,
        // on failure it reverts the optimistic local change instead of leaving phantom data.
        if (failedMessage) setSyncError(failedMessage)
        const refreshed = await refreshFromServer(true, {
          fullSync: options.fullSync ?? false,
          optimisticIds: options.optimisticIds,
        })
        if (!refreshed) {
          setSyncError((previous) => previous || 'อัปเดตข้อมูลล่าสุดไม่สำเร็จ')
        }

        pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1)
        setPendingWrites(pendingWritesRef.current)
      }

      // Serialize writes + their refresh so two quick saves cannot overwrite each other.
      const task = writeQueueRef.current.then(execute, execute)
      writeQueueRef.current = task.catch(() => {})
      await task
    },
    [live, refreshFromServer]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOnline = () => {
      setIsOnline(true)
      toast.success('กลับมาออนไลน์แล้ว')
      if (live) void refreshFromServer(true)
    }
    const handleOffline = () => {
      setIsOnline(false)
      toast.warning('ออฟไลน์อยู่ — ยังบันทึกข้อมูลไม่ได้')
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [live, refreshFromServer])

  useEffect(() => {
    if (!live || pendingWrites === 0) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [live, pendingWrites])

  const retrySync = useCallback(() => {
    if (!live) return
    setSyncError('')
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.error('ยังออฟไลน์อยู่', { description: 'เชื่อมต่ออินเทอร์เน็ตก่อนลองซิงค์อีกครั้ง' })
      return
    }
    void refreshFromServer(true, { fullSync: true, freshAssets: true })
  }, [live, refreshFromServer])

  const syncState = useMemo<SyncState>(() => {
    if (!live) return 'idle'
    if (!isOnline) return 'offline'
    if (pendingWrites > 0) return 'saving'
    if (syncError || backendStatus === 'error') return 'error'
    if (backendStatus === 'loading' || backgroundSyncing) return 'syncing'
    return 'idle'
  }, [live, isOnline, pendingWrites, syncError, backendStatus, backgroundSyncing])

  useEffect(() => {
    // Preferences are tiny — keep them synchronous so theme/widget choices apply
    // on the very first paint of the next visit.
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(state.preferences))
    } catch {
      /* ignore */
    }

    if (live) {
      if (backendStatus !== 'ready') return
      const timer = window.setTimeout(() => {
        void idbSet(LIVE_CACHE_KEY, state)
      }, 350)
      return () => window.clearTimeout(timer)
    }

    // Demo edits go to IndexedDB (same path as the live cache) instead of the
    // whole state in localStorage: no 5MB ceiling and no main-thread stringify.
    if (!demoHydratedRef.current) return
    const timer = window.setTimeout(() => {
      void idbSet(DEMO_CACHE_KEY, state)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [state, live, backendStatus])

  const addTransaction = useCallback((input: TransactionInput) => {
    const { installmentMonths, updateAllInstallments: _ignore, ...payload } = input
    const created: Transaction[] = []
    const recordedAt = new Date().toISOString()
    /** Keep `note_html` in sync with the plain text on every write path. */
    const withNoteHtml = (row: Transaction): Transaction => ({
      ...row,
      noteHtml: row.noteHtml || richNoteToHtml(row.note),
    })

    if (payload.type === 'expense' && installmentMonths && installmentMonths > 1) {
      const parentId = uid('inst')
      const per = Math.round((payload.amount / installmentMonths) * 100) / 100
      for (let index = 0; index < installmentMonths; index += 1) {
        const date = new Date(payload.date)
        const next = new Date(date.getFullYear(), date.getMonth() + index, date.getDate(), date.getHours(), date.getMinutes())
        const isLast = index === installmentMonths - 1
        created.push(
          withNoteHtml({
            ...payload,
            id: uid('tx'),
            date: datetime(next, next.getHours(), next.getMinutes()),
            amount: isLast ? Math.round((payload.amount - per * (installmentMonths - 1)) * 100) / 100 : per,
            note: `${payload.note || 'ผ่อนชำระ'} (${index + 1}/${installmentMonths})`,
            isPaid: index === 0 ? payload.isPaid : false,
            installmentParentId: parentId,
            installmentNo: index + 1,
            installmentTotal: installmentMonths,
            recordedAt,
          })
        )
      }
    } else {
      created.push(withNoteHtml({ ...payload, id: uid('tx'), recordedAt }))
    }

    setState((prev) => ({ ...prev, transactions: [...created, ...prev.transactions] }))
    toast.success(
      installmentMonths && installmentMonths > 1 ? `แบ่งชำระ ${installmentMonths} งวดแล้ว` : 'บันทึกรายการแล้ว',
      { description: payload.note || undefined }
    )
    if (live) {
      void runBackend(
        () =>
          backend.submitTransaction({
            ...input,
            noteHtml: input.noteHtml || richNoteToHtml(input.note),
          }),
        { optimisticIds: created.map((tx) => tx.id) }
      )
    }
  }, [live, runBackend])

  const updateTransaction = useCallback((id: string, input: TransactionInput) => {
    const { installmentMonths: _months, updateAllInstallments, ...patch } = input
    const existing = stateRef.current.transactions.find((tx) => tx.id === id)
    setState((prev) => {
      const target = prev.transactions.find((tx) => tx.id === id)
      if (!target) return prev

      if (updateAllInstallments && target.installmentParentId) {
        const siblings = prev.transactions.filter((tx) => tx.installmentParentId === target.installmentParentId)
        const total = target.installmentTotal ?? siblings.length
        const editedAt = new Date().toISOString()
        return {
          ...prev,
          transactions: prev.transactions.map((tx) => {
            if (tx.installmentParentId !== target.installmentParentId) return tx
            const note = `${patch.note.replace(/\s*\(\d+\/\d+\)$/, '')} (${tx.installmentNo}/${total})`
            return {
              ...tx,
              accountId: patch.accountId,
              categoryId: patch.categoryId,
              payeeId: patch.payeeId,
              tagIds: patch.tagIds,
              note,
              noteHtml: richNoteToHtml(note),
              recordedAt: editedAt,
            }
          }),
        }
      }

      return {
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === id
            ? {
                ...tx,
                ...patch,
                noteHtml: patch.noteHtml || richNoteToHtml(patch.note),
                recordedAt: new Date().toISOString(),
              }
            : tx
        ),
      }
    })
    toast.success('อัปเดตรายการแล้ว')
    if (live && existing) {
      const splitConversion = Boolean(input.splits?.length || existing.splits?.length)
      void runBackend(
        () =>
          backend.submitTransaction(
            { ...input, noteHtml: input.noteHtml || richNoteToHtml(input.note) },
            existing
          ),
        { fullSync: splitConversion }
      )
    }
  }, [live, runBackend])

  const deleteTransaction = useCallback((id: string) => {
    const existing = stateRef.current.transactions.find((tx) => tx.id === id)
    setState((prev) => ({ ...prev, transactions: prev.transactions.filter((tx) => tx.id !== id) }))
    toast.success('ลบรายการแล้ว')
    if (live) {
      void runBackend(() =>
        existing?.serverRowIds && existing.serverRowIds.length > 1
          ? backend.deleteTransactions(existing.serverRowIds)
          : backend.deleteTransaction(existing?.serverRowIds?.[0] ?? id)
      )
    }
  }, [live, runBackend])

  const deleteInstallmentSeries = useCallback((parentId: string) => {
    const member = stateRef.current.transactions.find((tx) => tx.installmentParentId === parentId)
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.installmentParentId !== parentId),
    }))
    toast.success('ลบชุดผ่อนชำระทั้งหมดแล้ว')
    if (live && member) void runBackend(() => backend.deleteTransaction(member.id, true))
  }, [live, runBackend])

  const saveAccount = useCallback((input: Account) => {
    const isEdit = stateRef.current.accounts.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.accounts.some((item) => item.id === input.id)
      return {
        ...prev,
        accounts: exists
          ? prev.accounts.map((item) => (item.id === input.id ? input : item))
          : [...prev.accounts, input],
      }
    })
    toast.success('บันทึกบัญชีแล้ว')
    if (live) void runBackend(() => backend.saveMaster('account', input, isEdit))
  }, [live, runBackend])

  const deleteAccount = useCallback((id: string) => {
    const used = stateRef.current.transactions.some((tx) => tx.accountId === id || tx.toAccountId === id)
    if (used) {
      toast.error('ลบบัญชีไม่ได้', { description: 'มีรายการผูกกับบัญชีนี้อยู่' })
      return
    }
    setState((prev) => ({ ...prev, accounts: prev.accounts.filter((item) => item.id !== id) }))
    toast.success('ลบบัญชีแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('account', id))
  }, [live, runBackend])

  const saveCategory = useCallback((input: Category) => {
    const isEdit = stateRef.current.categories.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.categories.some((item) => item.id === input.id)
      return {
        ...prev,
        categories: exists
          ? prev.categories.map((item) => (item.id === input.id ? input : item))
          : [...prev.categories, input],
      }
    })
    toast.success('บันทึกหมวดหมู่แล้ว')
    if (live) void runBackend(() => backend.saveMaster('category', input, isEdit))
  }, [live, runBackend])

  const deleteCategory = useCallback((id: string) => {
    const used = stateRef.current.transactions.some(
      (tx) => tx.categoryId === id || tx.splits?.some((split) => split.categoryId === id)
    )
    if (used) {
      toast.error('ลบหมวดหมู่ไม่ได้', { description: 'มีรายการใช้งานหมวดนี้อยู่' })
      return
    }
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((item) => item.id !== id),
      budgets: prev.budgets.filter((budget) => budget.categoryId !== id),
    }))
    toast.success('ลบหมวดหมู่แล้ว')
    if (live) void runBackend(() => backend.deleteMaster('category', id))
  }, [live, runBackend])

  const saveAsset = useCallback((input: Asset) => {
    const isEdit = stateRef.current.assets.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.assets.some((item) => item.id === input.id)
      return {
        ...prev,
        assets: exists ? prev.assets.map((item) => (item.id === input.id ? input : item)) : [...prev.assets, input],
      }
    })
    toast.success('บันทึกสินทรัพย์แล้ว')
    if (live) void runBackend(() => backend.saveMaster('asset', input, isEdit))
  }, [live, runBackend])

  const deleteAsset = useCallback((id: string) => {
    const used = stateRef.current.investmentTransactions.some((tx) => tx.assetId === id)
    if (used) {
      toast.error('ลบสินทรัพย์ไม่ได้', { description: 'มีรายการลงทุนของสินทรัพย์นี้' })
      return
    }
    setState((prev) => ({ ...prev, assets: prev.assets.filter((item) => item.id !== id) }))
    toast.success('ลบสินทรัพย์แล้ว')
    if (live) void runBackend(() => backend.deleteMaster('asset', id))
  }, [live, runBackend])

  const savePayee = useCallback((input: Payee) => {
    const isEdit = stateRef.current.payees.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.payees.some((item) => item.id === input.id)
      return {
        ...prev,
        payees: exists ? prev.payees.map((item) => (item.id === input.id ? input : item)) : [...prev.payees, input],
      }
    })
    toast.success('บันทึกผู้รับ/จ่ายแล้ว')
    if (live) void runBackend(() => backend.saveMaster('payee', input, isEdit))
  }, [live, runBackend])

  const deletePayee = useCallback((id: string) => {
    setState((prev) => ({ ...prev, payees: prev.payees.filter((item) => item.id !== id) }))
    toast.success('ลบผู้รับ/จ่ายแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('payee', id))
  }, [live, runBackend])

  const quickCreatePayee = useCallback(async (rawName: string): Promise<Payee | null> => {
    const name = rawName.trim()
    if (!name) return null
    const lower = name.toLowerCase()
    const existing = stateRef.current.payees.find((item) => item.name.trim().toLowerCase() === lower)
    if (existing) {
      if (existing.status === 'Active') return existing
      const reactivated: Payee = { ...existing, status: 'Active' }
      setState((prev) => ({
        ...prev,
        payees: prev.payees.map((item) => (item.id === existing.id ? reactivated : item)),
      }))
      if (live) {
        void runBackend(() => backend.saveMaster('payee', reactivated, true))
      }
      return reactivated
    }
    const entity: Payee = { id: uid('pay'), name, status: 'Active' }
    if (!live) {
      setState((prev) => {
        const next = { ...prev, payees: [...prev.payees, entity] }
        stateRef.current = next
        return next
      })
      return entity
    }
    try {
      const res = await backend.saveMaster('payee', entity, false)
      if (res.success === false) {
        toast.error(res.message || 'เพิ่มผู้รับ/จ่ายไม่สำเร็จ')
        return null
      }
      const saved: Payee = { ...entity, id: typeof res.newId === 'string' ? res.newId : entity.id }
      setState((prev) => {
        if (prev.payees.some((item) => item.id === saved.id)) return prev
        const next = { ...prev, payees: [...prev.payees, saved] }
        stateRef.current = next
        return next
      })
      toast.success(`เพิ่มผู้รับ/จ่าย "${name}" แล้ว`)
      return saved
    } catch (err) {
      toast.error('เพิ่มผู้รับ/จ่ายไม่สำเร็จ', {
        description: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }, [live, runBackend])

  const saveTag = useCallback((input: Tag) => {
    const isEdit = stateRef.current.tags.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.tags.some((item) => item.id === input.id)
      return {
        ...prev,
        tags: exists ? prev.tags.map((item) => (item.id === input.id ? input : item)) : [...prev.tags, input],
      }
    })
    toast.success('บันทึกแท็กแล้ว')
    if (live) void runBackend(() => backend.saveMaster('tag', input, isEdit))
  }, [live, runBackend])

  const deleteTag = useCallback((id: string) => {
    setState((prev) => ({ ...prev, tags: prev.tags.filter((item) => item.id !== id) }))
    toast.success('ลบแท็กแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('tag', id))
  }, [live, runBackend])

  const quickCreateTag = useCallback(async (rawName: string): Promise<Tag | null> => {
    const name = rawName.trim()
    if (!name) return null
    const lower = name.toLowerCase()
    const existing = stateRef.current.tags.find((item) => item.name.trim().toLowerCase() === lower)
    if (existing) {
      if (existing.status === 'Active') return existing
      const reactivated: Tag = { ...existing, status: 'Active' }
      setState((prev) => ({
        ...prev,
        tags: prev.tags.map((item) => (item.id === existing.id ? reactivated : item)),
      }))
      if (live) void runBackend(() => backend.saveMaster('tag', reactivated, true))
      return reactivated
    }
    const entity: Tag = { id: uid('tag'), name, status: 'Active' }
    if (!live) {
      setState((prev) => {
        const next = { ...prev, tags: [...prev.tags, entity] }
        stateRef.current = next
        return next
      })
      return entity
    }
    try {
      const res = await backend.saveMaster('tag', entity, false)
      if (res.success === false) {
        toast.error(res.message || 'เพิ่มแท็กไม่สำเร็จ')
        return null
      }
      const saved: Tag = { ...entity, id: typeof res.newId === 'string' ? res.newId : entity.id }
      setState((prev) => {
        if (prev.tags.some((item) => item.id === saved.id)) return prev
        const next = { ...prev, tags: [...prev.tags, saved] }
        stateRef.current = next
        return next
      })
      toast.success(`เพิ่มแท็ก "${name}" แล้ว`)
      return saved
    } catch (err) {
      toast.error('เพิ่มแท็กไม่สำเร็จ', {
        description: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }, [live, runBackend])

  const quickCreateCategory = useCallback(async (rawName: string, type: 'income' | 'expense'): Promise<Category | null> => {
    const name = rawName.trim()
    if (!name) return null
    const lower = name.toLowerCase()
    const existing = stateRef.current.categories.find(
      (item) => item.name.trim().toLowerCase() === lower && item.type === type
    )
    if (existing) {
      if (existing.status === 'Active') return existing
      const reactivated: Category = { ...existing, status: 'Active' }
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((item) => (item.id === existing.id ? reactivated : item)),
      }))
      if (live) void runBackend(() => backend.saveMaster('category', reactivated, true))
      return reactivated
    }
    const entity: Category = {
      id: uid('cat'),
      name,
      type,
      status: 'Active',
      color: DEFAULT_CATEGORY_COLORS[name] ?? CATEGORY_COLORS[stateRef.current.categories.length % CATEGORY_COLORS.length],
      icon: DEFAULT_CATEGORY_ICONS[name] ?? (type === 'income' ? '💰' : '📦'),
    }
    if (!live) {
      setState((prev) => {
        const next = { ...prev, categories: [...prev.categories, entity] }
        stateRef.current = next
        return next
      })
      return entity
    }
    try {
      const res = await backend.saveMaster('category', entity, false)
      if (res.success === false) {
        toast.error(res.message || 'เพิ่มหมวดหมู่ไม่สำเร็จ')
        return null
      }
      const saved: Category = { ...entity, id: typeof res.newId === 'string' ? res.newId : entity.id }
      setState((prev) => {
        if (prev.categories.some((item) => item.id === saved.id)) return prev
        const next = { ...prev, categories: [...prev.categories, saved] }
        stateRef.current = next
        return next
      })
      toast.success(`เพิ่มหมวดหมู่ "${name}" แล้ว`)
      return saved
    } catch (err) {
      toast.error('เพิ่มหมวดหมู่ไม่สำเร็จ', {
        description: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }, [live, runBackend])

  const saveLiability = useCallback((input: Liability) => {
    const isEdit = stateRef.current.liabilities.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.liabilities.some((item) => item.id === input.id)
      return {
        ...prev,
        liabilities: exists
          ? prev.liabilities.map((item) => (item.id === input.id ? input : item))
          : [...prev.liabilities, input],
      }
    })
    toast.success('บันทึกหนี้สินแล้ว')
    if (live) void runBackend(() => backend.saveMaster('liability', input, isEdit))
  }, [live, runBackend])

  const deleteLiability = useCallback((id: string) => {
    setState((prev) => ({ ...prev, liabilities: prev.liabilities.filter((item) => item.id !== id) }))
    toast.success('ลบหนี้สินแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('liability', id))
  }, [live, runBackend])

  const saveBudget = useCallback((input: Budget) => {
    const isEdit = stateRef.current.budgets.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.budgets.some((item) => item.id === input.id)
      return {
        ...prev,
        budgets: exists ? prev.budgets.map((item) => (item.id === input.id ? input : item)) : [...prev.budgets, input],
      }
    })
    toast.success('บันทึกงบประมาณแล้ว')
    if (live) void runBackend(() => backend.saveBudget(input, isEdit))
  }, [live, runBackend])

  const deleteBudget = useCallback((id: string) => {
    setState((prev) => ({ ...prev, budgets: prev.budgets.filter((item) => item.id !== id) }))
    toast.success('ลบงบประมาณแล้ว')
    if (live) void runBackend(() => backend.deleteBudget(id))
  }, [live, runBackend])

  const autoPlanBudgets = useCallback(() => {
    const prev = stateRef.current
    const now = new Date()
    const targetPeriod = currentMonthKey(now)
    // Average the three *complete* months before the target month (not the
    // current month, which on day 1 has almost no expenses and skews the plan).
    const months = [1, 2, 3].map((offset) => {
      const date = addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -offset)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    })
    const totalsByCategory = new Map<string, number>()
    prev.transactions.forEach((tx) => {
      if (tx.type !== 'expense') return
      const day = tx.date.slice(0, 10)
      if (!months.some((month) => day.startsWith(month))) return
      if (tx.splits && tx.splits.length > 0) {
        tx.splits.forEach((split) => {
          if (!split.categoryId) return
          totalsByCategory.set(split.categoryId, (totalsByCategory.get(split.categoryId) ?? 0) + split.amount)
        })
      } else if (tx.categoryId) {
        totalsByCategory.set(tx.categoryId, (totalsByCategory.get(tx.categoryId) ?? 0) + tx.amount)
      }
    })

    const expenseCats = prev.categories.filter(
      (category) =>
        category.type === 'expense' &&
        category.status === 'Active' &&
        (totalsByCategory.get(category.id) ?? 0) > 0
    )
    if (expenseCats.length === 0) {
      toast.info('ไม่พบประวัติรายจ่ายในช่วง 3 เดือนก่อนหน้า', {
        description: 'ต้องมีรายการรายจ่ายอย่างน้อย 1 รายการใน 3 เดือนล่าสุดก่อนวางแผนอัตโนมัติ',
      })
      return
    }
    const budgets = prev.budgets.map((budget) => ({ ...budget }))
    const changed: Array<{ budget: Budget; isEdit: boolean }> = []

    expenseCats.forEach((category) => {
      const average = (totalsByCategory.get(category.id) ?? 0) / months.length
      const amount = Math.max(100, Math.round(average / 100) * 100)
      const existing = budgets.find(
        (budget) => budget.categoryId === category.id && budget.period === targetPeriod
      )
      if (existing) {
        if (existing.amount !== amount) {
          existing.amount = amount
          changed.push({ budget: existing, isEdit: true })
        }
      } else {
        const created: Budget = {
          id: uid('bud'),
          categoryId: category.id,
          amount,
          period: targetPeriod,
        }
        budgets.push(created)
        changed.push({ budget: created, isEdit: false })
      }
    })

    setState({ ...prev, budgets })
    toast.success(`วางแผนงบประมาณจากค่าเฉลี่ย 3 เดือน (${months[2]} – ${months[0]}) แล้ว`, {
      description: `${changed.length} หมวด`,
    })
    if (live && changed.length > 0) {
      void runBackend(async () => {
        // Only send new/changed target-period budgets — sending every budget on
        // every click caused a long RPC chain where one failure reverted them all.
        for (const { budget, isEdit } of changed) {
          const res = await backend.saveBudget(budget, isEdit)
          if (res.success === false) return res
        }
        return { success: true }
      })
    }
  }, [live, runBackend])

  const addInvestmentTx = useCallback((input: Omit<InvestmentTx, 'id'>) => {
    setState((prev) => ({
      ...prev,
      investmentTransactions: [{ ...input, id: uid('inv') }, ...prev.investmentTransactions],
    }))
    const label = input.type === 'Buy' ? 'ซื้อ' : input.type === 'Sell' ? 'ขาย' : 'เงินปันผล'
    toast.success(`บันทึกการ${label}แล้ว`, { description: input.note || undefined })
    if (live) void runBackend(() => backend.saveInvestmentTx(input))
  }, [live, runBackend])

  const deleteInvestmentTx = useCallback((id: string) => {
    if (live) {
      toast.info('ระบบเดิมไม่รองรับการลบรายการลงทุน', {
        description: 'สามารถแก้ไขได้โดยการบันทึกรายการตรงข้าม (ขาย/ซื้อคืน)',
      })
      return
    }
    setState((prev) => ({
      ...prev,
      investmentTransactions: prev.investmentTransactions.filter((tx) => tx.id !== id),
    }))
    toast.success('ลบรายการลงทุนแล้ว')
  }, [live])

  const addAssetValue = useCallback((input: Omit<AssetValue, 'id'>) => {
    setState((prev) => ({
      ...prev,
      assetValues: [...prev.assetValues.filter((item) => !(item.assetId === input.assetId && item.date === input.date)), { ...input, id: uid('val') }],
    }))
    toast.success('อัปเดตราคาสินทรัพย์แล้ว')
    if (live) void runBackend(() => backend.saveAssetValue(input.assetId, input.date, input.value))
  }, [live, runBackend])

  const refreshAssetValues = useCallback(async (assetId: string) => {
    if (!live || !assetId) return
    try {
      const values = await fetchAssetValues(assetId)
      if (values.length === 0) return
      setState((prev) => {
        const next = {
          ...prev,
          assetValues: [...prev.assetValues.filter((item) => item.assetId !== assetId), ...values],
        }
        stateRef.current = next
        return next
      })
    } catch {
      /* keep cached history when the server cannot be reached */
    }
  }, [live])

  const payCreditCard = useCallback((
    cardAccountId: string,
    fromAccountId: string,
    transactionIds: string[],
    date?: string,
    images?: string[],
    note?: string,
    noteHtml?: string
  ) => {
    if (transactionIds.length === 0) return
    const selectedBefore = stateRef.current.transactions.filter((tx) => transactionIds.includes(tx.id))
    // A split-category transaction was collapsed into one UI row: expand to all sheet row ids
    // so payCreditCardBill marks every split row as paid / linked to the payment.
    const sheetRowIds = selectedBefore.flatMap((tx) =>
      tx.serverRowIds && tx.serverRowIds.length > 0 ? tx.serverRowIds : [tx.id]
    )
    const payTotal = selectedBefore.reduce((sum, tx) => sum + tx.amount, 0)
    const paymentTxId = uid('tx')
    setState((prev) => {
      const card = prev.accounts.find((item) => item.id === cardAccountId)
      const selected = prev.transactions.filter((tx) => transactionIds.includes(tx.id))
      if (!card || selected.length === 0) return prev

      const total = selected.reduce((sum, tx) => sum + tx.amount, 0)
      const payDate = date || datetime(new Date(), 12)

      return {
        ...prev,
        transactions: [
          {
            id: paymentTxId,
            date: payDate,
            type: 'transfer',
            accountId: fromAccountId,
            toAccountId: cardAccountId,
            amount: total,
            note: 'ชำระบิลบัตรเครดิต' + (note?.trim() ? ` • ${note.trim()}` : ''),
            noteHtml: noteHtml || undefined,
            isPaid: true,
            image: images?.[0],
            images: images && images.length > 0 ? images : undefined,
          },
          ...prev.transactions.map((tx) =>
            transactionIds.includes(tx.id) ? { ...tx, isPaid: true, paymentTxId } : tx
          ),
        ],
      }
    })
    toast.success('บันทึกการชำระบัตรแล้ว', { description: `${transactionIds.length} รายการ` })
    if (live) {
      void runBackend(
        () =>
          backend.payCreditCard(
            cardAccountId,
            fromAccountId,
            payTotal,
            sheetRowIds,
            date,
            images,
            note,
            noteHtml
          ),
        { optimisticIds: [paymentTxId] }
      )
    }
  }, [live, runBackend])

  const payLiability = useCallback((
    liabilityId: string,
    accountId: string,
    input: { principal: number; interest: number; date?: string; payeeId?: string; note?: string; images?: string[] }
  ) => {
    const liabilityBefore = stateRef.current.liabilities.find((item) => item.id === liabilityId)
    const principal = liabilityBefore
      ? Math.max(0, Math.min(input.principal || 0, liabilityBefore.remaining))
      : 0
    const interest = Math.max(0, input.interest || 0)
    const total = principal + interest
    if (!liabilityBefore || total <= 0) return

    const date = input.date || datetime(new Date(), 12)
    const splitParentId = uid('split')
    const principalTxId = principal > 0 ? uid('tx') : null
    const interestTxId = interest > 0 ? uid('tx') : null

    setState((prev) => {
      const liability = prev.liabilities.find((item) => item.id === liabilityId)
      if (!liability) return prev

      const payment = {
        id: principalTxId ?? interestTxId ?? uid('liapay'),
        date,
        amount: total,
        principal,
        interest,
        accountId,
      }

      const created: Transaction[] = []
      const recordedAt = new Date().toISOString()
      if (principalTxId) {
        created.push({
          id: principalTxId,
          date,
          type: 'transfer',
          accountId,
          toAccountId: `liability_${liabilityId}`,
          amount: principal,
          note: `ชำระเงินต้น: ${liability.name}`,
          splitParentId,
          payeeId: input.payeeId || undefined,
          isPaid: true,
          image: input.images?.[0],
          images: input.images && input.images.length > 0 ? input.images : undefined,
          recordedAt,
        })
      }
      if (interestTxId) {
        created.push({
          id: interestTxId,
          date,
          type: 'expense',
          accountId,
          categoryId: 'cat-ดอกเบี้ยจ่าย',
          amount: interest,
          note: `ดอกเบี้ยเงินกู้: ${liability.name}`,
          splitParentId,
          payeeId: input.payeeId || undefined,
          isPaid: true,
          image: input.images?.[0],
          images: input.images && input.images.length > 0 ? input.images : undefined,
          recordedAt,
        })
      }

      return {
        ...prev,
        liabilities: prev.liabilities.map((item) =>
          item.id === liabilityId
            ? { ...item, remaining: Math.max(0, item.remaining - principal), payments: [payment, ...item.payments] }
            : item
        ),
        transactions: [...created, ...prev.transactions],
      }
    })
    toast.success('บันทึกการชำระหนี้แล้ว', {
      description: `เงินต้น ${formatMoney(input.principal || 0, stateRef.current.preferences)} • ดอกเบี้ย ${formatMoney(input.interest || 0, stateRef.current.preferences)}`,
    })
    if (live) {
      const hasInterestCategory = stateRef.current.categories.some(
        (category) => category.name === 'ดอกเบี้ยจ่าย' && category.type === 'expense'
      )
      void runBackend(
        () =>
          backend.payLiability(
            liabilityId,
            accountId,
            {
              principal: input.principal,
              interest: input.interest,
              date: input.date,
              payeeId: input.payeeId,
            },
            hasInterestCategory
          ),
        { optimisticIds: [principalTxId, interestTxId].filter((id): id is string => Boolean(id)) }
      )
    }
  }, [live, runBackend])

  const recordNewLoan = useCallback(
    (input: NewLoanInput) => {
      toast.success('บันทึกเงินกู้ใหม่แล้ว', { description: input.name })
      if (live) void runBackend(() => backend.recordNewLoan(input), { fullSync: true })
    },
    [live, runBackend]
  )

  const updatePreferences = useCallback((patch: Partial<Preferences>) => {
    setState((prev) => ({ ...prev, preferences: { ...prev.preferences, ...patch } }))
    toast.success('บันทึกการตั้งค่าแล้ว')
  }, [])

  const toggleNotification = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        notifications: { ...prev.preferences.notifications, [key]: !prev.preferences.notifications[key] },
      },
    }))
  }, [])

  const toggleWidget = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        widgets: { ...prev.preferences.widgets, [key]: !prev.preferences.widgets[key] },
      },
    }))
  }, [])

  const moveWidget = useCallback((key: string, direction: 'up' | 'down') => {
    setState((prev) => {
      const order = [...prev.preferences.widgetOrder]
      const index = order.indexOf(key)
      if (index < 0) return prev
      const target = direction === 'up' ? index - 1 : index + 1
      if (target < 0 || target >= order.length) return prev
      ;[order[index], order[target]] = [order[target], order[index]]
      return { ...prev, preferences: { ...prev.preferences, widgetOrder: order } }
    })
  }, [])

  const moveWidgetTo = useCallback((key: string, overKey: string) => {
    setState((prev) => {
      const order = [...prev.preferences.widgetOrder]
      const from = order.indexOf(key)
      const to = order.indexOf(overKey)
      if (from < 0 || to < 0 || from === to) return prev
      order.splice(from, 1)
      order.splice(to, 0, key)
      return { ...prev, preferences: { ...prev.preferences, widgetOrder: order } }
    })
  }, [])

  const resetData = useCallback(() => {
    if (live) {
      void refreshFromServer(true, { fullSync: true })
      toast.success('โหลดข้อมูลจากเซิร์ฟเวอร์ใหม่แล้ว')
      return
    }
    void idbDelete(DEMO_CACHE_KEY)
    demoHydratedRef.current = true
    setState(demoState())
    toast.success('รีเซ็ตข้อมูลตัวอย่างแล้ว', {
      description: 'กลับไปใช้ชุดข้อมูลสาธิตเริ่มต้น',
    })
  }, [live, refreshFromServer])

  const value = useMemo<DataContextValue>(
    () => ({
      ...state,
      isLive: live,
      syncState,
      isOnline,
      pendingWrites,
      lastSyncedAt,
      syncError,
      retrySync,
      addTransaction: guardOnlineWrite(addTransaction, live),
      updateTransaction: guardOnlineWrite(updateTransaction, live),
      deleteTransaction: guardOnlineWrite(deleteTransaction, live),
      deleteInstallmentSeries: guardOnlineWrite(deleteInstallmentSeries, live),
      saveAccount: guardOnlineWrite(saveAccount, live),
      deleteAccount: guardOnlineWrite(deleteAccount, live),
      saveCategory: guardOnlineWrite(saveCategory, live),
      deleteCategory: guardOnlineWrite(deleteCategory, live),
      saveAsset: guardOnlineWrite(saveAsset, live),
      deleteAsset: guardOnlineWrite(deleteAsset, live),
      savePayee: guardOnlineWrite(savePayee, live),
      deletePayee: guardOnlineWrite(deletePayee, live),
      quickCreatePayee: guardOnlineWrite(quickCreatePayee, live),
      saveTag: guardOnlineWrite(saveTag, live),
      deleteTag: guardOnlineWrite(deleteTag, live),
      quickCreateTag: guardOnlineWrite(quickCreateTag, live),
      quickCreateCategory: guardOnlineWrite(quickCreateCategory, live),
      saveLiability: guardOnlineWrite(saveLiability, live),
      deleteLiability: guardOnlineWrite(deleteLiability, live),
      saveBudget: guardOnlineWrite(saveBudget, live),
      deleteBudget: guardOnlineWrite(deleteBudget, live),
      autoPlanBudgets: guardOnlineWrite(autoPlanBudgets, live),
      addInvestmentTx: guardOnlineWrite(addInvestmentTx, live),
      deleteInvestmentTx: guardOnlineWrite(deleteInvestmentTx, live),
      addAssetValue: guardOnlineWrite(addAssetValue, live),
      refreshAssetValues,
      payCreditCard: guardOnlineWrite(payCreditCard, live),
      payLiability: guardOnlineWrite(payLiability, live),
      recordNewLoan: guardOnlineWrite(recordNewLoan, live),
      updatePreferences,
      toggleNotification,
      toggleWidget,
      moveWidget,
      moveWidgetTo,
      resetData,
    }),
    [
      state,
      live,
      syncState,
      isOnline,
      pendingWrites,
      lastSyncedAt,
      syncError,
      retrySync,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      deleteInstallmentSeries,
      saveAccount,
      deleteAccount,
      saveCategory,
      deleteCategory,
      saveAsset,
      deleteAsset,
      savePayee,
      deletePayee,
      quickCreatePayee,
      saveTag,
      deleteTag,
      quickCreateTag,
      quickCreateCategory,
      saveLiability,
      deleteLiability,
      saveBudget,
      deleteBudget,
      autoPlanBudgets,
      addInvestmentTx,
      deleteInvestmentTx,
      addAssetValue,
      refreshAssetValues,
      payCreditCard,
      payLiability,
      recordNewLoan,
      updatePreferences,
      toggleNotification,
      toggleWidget,
      moveWidget,
      moveWidgetTo,
      resetData,
    ]
  )

  if (live && backendStatus === 'loading') {
    return (
      <div className="app-backdrop min-h-dvh px-4 pt-6">
        <div className="mx-auto w-full max-w-7xl">
          <PageSkeleton withHero />
        </div>
      </div>
    )
  }

  if (live && backendStatus === 'error') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ios-bg-primary px-6 text-center text-ios-label-primary">
        <p className="text-base font-semibold">โหลดข้อมูลไม่สำเร็จ</p>
        <p className="max-w-sm text-sm text-ios-label-secondary">{backendError}</p>
        <button
          type="button"
          onClick={() => void refreshFromServer(false, { fullSync: true })}
          className="rounded-full bg-ios-blue px-5 py-2 text-sm font-semibold text-white"
        >
          ลองอีกครั้ง
        </button>
      </div>
    )
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

export function emptyAccount(): Account {
  return { id: uid('acc'), name: '', type: 'cash', status: 'Active', initialBalance: 0 }
}

export function emptyCategory(type: 'income' | 'expense' = 'expense'): Category {
  return { id: uid('cat'), name: '', type, status: 'Active', color: '#007aff', icon: '📦' }
}

export function emptyAsset(): Asset {
  return { id: uid('asset'), name: '', type: 'หุ้น', status: 'Active' }
}

export function emptyPayee(): Payee {
  return { id: uid('pay'), name: '', status: 'Active' }
}

export function emptyTag(): Tag {
  return { id: uid('tag'), name: '', status: 'Active' }
}

export function emptyLiability(): Liability {
  return {
    id: uid('lia'),
    name: '',
    type: 'personal',
    status: 'Active',
    principal: 0,
    remaining: 0,
    rate: 0,
    monthly: 0,
    dueDay: 1,
    payments: [],
  }
}

export function emptyBudget(): Budget {
  return { id: uid('bud'), categoryId: '', amount: 0, period: currentMonthKey() }
}
