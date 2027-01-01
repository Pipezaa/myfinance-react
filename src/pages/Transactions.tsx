import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import { useDrilldown } from '@/components/reports/DrilldownProvider'
import { customDateRange, filterTransactions, periodRange, sumTransactions, type Period } from '@/lib/analytics'
import { formatMoney, formatShortDate, toISODate, todayISO } from '@/lib/format'
import type { Transaction, TxType } from '@/lib/types'
import { primaryCategoryForTx } from '@/lib/types'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CachedImage } from '@/components/common/CachedImage'
import { imageDisplayUrl, isImageAttachmentUrl } from '@/components/common/AttachmentThumb'
import { MultiSelectFilter, type MultiSelectOption } from '@/components/common/MultiSelectFilter'
import { CustomDateRangeFields } from '@/components/common/CustomDateRangeFields'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { SwipeRow } from '@/components/common/SwipeRow'
import { EmptyState } from '@/components/common/EmptyState'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Copy, Download, Eye, MoreHorizontal, Paperclip, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type PaidFilter = 'paid' | 'unpaid'
type PresetPeriodFilter = Period
type PeriodFilter = PresetPeriodFilter | 'custom'

const TYPE_LABELS: Record<TxType, string> = {
  expense: 'รายจ่าย',
  income: 'รายรับ',
  transfer: 'โอนเงิน',
}

const PERIOD_LABELS: Record<PresetPeriodFilter, string> = {
  day: 'วันนี้',
  week: '7 วัน',
  month: 'เดือนนี้',
  lastMonth: 'เดือนที่แล้ว',
  quarter: '3 เดือน',
  year: 'ปีนี้',
  lastYear: 'ปีที่แล้ว',
  all: 'ทุกช่วง',
}

