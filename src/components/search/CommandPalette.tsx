import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Banknote,
  CreditCard,
  FileText,
  Landmark,
  LayoutDashboard,
  List,
  Plus,
  RefreshCw,
  Search,
  Tag,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useData } from '@/lib/store'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { NAV_ITEMS } from '@/lib/nav'
import { formatShortDate, formatMoney } from '@/lib/format'
import type { Transaction } from '@/lib/types'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'

const RECENT_KEY = 'myfin:recent-searches'

interface PaletteItem {
  id: string
  label: string
  subtitle?: string
  icon: ReactNode
  run: () => void
}

interface PaletteGroup {
  label: string
  items: PaletteItem[]
}

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    return raw ? (JSON.parse(raw) as string[]).slice(0, 5) : []
  } catch {
    return []
  }
}

function writeRecent(value: string) {
  const text = value.trim()
  if (!text) return
  const next = [text, ...readRecent().filter((item) => item !== text)].slice(0, 5)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const data = useData()
  const { transactions, accounts, categories, assets, payees, tags, liabilities, preferences } = data
  const { openAdd } = useTxDialog()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [recent] = useState<string[]>(() => readRecent())
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40)
    return () => window.clearTimeout(timer)
  }, [open])

  const run = (action: () => void) => {
    writeRecent(query)
    onOpenChange(false)
    window.setTimeout(action, 0)
  }

  const openMaster = (kind: string, id: string) =>
    navigate(`/masters?tab=${kind}&edit=${encodeURIComponent(id)}`)

  const groups = useMemo<PaletteGroup[]>(() => {
    const text = query.trim().toLowerCase()
    const matches = (...values: Array<string | number | undefined>) =>
      text.length === 0 ||
      values.some((value) => String(value ?? '').toLowerCase().includes(text))

    const pageItems: PaletteItem[] = NAV_ITEMS.filter((item) => matches(item.label)).map((item) => ({
      id: `page-${item.id}`,
      label: item.label,
      subtitle: item.href,
      icon: <FileText className="h-4 w-4" />,
      run: () => navigate(item.href),
    }))
    if (matches('งบดุล')) {
      pageItems.push({
        id: 'page-balance-sheet',
        label: 'งบดุล',
        subtitle: 'รายงาน › งบดุล',
        icon: <FileText className="h-4 w-4" />,
        run: () => navigate('/reports'),
      })
    }
    if (matches('กระแสเงินสด')) {
      pageItems.push({
        id: 'page-cash-flow',
        label: 'กระแสเงินสด',
        subtitle: 'รายงาน › กระแสเงินสด',
        icon: <FileText className="h-4 w-4" />,
        run: () => navigate('/reports'),
      })
    }

    const actionItems: PaletteItem[] = [
      { label: 'เพิ่มรายจ่าย', run: () => openAdd('expense'), icon: <Plus className="h-4 w-4" /> },
      { label: 'เพิ่มรายรับ', run: () => openAdd('income'), icon: <Plus className="h-4 w-4" /> },
      { label: 'โอนเงิน', run: () => openAdd('transfer'), icon: <Wallet className="h-4 w-4" /> },
      {
        label: 'คาดการณ์เงินสด 30/90 วัน',
        run: () => navigate('/forecast'),
        icon: <TrendingUp className="h-4 w-4" />,
      },
      {
        label: 'จำลองการโปะหนี้',
        run: () => navigate('/liabilities/payoff'),
        icon: <Banknote className="h-4 w-4" />,
      },
      {
        label: 'ซิงก์ข้อมูลเดี๋ยวนี้',
        run: () => data.retrySync(),
        icon: <RefreshCw className="h-4 w-4" />,
      },
    ]
      .filter((item) => matches(item.label))
      .map((item, index) => ({ ...item, id: `action-${index}` }))

    const payeeName = (id?: string) => payees.find((item) => item.id === id)?.name ?? ''
    const categoryName = (id?: string) =>
      categories.find((item) => item.id === id)?.name ?? ''
    const accountName = (id?: string) => accounts.find((item) => item.id === id)?.name ?? ''

    const txItems: PaletteItem[] = transactions
      .filter((tx) =>
        matches(
          plainNote(tx.note),
          tx.amount,
          payeeName(tx.payeeId),
          categoryName(tx.categoryId),
          accountName(tx.accountId),
          tx.date.slice(0, 10)
        )
      )
      .slice(0, 7)
      .map((tx) => ({
        id: `tx-${tx.id}`,
        label: plainNote(tx.note) || payeeName(tx.payeeId) || categoryName(tx.categoryId) || 'รายการ',
        subtitle: `${formatShortDate(tx.date)} • ${formatMoney(tx.amount, preferences)}${
          categoryName(tx.categoryId) ? ` • ${categoryName(tx.categoryId)}` : ''
        }`,
        icon: <List className="h-4 w-4" />,
        run: () => setDetailTx(tx),
      }))

    const accountItems: PaletteItem[] = accounts
      .filter((item) => matches(item.name))
      .slice(0, 4)
      .map((item) => ({
        id: `account-${item.id}`,
        label: item.name,
        subtitle: 'บัญชี',
        icon: <Wallet className="h-4 w-4" />,
        run: () => openMaster('account', item.id),
      }))

    const categoryItems: PaletteItem[] = categories
      .filter((item) => matches(item.name))
      .slice(0, 4)
      .map((item) => ({
        id: `category-${item.id}`,
        label: item.name,
        subtitle: item.type === 'income' ? 'หมวดรายรับ' : 'หมวดรายจ่าย',
        icon: <Tag className="h-4 w-4" />,
        run: () => openMaster('category', item.id),
      }))

    const payeeItems: PaletteItem[] = payees
      .filter((item) => matches(item.name))
      .slice(0, 4)
      .map((item) => ({
        id: `payee-${item.id}`,
        label: item.name,
        subtitle: 'ผู้รับ/จ่าย',
        icon: <CreditCard className="h-4 w-4" />,
        run: () => openMaster('payee', item.id),
      }))

    const assetItems: PaletteItem[] = assets
      .filter((item) => matches(item.name, item.symbol))
      .slice(0, 4)
      .map((item) => ({
        id: `asset-${item.id}`,
        label: item.name,
        subtitle: 'สินทรัพย์ลงทุน',
        icon: <TrendingUp className="h-4 w-4" />,
        run: () => openMaster('asset', item.id),
      }))

    const liabilityItems: PaletteItem[] = liabilities
      .filter((item) => matches(item.name))
      .slice(0, 4)
      .map((item) => ({
        id: `liability-${item.id}`,
        label: item.name,
        subtitle: `คงเหลือ ${formatMoney(item.remaining, preferences)}`,
        icon: <Landmark className="h-4 w-4" />,
        run: () => openMaster('liability', item.id),
      }))

    const tagItems: PaletteItem[] = tags
      .filter((item) => matches(item.name))
      .slice(0, 3)
      .map((item) => ({
        id: `tag-${item.id}`,
        label: `#${item.name}`,
        subtitle: 'แท็ก',
        icon: <Tag className="h-4 w-4" />,
        run: () => openMaster('tag', item.id),
      }))

    const result: PaletteGroup[] = [
      { label: 'ทางลัด', items: actionItems },
      { label: 'ไปที่หน้า', items: pageItems },
      { label: 'รายการ', items: txItems },
      { label: 'บัญชี', items: accountItems },
      { label: 'หมวดหมู่', items: categoryItems },
      { label: 'ผู้รับ/จ่าย', items: payeeItems },
      { label: 'สินทรัพย์', items: assetItems },
      { label: 'หนี้สิน', items: liabilityItems },
      { label: 'แท็ก', items: tagItems },
    ]
    return result.filter((group) => group.items.length > 0)
  }, [
    query,
    transactions,
    accounts,
    categories,
    assets,
    payees,
    tags,
    liabilities,
    preferences,
    navigate,
    openAdd,
    data,
  ])

  const flatItems = groups.flatMap((group) => group.items)
  const activeItem = flatItems[Math.min(active, Math.max(0, flatItems.length - 1))]

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => Math.min(flatItems.length - 1, value + 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(0, value - 1))
      return
    }
    if (event.key === 'Enter' && activeItem) {
      event.preventDefault()
      run(activeItem.run)
    }
  }

  let index = -1

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          instant
          className="top-[10%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[14%]"
        >
          <DialogTitle className="sr-only">ค้นหาทั้งแอป</DialogTitle>
          <DialogDescription className="sr-only">
            ค้นหารายการ บัญชี หมวดหมู่ หน้า และทางลัด
          </DialogDescription>
          <div className="flex items-center gap-2 border-b border-ios-gray-5 px-4 dark:border-gray-800">
            <Search className="h-4 w-4 shrink-0 text-ios-label-tertiary" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={handleKeyDown}
              placeholder="ค้นหารายการ, บัญชี, หมวด, หน้า…"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm text-ios-label-primary outline-none placeholder:text-ios-label-tertiary"
            />
            <span className="rounded border border-ios-gray-5 px-1.5 py-0.5 text-[10px] text-ios-label-tertiary dark:border-gray-800">
              ESC
            </span>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-2">
            {groups.length === 0 ? (
              <div className="px-3 py-6 text-center">
                <p className="text-sm text-ios-label-tertiary">ไม่พบผลลัพธ์สำหรับ “{query}”</p>
                <p className="mt-1 text-[11px] text-ios-label-tertiary">ลองค้นหาคำเหล่านี้</p>
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {['บัตรเครดิต', 'เงินกู้', 'งบประมาณ', 'ตั้งค่า'].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setQuery(suggestion)
                        setActive(0)
                        inputRef.current?.focus()
                      }}
                      className="rounded-full bg-ios-bg-secondary px-2.5 py-1 text-[11px] text-ios-label-secondary transition-colors hover:bg-ios-gray-5 dark:bg-gray-900 dark:hover:bg-gray-800"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.label} className="mb-1">
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    index += 1
                    const selected = index === active
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActive(flatItems.indexOf(item))}
                        onClick={() => run(item.run)}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-[scale,background-color] duration-150 [transition-timing-function:var(--ease-out)] active:scale-[0.995] motion-reduce:transition-none motion-reduce:active:scale-100',
                          selected
                            ? 'bg-ios-bg-secondary dark:bg-gray-800'
                            : 'hover:bg-ios-bg-secondary/70 dark:hover:bg-gray-800/70'
                        )}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ios-bg-secondary text-ios-label-secondary dark:bg-gray-900">
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-ios-label-primary">
                            {item.label}
                          </span>
                          {item.subtitle && (
                            <span className="block truncate text-[11px] text-ios-label-tertiary">
                              {item.subtitle}
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-ios-gray-5 px-3 py-2 text-[10px] text-ios-label-tertiary dark:border-gray-800">
            <span>↑↓ เลือก</span>
            <span>Enter เปิด</span>
            <span className="ml-auto hidden items-center gap-1 sm:flex">
              <LayoutDashboard className="h-3 w-3" /> ทุกหน้าในที่เดียว
            </span>
          </div>

          {recent.length > 0 && !query && (
            <div className="border-t border-ios-gray-5 px-3 py-2 dark:border-gray-800">
              <p className="mb-1 text-[10px] uppercase tracking-wide text-ios-label-tertiary">
                ค้นหาล่าสุด
              </p>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setQuery(item)
                      setActive(0)
                      inputRef.current?.focus()
                    }}
                    className="rounded-full bg-ios-bg-secondary px-2 py-0.5 text-[11px] text-ios-label-secondary dark:bg-gray-900"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
    </>
  )
}
