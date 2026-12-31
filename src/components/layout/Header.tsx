import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { NAV_ITEMS } from '@/lib/nav'
import {
  VISUAL_THEMES,
  VISUAL_THEME_GROUPS,
  visualThemeBackground,
  visualThemeGroup,
} from '@/lib/themes'
import { useData } from '@/lib/store'
import { budgetStatuses, creditCardSummary, creditUsed, latestRecordedTransactions } from '@/lib/analytics'
import { categoryLabelForTx } from '@/lib/types'
import { useTheme } from '@/providers/ThemeProvider'
import { useAuth } from '@/providers/AuthProvider'
import { useBudgetDetail } from '@/components/budgets/BudgetDetailProvider'
import { SyncIndicator } from '@/components/layout/SyncStatus'
import { CommandPalette } from '@/components/search/CommandPalette'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { currentMonthKey, daysUntilDate, formatMoney, toISODate } from '@/lib/format'
import { idbGet, idbSet } from '@/lib/idb'
import type { Transaction } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Bell,
  Check,
  ChevronDown,
  CreditCard,
  FlaskConical,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  Target,
  User,
} from 'lucide-react'

interface HeaderProps {
  onMenuClick: () => void
}

/** Per-device read state for notifications (kept in IndexedDB). */
const READ_ALERTS_KEY = 'myfin:read-alerts:v1'

type AlertTone = 'danger' | 'warning' | 'info' | 'success'

interface HeaderAlert {
  id: string
  title: string
  description: string
  tone: AlertTone
  icon: typeof Target
  onOpen: () => void
}

const TONE_CLASSES: Record<AlertTone, string> = {
  danger: 'bg-ios-red/10 text-ios-red',
  warning: 'bg-ios-orange/10 text-ios-orange',
  info: 'bg-ios-blue/10 text-ios-blue',
  success: 'bg-ios-green/10 text-ios-green',
}