export function Transactions() {
  const data = useData()
  const { transactions, categories, accounts, payees, tags, liabilities, preferences, deleteTransaction } = data
  const { openAdd, openEdit, openCopy } = useTxDialog()
  const { openDrilldown } = useDrilldown()
  const [params, setParams] = useSearchParams()

  const [search, setSearch] = useState(params.get('q') ?? '')
  const [types, setTypes] = useState<TxType[]>([])
  const [categoryIds, setCategoryIds] = useState<string[]>([])
  const [accountIds, setAccountIds] = useState<string[]>([])
  const [payeeIds, setPayeeIds] = useState<string[]>([])
  const [tagIds, setTagIds] = useState<string[]>([])
  const [period, setPeriod] = useState<PeriodFilter>('all')
  const [customStart, setCustomStart] = useState(() => {
    const now = new Date()
    return toISODate(new Date(now.getFullYear(), now.getMonth(), 1))
  })
  const [customEnd, setCustomEnd] = useState(() => todayISO())
  const [paidFilters, setPaidFilters] = useState<PaidFilter[]>([])
  const [detail, setDetail] = useState<Transaction | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null)
  const [visibleCount, setVisibleCount] = useState(100)
  const deferredSearch = useDeferredValue(search)

  // Flash rows that were just created or edited (e.g. after sync or save).
  const prevTxSigRef = useRef<Map<string, string>>(new Map())
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    const prev = prevTxSigRef.current
    const next = new Map<string, string>()
    const changed: string[] = []
    for (const tx of transactions) {
      const sig = `${tx.date}|${tx.amount}|${tx.type}|${tx.accountId}|${tx.toAccountId ?? ''}|${tx.note ?? ''}|${tx.isPaid ? 1 : 0}`
      next.set(tx.id, sig)
      if (prev.size > 0 && prev.get(tx.id) !== sig) changed.push(tx.id)
    }
    const firstLoad = prev.size === 0
    prevTxSigRef.current = next
    if (firstLoad || changed.length === 0 || changed.length > 8) return
    setFlashIds(new Set(changed))
    const timer = window.setTimeout(() => setFlashIds(new Set()), 1400)
    return () => window.clearTimeout(timer)
  }, [transactions])

  // Deep link (Telegram "เปิดในแอป", notifications): /transactions?tx=<id>
  const openedTxRef = useRef<string | null>(null)
  useEffect(() => {
    const txId = params.get('tx')
    if (!txId || openedTxRef.current === txId) return
    const match = transactions.find((tx) => tx.id === txId)
    if (!match) return
    openedTxRef.current = txId
    setDetail(match)
  }, [params, transactions])

  const typeFilterOptions = useMemo<MultiSelectOption[]>(
    () =>
      (Object.keys(TYPE_LABELS) as TxType[]).map((value) => ({
        value,
        label: TYPE_LABELS[value],
      })),
    []
  )
  const paidFilterOptions = useMemo<MultiSelectOption[]>(
    () => [
      { value: 'paid', label: 'ชำระแล้ว' },
      { value: 'unpaid', label: 'ค้างชำระ' },
    ],
    []
  )
  const categoryFilterOptions = useMemo<MultiSelectOption[]>(
    () =>
      categories.map((category) => ({
        value: category.id,
        label: category.name,
        icon: category.icon || '📦',
        image: category.image,
      })),
    [categories]
  )
  const accountFilterOptions = useMemo<MultiSelectOption[]>(
    () =>
      accounts.map((account) => ({
        value: account.id,
        label: account.name,
        icon: '💳',
        image: account.image,
      })),
    [accounts]
  )
  const payeeFilterOptions = useMemo<MultiSelectOption[]>(
    () =>
      payees.map((payee) => ({
        value: payee.id,
        label: payee.name,
        icon: '🏪',
        image: payee.image,
      })),
    [payees]
  )
  const tagFilterOptions = useMemo<MultiSelectOption[]>(
    () =>
      tags.map((tag) => ({
        value: tag.id,
        label: `#${tag.name}`,
        icon: '#',
        image: tag.image,
      })),
    [tags]
  )

  useEffect(() => {
    setSearch(params.get('q') ?? '')
  }, [params])

  const range = useMemo(() => {
    if (period === 'custom') return customDateRange(customStart, customEnd)
    if (period === 'all') return undefined
    return periodRange(period)
  }, [period, customStart, customEnd])

  useEffect(() => {
    setVisibleCount(100)
  }, [search, types, categoryIds, accountIds, payeeIds, tagIds, range, paidFilters])

  const filtered = useMemo(() => {
    const list = filterTransactions(transactions, {
      search: deferredSearch,
      type: types.length > 0 ? types : 'all',
      categoryId: categoryIds.length > 0 ? categoryIds : undefined,
      accountId: accountIds.length > 0 ? accountIds : undefined,
      payeeId: payeeIds.length > 0 ? payeeIds : undefined,
      tagId: tagIds.length > 0 ? tagIds : undefined,
      range,
    })
    const cardAccountIds = new Set(
      accounts.filter((account) => account.type === 'credit').map((account) => account.id)
    )
    const isCardExpense = (tx: Transaction) =>
      tx.type === 'expense' && cardAccountIds.has(tx.accountId)
    return list
      .filter((tx) => {
        if (paidFilters.length === 0) return true
        if (!isCardExpense(tx)) return false
        return (
          (paidFilters.includes('paid') && tx.isPaid) ||
          (paidFilters.includes('unpaid') && !tx.isPaid)
        )
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [
    transactions,
    accounts,
    deferredSearch,
    types,
    categoryIds,
    accountIds,
    payeeIds,
    tagIds,
    range,
    paidFilters,
  ])

  type TxSortKey = 'date' | 'category' | 'note' | 'account' | 'amount'

  const categoryNameById = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories]
  )
  const accountNameById = useMemo(() => {
    const map = new Map(accounts.map((account) => [account.id, account.name]))
    return map
  }, [accounts])
  const getTxSortValue = useCallback(
    (tx: Transaction, key: TxSortKey) => {
      switch (key) {
        case 'date':
          return tx.date
        case 'category':
          if (tx.splits && tx.splits.length > 0) {
            return tx.splits
              .map((split) => categoryNameById.get(split.categoryId) ?? '')
              .filter(Boolean)
              .join(', ')
          }
          return tx.categoryId ? categoryNameById.get(tx.categoryId) ?? '' : 'โอนเงิน'
        case 'note':
          return plainNote(tx.note)
        case 'account':
          return accountNameById.get(tx.accountId) ?? tx.accountId.replace('liability_', 'เงินกู้: ')
        case 'amount':
          return tx.amount
      }
    },
    [categoryNameById, accountNameById]
  )
  const {
    sorted: sortedFiltered,
    sortKey: txSortKey,
    sortDir: txSortDir,
    toggleSort: toggleTxSort,
  } = useTableSort<Transaction, TxSortKey>(filtered, getTxSortValue, 'date', 'desc')

  const visibleRows = sortedFiltered.slice(0, visibleCount)
  const dayGroups = useMemo(() => {
    const groups = new Map<string, { date: string; rows: Transaction[]; income: number; expense: number }>()
    visibleRows.forEach((tx) => {
      const date = tx.date.slice(0, 10)
      let group = groups.get(date)
      if (!group) {
        group = { date, rows: [], income: 0, expense: 0 }
        groups.set(date, group)
      }
      group.rows.push(tx)
      if (tx.type === 'income') group.income += tx.amount
      if (tx.type === 'expense') group.expense += tx.amount
    })
    return [...groups.values()]
  }, [visibleRows])

  const income = sumTransactions(filtered, 'income')
  const expense = sumTransactions(filtered, 'expense')
  const drillRange = range

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast.error('ไม่มีข้อมูลให้ส่งออก')
      return
    }
    const rows = [
      ['date', 'type', 'category', 'note', 'account', 'tags', 'amount', 'paid', 'installment'],
      ...filtered.map((tx) => {
        const account = accounts.find((item) => item.id === tx.accountId)
        const cardPaid = tx.type === 'expense' && account?.type === 'credit' ? (tx.isPaid ? 'yes' : 'no') : ''
        return [
          tx.date,
          tx.type,
          categories.find((item) => item.id === tx.categoryId)?.name ?? '',
          plainNote(tx.note),
          account?.name ?? '',
          (tx.tagIds ?? []).map((id) => tags.find((tag) => tag.id === id)?.name ?? '').join('|'),
          String(tx.amount),
          cardPaid,
          tx.installmentNo ? `${tx.installmentNo}/${tx.installmentTotal}` : '',
        ]
      }),
    ]
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `mywealth-transactions-${todayISO()}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('ส่งออก CSV แล้ว', { description: `${filtered.length} รายการ` })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-ios-green/10 px-3 py-1 font-medium text-ios-green">
            รายรับ {formatMoney(income, preferences)}
          </span>
          <span className="rounded-full bg-ios-red/10 px-3 py-1 font-medium text-ios-red">
            รายจ่าย {formatMoney(expense, preferences)}
          </span>
          <span className="rounded-full bg-ios-blue/10 px-3 py-1 font-medium text-ios-blue">
            สุทธิ {formatMoney(income - expense, preferences, { sign: true })}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            ส่งออก
          </Button>
          <Button className="gap-2" onClick={() => openAdd('expense')}>
            <Plus className="h-4 w-4" />
            เพิ่มรายการ
          </Button>
        </div>
      </div>

      <div className="ios-card space-y-2 p-3">
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ios-label-tertiary" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setParams(event.target.value ? { q: event.target.value } : {})
              }}
              placeholder="ค้นหาบันทึก..."
              className="pl-9"
            />
          </div>

          <div className="lg:w-44">
            <MultiSelectFilter
              options={typeFilterOptions}
              selected={types}
              onChange={(next) => setTypes(next as TxType[])}
              placeholder="ทุกประเภท"
            />
          </div>

          <Select value={period} onValueChange={(value) => setPeriod(value as PeriodFilter)}>
            <SelectTrigger className="lg:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(PERIOD_LABELS) as PresetPeriodFilter[]).map((value) => (
                <SelectItem key={value} value={value}>
                  {PERIOD_LABELS[value]}
                </SelectItem>
              ))}
              <SelectItem value="custom">กำหนดเอง</SelectItem>
            </SelectContent>
          </Select>

          <div className="lg:w-44">
            <MultiSelectFilter
              options={paidFilterOptions}
              selected={paidFilters}
              onChange={(next) => setPaidFilters(next as PaidFilter[])}
              placeholder="ทุกสถานะ"
            />
          </div>
        </div>

        {period === 'custom' && (
          <div className="rounded-ios border border-ios-gray-5 bg-ios-bg-secondary/60 p-2.5 dark:border-gray-800 dark:bg-gray-900/60">
            <CustomDateRangeFields
              start={customStart}
              end={customEnd}
              onStartChange={setCustomStart}
              onEndChange={setCustomEnd}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <MultiSelectFilter
            options={categoryFilterOptions}
            selected={categoryIds}
            onChange={setCategoryIds}
            placeholder="ทุกหมวดหมู่"
            searchPlaceholder="ค้นหาหมวดหมู่…"
          />
          <MultiSelectFilter
            options={accountFilterOptions}
            selected={accountIds}
            onChange={setAccountIds}
            placeholder="ทุกบัญชี"
            searchPlaceholder="ค้นหาบัญชี…"
          />
          <MultiSelectFilter
            options={payeeFilterOptions}
            selected={payeeIds}
            onChange={setPayeeIds}
            placeholder="ทุกผู้รับ/จ่าย"
            searchPlaceholder="ค้นหาผู้รับ/จ่าย…"
          />
          <MultiSelectFilter
            options={tagFilterOptions}
            selected={tagIds}
            onChange={setTagIds}
            placeholder="ทุกแท็ก"
            searchPlaceholder="ค้นหาแท็ก…"
          />
        </div>
      </div>

      <div className="ios-card">
        {/* Mobile: card list (keeps the table for sortable desktop) */}
        <div className="flex items-center justify-between gap-2 border-b border-ios-gray-5 px-3 py-2 sm:hidden dark:border-gray-800">
          <span className="text-[11px] text-ios-label-tertiary">เรียงตาม</span>
          <div className="flex gap-1">
            {([
              { key: 'date', label: 'วันที่' },
              { key: 'amount', label: 'จำนวน' },
              { key: 'category', label: 'หมวด' },
            ] as const).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleTxSort(item.key)}
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                  txSortKey === item.key
                    ? 'bg-ios-blue/10 text-ios-blue'
                    : 'text-ios-label-tertiary'
                )}
              >
                {item.label}
                {txSortKey === item.key ? (txSortDir === 'asc' ? ' ↑' : ' ↓') : ''}
              </button>
            ))}
          </div>
        </div>

        <ul className="divide-y divide-ios-gray-5 sm:hidden dark:divide-gray-800">
          {sortedFiltered.length === 0 ? (
            <li className="px-3 py-6">
              <EmptyState
                title="ไม่พบรายการที่ตรงกับเงื่อนไข"
                hint="ลองล้างตัวกรองหรือปรับช่วงวันที่ดูอีกครั้ง"
              />
            </li>
          ) : (
            dayGroups.map((group) => (
              <Fragment key={group.date}>
                <li className="sticky top-14 z-20 flex items-center justify-between gap-2 border-y border-ios-gray-5/70 bg-ios-bg-primary/90 px-3 py-1.5 text-[11px] font-semibold text-ios-label-secondary backdrop-blur-md first:border-t-0 dark:border-gray-800">
                  <span>
                    {new Date(`${group.date}T12:00`).toLocaleDateString('th-TH', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                  <span className="flex items-center gap-2 text-[10px] font-medium">
                    {group.income > 0 && (
                      <span className="text-ios-green">+{formatMoney(group.income, preferences)}</span>
                    )}
                    {group.expense > 0 && (
                      <span className="text-ios-red">−{formatMoney(group.expense, preferences)}</span>
                    )}
                  </span>
                </li>
                {group.rows.map((tx) => {
              const category = primaryCategoryForTx(tx, categories)
              const payee = payees.find((item) => item.id === tx.payeeId)
              const account = accounts.find((item) => item.id === tx.accountId)
              const toAccount = accounts.find((item) => item.id === tx.toAccountId)
              const txTags = tags.filter((tag) => tx.tagIds?.includes(tag.id))
              const timeLabel = tx.date.includes('T') ? tx.date.slice(11, 16) : ''
              const attachmentUrls = tx.images && tx.images.length > 0 ? tx.images : tx.image ? [tx.image] : []
              const attachmentCount = attachmentUrls.length
              const receiptUrls = attachmentUrls.filter(isImageAttachmentUrl).slice(0, 3)
              const paysCard = tx.type === 'transfer' && toAccount?.type === 'credit'
              const categoryItems =
                tx.splits && tx.splits.length > 0
                  ? tx.splits.flatMap((split) => {
                      const entry = categories.find((item) => item.id === split.categoryId)
                      return entry ? [entry] : []
                    })
                  : category
                    ? [category]
                    : []
              const categoryNames = categoryItems.map((entry) => entry.name)
              return (
                <SwipeRow
                  key={tx.id}
                  className="stagger-row relative"
                  flash={flashIds.has(tx.id)}
                  onEdit={() => openEdit(tx)}
                  onDelete={() => setPendingDelete(tx)}
                >
                  <button
                    type="button"
                    onClick={() => setDetail(tx)}
                    className="flex w-full items-start gap-2.5 px-3 py-2.5 pr-10 text-left transition-colors active:bg-ios-bg-secondary dark:active:bg-gray-900"
                  >
                    <CategoryAvatar category={category} size="sm" type={tx.type} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-ios-label-primary">
                          {plainNote(tx.note) || payee?.name || categoryNames.join(' • ') || 'โอนเงิน'}
                        </span>
                        <span
                          className={cn(
                            'shrink-0 text-sm font-semibold',
                            tx.type === 'income'
                              ? 'text-ios-green'
                              : tx.type === 'transfer'
                                ? 'text-ios-blue'
                                : 'text-ios-red'
                          )}
                        >
                          {formatMoney(tx.amount, preferences, { sign: tx.type === 'income' })}
                        </span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-ios-label-tertiary">
                        <span className="pr-0.5">
                          {formatShortDate(tx.date)}
                          {timeLabel ? ` · ${timeLabel}` : ''}
                        </span>
                        {tx.placeName && (
                          <span className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-ios-blue/10 px-1.5 py-px text-ios-blue">
                            📍 <span className="truncate">{tx.placeName}</span>
                          </span>
                        )}
                        {account && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 dark:bg-gray-800">
                            <EntityAvatar
                              image={account.image}
                              fallback="💳"
                              color="#007aff"
                              size="xs"
                              shape="rounded"
                              className="h-3.5 w-3.5 text-[9px]"
                            />
                            {tx.type === 'expense' ? 'จาก ' : tx.type === 'income' ? 'เข้า ' : ''}
                            {account.name}
                            {tx.type === 'transfer' && toAccount && (
                              <>
                                <span className="mx-0.5">→</span>
                                <EntityAvatar
                                  image={toAccount.image}
                                  fallback="💳"
                                  color="#34c759"
                                  size="xs"
                                  shape="rounded"
                                  className="h-3.5 w-3.5 text-[9px]"
                                />
                                {toAccount.name}
                              </>
                            )}
                          </span>
                        )}
                        {categoryItems.map((entry, index) => (
                          <span
                            key={`${entry.id}-${index}`}
                            className="inline-flex items-center gap-0.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 dark:bg-gray-800"
                          >
                            <CategoryAvatar
                              category={entry}
                              size="xs"
                              className="h-3.5 w-3.5 text-[9px]"
                            />
                            {entry.name}
                          </span>
                        ))}
                        {payee && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-ios-bg-secondary px-1.5 py-0.5 dark:bg-gray-800">
                            <EntityAvatar
                              image={payee.image}
                              fallback="🏪"
                              size="xs"
                              className="h-3.5 w-3.5 text-[9px]"
                            />
                            {payee.name}
                          </span>
                        )}
                        {tx.installmentParentId && (
                          <span className="text-ios-purple">
                            ผ่อน {tx.installmentNo}/{tx.installmentTotal}
                          </span>
                        )}
                        {tx.type === 'expense' && account?.type === 'credit' && !tx.isPaid && (
                          <span className="text-ios-orange">ค้างชำระ</span>
                        )}
                        {paysCard && <span className="text-ios-blue">ชำระบัตร</span>}
                        {attachmentCount > 0 &&
                          (receiptUrls.length > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="flex -space-x-1.5">
                                {receiptUrls.map((url, index) => (
                                  <img
                                    key={`${url.slice(0, 24)}-${index}`}
                                    src={imageDisplayUrl(url)}
                                    alt=""
                                    loading="lazy"
                                    className="h-6 w-6 rounded-md border border-white object-cover shadow-sm dark:border-gray-900"
                                  />
                                ))}
                              </span>
                              {attachmentCount > 3 && <span>+{attachmentCount - 3}</span>}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5">
                              <Paperclip className="h-3 w-3" />
                              {attachmentCount}
                            </span>
                          ))}
                      </span>
                      {txTags.length > 0 && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {txTags.map((tag) => (
                            <span
                              key={tag.id}
                              className="inline-flex items-center gap-0.5 rounded-full bg-ios-blue/10 px-1.5 text-[10px] text-ios-blue"
                            >
                              {tag.image && (
                                <CachedImage
                                  src={tag.image}
                                  alt=""
                                  className="h-3 w-3 rounded-[24%] object-contain"
                                />
                              )}
                              #{tag.name}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1 h-7 w-7 rounded-full bg-ios-bg-primary/80 text-ios-label-tertiary backdrop-blur"
                        aria-label="ตัวเลือกเพิ่มเติม"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem onClick={() => setDetail(tx)}>
                        <Eye className="mr-2 h-3.5 w-3.5" />
                        ดูรายละเอียด
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => openEdit(tx)}>
                        <Pencil className="mr-2 h-3.5 w-3.5" />
                        แก้ไข
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => openCopy(tx)}>
                        <Copy className="mr-2 h-3.5 w-3.5" />
                        ทำซ้ำ
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-ios-red" onClick={() => setPendingDelete(tx)}>
                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                        ลบ
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SwipeRow>
                )
              })}
              </Fragment>
            ))
          )}
        </ul>

        <div className="hidden overflow-x-auto rounded-b-[var(--radius-ios-lg)] sm:block">
          <table className="w-full min-w-0 sm:min-w-[820px]">
            <thead className="bg-ios-bg-secondary dark:bg-gray-900">
              <tr>
                <SortableTh label="วันที่" columnKey="date" sortKey={txSortKey} sortDir={txSortDir} onSort={toggleTxSort} className="w-[68px] px-2 py-2.5 sm:w-auto sm:px-3" />
                <SortableTh label="หมวดหมู่" columnKey="category" sortKey={txSortKey} sortDir={txSortDir} onSort={toggleTxSort} className="w-12 px-2 py-2.5 sm:w-auto sm:px-3" />
                <SortableTh label="บันทึก" columnKey="note" sortKey={txSortKey} sortDir={txSortDir} onSort={toggleTxSort} className="px-2 py-2.5 sm:px-3" />
                <SortableTh label="บัญชี" columnKey="account" sortKey={txSortKey} sortDir={txSortDir} onSort={toggleTxSort} className="hidden px-3 py-2.5 sm:table-cell" />
                <SortableTh label="จำนวน" columnKey="amount" sortKey={txSortKey} sortDir={txSortDir} onSort={toggleTxSort} align="right" className="px-2 py-2.5 sm:px-3" />
                <th className="hidden px-3 py-2.5 text-center text-xs font-semibold text-ios-label-tertiary sm:table-cell">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
              {sortedFiltered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-sm text-ios-label-tertiary">
                    ไม่พบรายการที่ตรงกับเงื่อนไข
                  </td>
                </tr>
              ) : (
                visibleRows.map((tx) => {
                  const category = primaryCategoryForTx(tx, categories)
                  const hasSplits = Boolean(tx.splits && tx.splits.length > 0)
                  const account = accounts.find((item) => item.id === tx.accountId)
                  const liabilityFromId = tx.accountId.startsWith('liability_')
                    ? tx.accountId.slice('liability_'.length)
                    : ''
                  const liabilityToId = (tx.toAccountId ?? '').startsWith('liability_')
                    ? (tx.toAccountId ?? '').slice('liability_'.length)
                    : ''
                  const liabilityFrom = liabilityFromId
                    ? liabilities.find((item) => item.id === liabilityFromId)
                    : undefined
                  const liabilityTo = liabilityToId
                    ? liabilities.find((item) => item.id === liabilityToId)
                    : undefined
                  const accountName = account?.name ?? (liabilityFrom ? `เงินกู้: ${liabilityFrom.name}` : '')
                  const toAccountName =
                    accounts.find((item) => item.id === tx.toAccountId)?.name ??
                    (liabilityTo ? `เงินกู้: ${liabilityTo.name}` : '')
                  const payee = payees.find((item) => item.id === tx.payeeId)
                  return (
                    <tr
                      key={tx.id}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900',
                        flashIds.has(tx.id) && 'row-flash'
                      )}
                      onClick={() => setDetail(tx)}
                    >
                      <td className="whitespace-nowrap px-2 py-2.5 text-xs text-ios-label-secondary sm:px-3">
                        {new Date(tx.date).toLocaleDateString('th-TH', {
                          day: '2-digit',
                          month: 'short',
                          year: '2-digit',
                        })}
                        <span className="ml-1 hidden text-[10px] text-ios-label-tertiary sm:inline">
                          {new Date(tx.date).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 sm:px-3">
                        {hasSplits ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {tx.splits!.map((split, index) => {
                              const splitCategory = categories.find((item) => item.id === split.categoryId)
                              if (!splitCategory) return null
                              return (
                                <button
                                  key={index}
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    openDrilldown({
                                      title: splitCategory.name,
                                      type: tx.type === 'income' ? 'income' : 'expense',
                                      categoryId: splitCategory.id,
                                      range: drillRange,
                                    })
                                  }}
                                  className="flex items-center gap-1 rounded-md px-1 py-0.5 text-[11px] text-ios-label-primary transition-colors hover:bg-ios-blue/10 hover:text-ios-blue"
                                >
                                  <CategoryAvatar category={splitCategory} size="xs" />
                                  <span className="hidden sm:inline">{splitCategory.name}</span>
                                </button>
                              )
                            })}
                          </div>
                        ) : category ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              openDrilldown({
                                title: category.name,
                                type: tx.type === 'income' ? 'income' : 'expense',
                                categoryId: category.id,
                                range: drillRange,
                              })
                            }}
                            className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs text-ios-label-primary transition-colors hover:bg-ios-blue/10 hover:text-ios-blue"
                          >
                            <CategoryAvatar category={category} size="xs" type={tx.type} />
                            <span className="hidden truncate sm:inline">{category.name}</span>
                          </button>
                        ) : (
                          <span className="flex items-center gap-1.5 text-xs text-ios-label-primary">
                            <CategoryAvatar category={null} size="xs" type={tx.type} />
                            <span className="hidden sm:inline">โอนเงิน</span>
                          </span>
                        )}
                      </td>
                      <td className="max-w-[220px] px-2 py-2.5 sm:px-3">
                        <div className="flex items-center gap-1.5">
                          {(tx.image || (tx.images && tx.images.length > 0)) && (
                            <Paperclip className="h-3 w-3 shrink-0 text-ios-label-tertiary" />
                          )}
                          <span className="truncate text-xs text-ios-label-primary">{plainNote(tx.note)}</span>
                        </div>
                        {tx.placeName && (
                          <p className="mt-0.5 truncate text-[10px] text-ios-blue">📍 {tx.placeName}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-1">
                          {payee && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                openDrilldown({
                                  title: payee.name,
                                  payeeId: payee.id,
                                  range: drillRange,
                                })
                              }}
                              className="flex items-center gap-1 rounded-md text-[10px] text-ios-label-tertiary transition-colors hover:text-ios-blue"
                            >
                              <EntityAvatar
                                image={payee.image}
                                fallback="🏪"
                                size="xs"
                                className="h-4 w-4 text-[9px]"
                              />
                              {payee.name}
                            </button>
                          )}
                          {tx.installmentParentId && (
                            <span className="rounded-full bg-ios-purple/10 px-1.5 text-[10px] text-ios-purple">
                              ผ่อน {tx.installmentNo}/{tx.installmentTotal}
                            </span>
                          )}
                          {tx.type === 'expense' && account?.type === 'credit' && !tx.isPaid && (
                            <span className="rounded-full bg-ios-orange/10 px-1.5 text-[10px] text-ios-orange">
                              ค้างชำระ
                            </span>
                          )}
                          {tags
                            .filter((tag) => tx.tagIds?.includes(tag.id))
                            .map((tag) => (
                              <span
                                key={tag.id}
                                className="flex items-center gap-0.5 rounded-full bg-ios-blue/10 px-1.5 text-[10px] text-ios-blue"
                              >
                                {tag.image && <CachedImage src={tag.image} alt="" className="h-2.5 w-2.5 rounded-[24%] object-contain" />}
                                #{tag.name}
                              </span>
                            ))}
                        </div>
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        {account || liabilityFrom ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              if (account) {
                                openDrilldown({
                                  title: account.name,
                                  accountId: account.id,
                                  range: drillRange,
                                })
                              }
                            }}
                            className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left text-xs text-ios-label-tertiary transition-colors hover:bg-ios-blue/10 hover:text-ios-blue"
                          >
                            <EntityAvatar
                              image={account?.image ?? liabilityFrom?.image}
                              fallback="💳"
                              color="#007aff"
                              size="xs"
                              shape="rounded"
                              className="h-5 w-5 text-[10px]"
                            />
                            <span>
                              {accountName}
                              {toAccountName && (
                                <span className="block text-[10px]">→ {toAccountName}</span>
                              )}
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-ios-label-tertiary">-</span>
                        )}
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-2 py-2.5 text-right text-xs font-semibold sm:px-3 sm:text-sm',
                          tx.type === 'income'
                            ? 'text-ios-green'
                            : tx.type === 'transfer'
                              ? 'text-ios-blue'
                              : 'text-ios-red'
                        )}
                      >
                        {formatMoney(tx.amount, preferences, { sign: tx.type === 'income' })}
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        <div className="flex items-center justify-center">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label="ตัวเลือกเพิ่มเติม"
                                onClick={(event) => event.stopPropagation()}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                              <DropdownMenuItem
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setDetail(tx)
                                }}
                              >
                                <Eye className="mr-2 h-3.5 w-3.5" />
                                ดูรายละเอียด
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openEdit(tx)
                                }}
                              >
                                <Pencil className="mr-2 h-3.5 w-3.5" />
                                แก้ไข
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openCopy(tx)
                                }}
                              >
                                <Copy className="mr-2 h-3.5 w-3.5" />
                                ทำซ้ำ
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-ios-red"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setPendingDelete(tx)
                                }}
                              >
                                <Trash2 className="mr-2 h-3.5 w-3.5" />
                                ลบ
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ios-gray-5 px-3 py-2 text-xs text-ios-label-tertiary dark:border-gray-800">
          <span>
            แสดง {visibleRows.length} จาก {filtered.length} รายการ (ทั้งหมด {transactions.length})
          </span>
          <span>คงเหลือ {formatMoney(income - expense, preferences, { sign: true })}</span>
        </div>
        {filtered.length > visibleRows.length && (
          <div className="border-t border-ios-gray-5 p-3 text-center dark:border-gray-800">
            <Button variant="outline" size="sm" onClick={() => setVisibleCount((prev) => prev + 100)}>
              แสดงเพิ่มอีก {Math.min(100, filtered.length - visibleRows.length)} รายการ
            </Button>
          </div>
        )}
      </div>

      <TransactionDetailDialog transaction={detail} onClose={() => setDetail(null)} />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="ลบรายการนี้?"
        description={plainNote(pendingDelete?.note)}
        confirmLabel="ลบ"
        destructive
        onConfirm={() => {
          if (pendingDelete) deleteTransaction(pendingDelete.id)
        }}
      />
    </div>
  )
}