export function Header({ onMenuClick }: HeaderProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { theme, setTheme, visualTheme, setVisualTheme } = useTheme()
  const { logout } = useAuth()
  const data = useData()
  const { preferences, accounts, categories, transactions } = data
  const { openBudgetDetail } = useBudgetDetail()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [alertsLoaded, setAlertsLoaded] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [resetDemoOpen, setResetDemoOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Restore which alerts this device already read, then persist every change.
  useEffect(() => {
    let cancelled = false
    void idbGet<string[]>(READ_ALERTS_KEY).then((ids) => {
      if (cancelled) return
      if (Array.isArray(ids) && ids.length > 0) setDismissed(new Set(ids))
      setAlertsLoaded(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!alertsLoaded) return
    void idbSet(READ_ALERTS_KEY, [...dismissed].slice(-200))
  }, [dismissed, alertsLoaded])

  // Global command palette shortcut (Cmd/Ctrl+K).
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    const openSearch = () => setPaletteOpen(true)
    window.addEventListener('myfin:open-command', openSearch)
    return () => window.removeEventListener('myfin:open-command', openSearch)
  }, [])

  const active = NAV_ITEMS.find((item) => location.pathname.startsWith(item.href))
  const extraTitle =
    location.pathname === '/forecast'
      ? 'พยากรณ์เงินสด'
      : location.pathname === '/liabilities/payoff'
        ? 'จำลองการโปะ'
        : 'ภาพรวม'

  const alerts = useMemo<HeaderAlert[]>(() => {
    const list: HeaderAlert[] = []
    const now = new Date()
    const monthKey = currentMonthKey(now)

    // Credit card alerts first: due dates matter more than budget pacing.
    accounts
      .filter((card) => card.type === 'credit' && card.status === 'Active')
      .forEach((card) => {
        const summary = creditCardSummary(data, card)
        if (preferences.notifications.cardDue !== false && summary.outstandingBalance > 0.005) {
          const days = daysUntilDate(summary.dueDate, now)
          if (days <= 3) {
            const dueText =
              days < 0
                ? `เลยกำหนดชำระ ${Math.abs(days)} วัน`
                : days === 0
                  ? 'ครบกำหนดชำระวันนี้'
                  : `ครบกำหนดชำระอีก ${days} วัน`
            list.push({
              id: `card-due-${card.id}-${toISODate(summary.dueDate)}`,
              title: `${card.name}: ${dueText}`,
              description: `ยอดที่ต้องชำระ ${formatMoney(summary.outstandingBalance, preferences)} • กำหนด ${summary.dueDate.toLocaleDateString('th-TH', { day: '2-digit', month: 'short' })}`,
              tone: days < 0 ? 'danger' : 'warning',
              icon: CreditCard,
              onOpen: () => navigate('/credit-cards'),
            })
          }
        }

        const limit = card.creditLimit ?? 0
        const used = creditUsed(data, card.id)
        if (limit > 0 && used / limit >= 0.8) {
          list.push({
            id: `card-usage-${card.id}-${monthKey}`,
            title: `วงเงินใกล้เต็ม: ${card.name}`,
            description: `ใช้ไป ${Math.round((used / limit) * 100)}% (${formatMoney(used, preferences)} / ${formatMoney(limit, preferences)})`,
            tone: used >= limit ? 'danger' : 'warning',
            icon: CreditCard,
            onOpen: () => navigate('/credit-cards'),
          })
        }
      })

    // Budget alerts — same thresholds as Code.gs getDashboardSummary.
    if (preferences.notifications.budget !== false) {
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      const monthProgress = now.getDate() / daysInMonth
      budgetStatuses(data, monthKey).forEach((status) => {
        const name = status.category?.name ?? 'งบประมาณ'
        const remaining = Math.abs(status.remaining)
        if (status.spent > status.budget.amount) {
          list.push({
            id: `budget-over-${status.budget.id}-${monthKey}`,
            title: `เกินงบ: ${name}`,
            description: `เกินไป ${formatMoney(status.spent - status.budget.amount, preferences)} • ใช้ไป ${Math.round(status.percent)}%`,
            tone: 'danger',
            icon: Target,
            onOpen: () => openBudgetDetail(status.budget.categoryId, monthKey),
          })
        } else if (status.percent > 90) {
          list.push({
            id: `budget-warn-${status.budget.id}-${monthKey}`,
            title: `ใกล้เต็มงบ: ${name}`,
            description: `ใช้ไปแล้ว ${Math.round(status.percent)}% • เหลือ ${formatMoney(remaining, preferences)}`,
            tone: 'warning',
            icon: Target,
            onOpen: () => openBudgetDetail(status.budget.categoryId, monthKey),
          })
        } else if (status.percent / 100 > monthProgress + 0.15) {
          list.push({
            id: `budget-fast-${status.budget.id}-${monthKey}`,
            title: `ใช้จ่ายเร็วกว่าแผน: ${name}`,
            description: `ใช้ไปแล้ว ${Math.round(status.percent)}% • เหลือ ${formatMoney(remaining, preferences)}`,
            tone: 'info',
            icon: Target,
            onOpen: () => openBudgetDetail(status.budget.categoryId, monthKey),
          })
        }
      })
    }

    return list
  }, [accounts, data, navigate, openBudgetDetail, preferences])

  const unreadAlerts = alerts.filter((alert) => !dismissed.has(alert.id))
  const unread = unreadAlerts.length
  const recent = useMemo(() => latestRecordedTransactions(transactions, 3), [transactions])
  const groupedAlerts = [
    { label: 'ต้องด่วน', tone: 'danger' as const },
    { label: 'ใกล้ครบกำหนด', tone: 'warning' as const },
    { label: 'ข้อมูล', tone: 'info' as const },
    { label: 'ปกติ', tone: 'success' as const },
  ]
    .map((group) => ({
      ...group,
      items: alerts.filter((alert) => alert.tone === group.tone),
    }))
    .filter((group) => group.items.length > 0)

  const markAllRead = () => {
    setDismissed(new Set(alerts.map((alert) => alert.id)))
  }

  const openAlert = (alert: HeaderAlert) => {
    setDismissed((previous) => new Set(previous).add(alert.id))
    setNotificationsOpen(false)
    alert.onOpen()
  }

  const cycleTheme = () => {
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light'
    setTheme(next)
    toast.success(`ธีม: ${next === 'light' ? 'สว่าง' : next === 'dark' ? 'มืด' : 'ตามระบบ'}`)
  }

  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor

  return (
    <header
      className={cn(
        'sticky top-0 z-30 border-b border-ios-gray-5 bg-ios-bg-primary/85 backdrop-blur-xl transition-[background-color,box-shadow] duration-200',
        scrolled && 'header-scrolled'
      )}
    >
      <div
        className={cn(
          'flex items-center gap-3 px-4 transition-[height] duration-200 [transition-timing-function:var(--ease-out)] md:px-6',
          scrolled ? 'h-14' : 'h-16'
        )}
      >
        <button
          type="button"
          onClick={onMenuClick}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-ios-label-primary transition-colors hover:bg-ios-gray-6 lg:hidden dark:hover:bg-gray-800"
          aria-label="เปิดเมนู"
        >
          <Menu className="h-6 w-6" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1
              className={cn(
                'truncate font-bold text-ios-label-primary transition-[font-size] duration-200 [transition-timing-function:var(--ease-out)]',
                scrolled ? 'text-base md:text-lg' : 'text-lg md:text-xl'
              )}
            >
              {active?.label ?? extraTitle}
            </h1>
            {!data.isLive && (
              <button
                type="button"
                onClick={() => setResetDemoOpen(true)}
                className="flex shrink-0 items-center gap-1 rounded-full bg-ios-orange/12 px-2 py-0.5 text-[10px] font-semibold text-ios-orange transition-colors hover:bg-ios-orange/20 active:scale-95"
                title="กำลังใช้ข้อมูลตัวอย่าง — กดเพื่อรีเซ็ต"
                aria-label="ข้อมูลตัวอย่าง — กดเพื่อรีเซ็ตข้อมูล"
              >
                <FlaskConical className="h-3 w-3" />
                ตัวอย่าง
              </button>
            )}
          </div>
          <p className="hidden truncate text-xs text-ios-label-tertiary sm:block">
            ยินดีต้อนรับกลับมา {preferences.displayName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="relative hidden h-10 w-56 items-center gap-2 rounded-ios border border-ios-gray-5 bg-ios-bg-secondary pl-9 pr-2 text-left text-sm text-ios-label-tertiary transition-colors hover:border-ios-blue hover:bg-ios-bg-primary dark:border-gray-800 dark:bg-gray-900 dark:hover:bg-gray-800 md:flex xl:w-64"
          aria-label="ค้นหาทั้งแอป"
        >
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
          <span className="min-w-0 flex-1 truncate">ค้นหาทั้งแอป…</span>
          <span className="shrink-0 rounded border border-ios-gray-5 px-1 text-[10px] dark:border-gray-700">
            ⌘K
          </span>
        </button>



        <nav className="hidden items-center gap-1 xl:flex">
          {transactions.length > 0 && (
            <span className="rounded-full bg-ios-green/10 px-2.5 py-1 text-xs font-medium text-ios-green">
              {transactions.length} รายการ
            </span>
          )}
        </nav>

        <SyncIndicator />

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-ios-label-primary transition-colors hover:bg-ios-gray-6 dark:hover:bg-gray-800"
              aria-label="เปลี่ยนธีม"
            >
              <ThemeIcon className="h-5 w-5" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
              โหมดสี
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[
                { value: 'light' as const, label: 'สว่าง', icon: Sun },
                { value: 'dark' as const, label: 'มืด', icon: Moon },
                { value: 'system' as const, label: 'ตามระบบ', icon: Monitor },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setTheme(item.value)}
                    className={
                      'flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors ' +
                      (theme === item.value
                        ? 'border-ios-blue bg-ios-blue/10 text-ios-blue'
                        : 'border-ios-gray-5 text-ios-label-secondary hover:bg-ios-bg-secondary dark:border-gray-800')
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                )
              })}
            </div>

            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
              ธีมสี
            </p>
            <div className="mt-2 space-y-2">
              {VISUAL_THEME_GROUPS.map((group) => {
                const items = VISUAL_THEMES.filter((item) => visualThemeGroup(item) === group.id)
                if (items.length === 0) return null
                return (
                  <div key={group.id}>
                    <p className="mb-1 text-[10px] text-ios-label-tertiary">{group.label}</p>
                    <div className="grid grid-cols-4 gap-2">
                      {items.map((item) => {
                        const active = visualTheme === item.id
                        return (
                          <button
                            key={item.id}
                            type="button"
                            title={item.name}
                            aria-pressed={active}
                            onClick={() => {
                              setVisualTheme(item.id)
                              toast.success(`ธีม: ${item.name}`)
                            }}
                            className={
                              'overflow-hidden rounded-lg border-2 transition-transform hover:scale-105 ' +
                              (active ? 'border-ios-blue' : 'border-transparent')
                            }
                          >
                            <span
                              className="block h-9 w-full bg-cover bg-center"
                              style={{ backgroundImage: visualThemeBackground(item) }}
                            />
                            <span className="block truncate bg-ios-card px-1 py-0.5 text-[10px] text-ios-label-secondary">
                              {item.name}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </PopoverContent>
        </Popover>

        <Popover open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ios-label-primary transition-colors hover:bg-ios-gray-6 dark:hover:bg-gray-800"
              aria-label={unread > 0 ? `การแจ้งเตือน ${unread} รายการ` : 'การแจ้งเตือน'}
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ios-red px-1 text-[10px] font-bold text-white">
                  {unread}
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0">
            <div className="flex items-center justify-between border-b border-ios-gray-5 p-3 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-ios-label-primary">การแจ้งเตือน</p>
                {unread > 0 && (
                  <span className="rounded-full bg-ios-red px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unread}
                  </span>
                )}
              </div>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="flex items-center gap-1 text-[11px] font-medium text-ios-blue"
                >
                  <Check className="h-3 w-3" />
                  อ่านทั้งหมด
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {alerts.length === 0 ? (
                <div className="px-3 py-6 text-center">
                  <p className="text-sm text-ios-label-tertiary">ไม่มีการแจ้งเตือนใหม่</p>
                  <p className="mt-1 text-[11px] text-ios-label-tertiary">
                    งบประมาณและบัตรเครดิตอยู่ในเกณฑ์ปกติ
                  </p>
                </div>
              ) : (
                groupedAlerts.map((group) => (
                  <div key={group.label}>
                    <div className="border-b border-ios-gray-5 bg-ios-bg-secondary/60 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary dark:border-gray-800 dark:bg-gray-900/60">
                      {group.label} ({group.items.length})
                    </div>
                    <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                      {group.items.map((alert) => {
                        const Icon = alert.icon
                        const read = dismissed.has(alert.id)
                        return (
                          <li key={alert.id}>
                            <button
                              type="button"
                              onClick={() => openAlert(alert)}
                              className={cn(
                                'flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900',
                                read && 'opacity-55'
                              )}
                            >
                              <span
                                className={cn(
                                  'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                                  TONE_CLASSES[alert.tone]
                                )}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-semibold text-ios-label-primary">
                                  {alert.title}
                                </span>
                                <span className="mt-0.5 block text-[11px] leading-snug text-ios-label-tertiary">
                                  {alert.description}
                                </span>
                              </span>
                              {!read && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ios-red" />}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))
              )}

              {recent.length > 0 && (
                <>
                  <div className="border-t border-ios-gray-5 bg-ios-bg-secondary/60 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary dark:border-gray-800 dark:bg-gray-900/60">
                    รายการล่าสุด
                  </div>
                  <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                    {recent.map((tx) => (
                      <li key={tx.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false)
                            setDetailTx(tx)
                          }}
                          className="block w-full px-3 py-2 text-left transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                        >
                          <p className="truncate text-xs font-medium text-ios-label-primary">
                            {plainNote(tx.note) || categoryLabelForTx(tx, categories)}
                          </p>
                          <p
                            className={cn(
                              'text-[11px] font-semibold',
                              tx.type === 'income'
                                ? 'text-ios-green'
                                : tx.type === 'transfer'
                                  ? 'text-ios-blue'
                                  : 'text-ios-red'
                            )}
                          >
                            {formatMoney(tx.amount, preferences, { sign: tx.type === 'income' })}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="border-t border-ios-gray-5 p-2 dark:border-gray-800">
              <Button variant="ghost" className="w-full" onClick={() => navigate('/transactions')}>
                ดูรายการทั้งหมด
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

        <ConfirmDialog
          open={resetDemoOpen}
          onOpenChange={setResetDemoOpen}
          title="รีเซ็ตข้อมูลตัวอย่าง?"
          description="ข้อมูลที่แก้ไขระหว่างทดลองใช้จะหายไป และกลับไปใช้ชุดข้อมูลสาธิตเริ่มต้น"
          confirmLabel="รีเซ็ต"
          destructive
          onConfirm={() => data.resetData()}
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-full border border-ios-gray-5 py-1 pl-1 pr-2 transition-colors hover:bg-ios-gray-6 sm:pr-3 dark:border-gray-800 dark:hover:bg-gray-800"
              aria-label="เมนูผู้ใช้"
            >
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-ios-blue/10">
                {preferences.avatar ? (
                  <img src={preferences.avatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-4 w-4 text-ios-blue" />
                )}
              </span>
              <span className="hidden max-w-24 truncate text-sm font-medium text-ios-label-primary sm:block">
                {preferences.displayName.split(' ')[0]}
              </span>
              <ChevronDown className="hidden h-4 w-4 text-ios-label-tertiary sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <span className="block text-sm">{preferences.displayName}</span>
              <span className="block text-xs font-normal text-ios-label-tertiary">{preferences.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/settings')}>ตั้งค่าบัญชี</DropdownMenuItem>
            <DropdownMenuItem onClick={cycleTheme}>
              เปลี่ยนธีม ({theme === 'light' ? 'สว่าง' : theme === 'dark' ? 'มืด' : 'ตามระบบ'})
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                void logout()
                toast.success('ออกจากระบบแล้ว')
              }}
            >
              ออกจากระบบ
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
