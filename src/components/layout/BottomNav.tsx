import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { NAV_ITEMS } from '@/lib/nav'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  LayoutDashboard,
  LayoutGrid,
  List,
  PieChart,
  Plus,
  Search,
  TrendingUp,
} from 'lucide-react'

/**
 * Icon-only bar: ภาพรวม · รายการ · [เพิ่ม] · รายงาน · เพิ่มเติม.
 * The centre slot is an action, not a destination, so the sliding highlight
 * only ever sits on slots 0, 1, 3 or 4.
 */
const TABS = [
  { id: 'dashboard', label: 'ภาพรวม', href: '/dashboard', icon: LayoutDashboard, slot: 0 },
  { id: 'transactions', label: 'รายการ', href: '/transactions', icon: List, slot: 1 },
  { id: 'reports', label: 'รายงาน', href: '/reports', icon: PieChart, slot: 3 },
] as const

const SLOT_COUNT = 5
const MORE_SLOT = 4

const FAN_ACTIONS = [
  { id: 'income', label: 'รายรับ', icon: ArrowUpRight, tone: 'bg-ios-green' },
  { id: 'expense', label: 'รายจ่าย', icon: ArrowDownRight, tone: 'bg-ios-red' },
  { id: 'transfer', label: 'โอนเงิน', icon: ArrowLeftRight, tone: 'bg-ios-blue' },
  { id: 'invest', label: 'ลงทุน', icon: TrendingUp, tone: 'bg-ios-purple' },
] as const

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const [fanOpen, setFanOpen] = useState(false)
  const { openAdd } = useTxDialog()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    setFanOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!fanOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFanOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fanOpen])

  const activeTab = TABS.find(
    (tab) => location.pathname === tab.href || location.pathname.startsWith(`${tab.href}/`)
  )
  // Anything outside the three primary routes lives behind "เพิ่มเติม".
  const activeSlot = activeTab?.slot ?? MORE_SLOT

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => setFanOpen(false)}
        className={cn(
          'fixed inset-0 z-20 bg-black/25 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden',
          fanOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      <nav
        aria-label="เมนูหลัก"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 lg:hidden"
      >
        {/* Floating pill: sits just above the home indicator. The offset is
            derived from the safe-area inset (minus a small overlap) so the box
            rides low without covering the gesture bar, and falls back to 8px on
            devices without an inset. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(env(safe-area-inset-bottom)+1.5rem)] bg-ios-bg-primary"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] h-6 bg-gradient-to-t from-ios-bg-primary to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 px-3 pb-[max(0.5rem,calc(env(safe-area-inset-bottom)-0.75rem))]">
          <div className="ios-bottom-bar pointer-events-auto relative mx-auto max-w-md rounded-[26px] border border-ios-gray-5/70 bg-ios-bg-primary/80 p-1.5 shadow-ios-lg backdrop-blur-2xl">
            <div className="relative grid grid-cols-5 items-center">
              {/* Sliding highlight — never lands on the centre action. */}
              <span
                aria-hidden
                className="ios-bottom-indicator pointer-events-none absolute inset-y-0 left-0 rounded-[20px] bg-ios-blue/[0.16] transition-transform duration-300 [transition-timing-function:var(--ease-drawer)] motion-reduce:transition-none"
                style={{
                  width: `calc(100% / ${SLOT_COUNT})`,
                  transform: `translateX(${activeSlot * 100}%)`,
                }}
              />

            <TabLink tab={TABS[0]} active={activeTab?.id === TABS[0].id} />
            <TabLink tab={TABS[1]} active={activeTab?.id === TABS[1].id} />

            {/* Centre action: opens the quick-add fan (รายรับ / รายจ่าย / โอน / ลงทุน). */}
            <div className="relative flex justify-center">
              <div
                className={cn(
                  'absolute bottom-[58px] left-1/2 z-30 flex -translate-x-1/2 flex-col-reverse items-center gap-2',
                  fanOpen ? 'pointer-events-auto' : 'pointer-events-none'
                )}
              >
                {FAN_ACTIONS.map((action, index) => {
                  const Icon = action.icon
                  return (
                    <button
                      key={action.id}
                      type="button"
                      tabIndex={fanOpen ? 0 : -1}
                      onClick={() => {
                        setFanOpen(false)
                        if (action.id === 'invest') navigate('/investments')
                        else openAdd(action.id as 'income' | 'expense' | 'transfer')
                      }}
                      style={{ transitionDelay: fanOpen ? `${index * 45}ms` : '0ms' }}
                      className={cn(
                        'fan-action flex items-center gap-2 rounded-full border border-ios-gray-5 bg-ios-card px-3 py-1.5 text-xs font-semibold text-ios-label-primary shadow-ios transition-[transform,opacity] duration-200 [transition-timing-function:var(--ease-enter)]',
                        fanOpen
                          ? 'translate-y-0 scale-100 opacity-100'
                          : 'translate-y-3 scale-90 opacity-0'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 items-center justify-center rounded-full text-white',
                          action.tone
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      {action.label}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={() => setFanOpen((prev) => !prev)}
                aria-label="เพิ่มรายการใหม่"
                aria-expanded={fanOpen}
                className="ios-fab -mt-6 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-gradient-to-br from-ios-blue to-ios-indigo text-white shadow-[0_8px_20px_-6px_var(--color-ios-blue)] ring-[3px] ring-ios-bg-primary/70 transition-transform duration-150 [transition-timing-function:var(--ease-out)] hover:brightness-105 active:scale-95 motion-reduce:transition-none"
              >
                <Plus
                  className={cn(
                    'h-6 w-6 transition-transform duration-200 [transition-timing-function:var(--ease-out)]',
                    fanOpen && 'rotate-45'
                  )}
                  strokeWidth={2.6}
                />
              </button>
            </div>

            <TabLink tab={TABS[2]} active={activeTab?.id === TABS[2].id} />

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="เมนูเพิ่มเติม"
              aria-expanded={moreOpen}
              className={cn(
                'relative flex h-12 items-center justify-center rounded-[20px] transition-colors duration-150 active:scale-[0.94] motion-reduce:transition-none',
                activeSlot === MORE_SLOT
                  ? 'text-ios-blue'
                  : 'text-ios-label-tertiary hover:text-ios-label-secondary'
              )}
            >
              <LayoutGrid
                className="h-6 w-6 transition-transform duration-200"
                strokeWidth={activeSlot === MORE_SLOT ? 2.3 : 1.9}
              />
            </button>
            </div>
          </div>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          onDragDismiss={() => setMoreOpen(false)}
          className="inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto overscroll-contain rounded-t-3xl border-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader>
            <SheetTitle>เมนูทั้งหมด</SheetTitle>
            <SheetDescription>เลือกหน้าที่ต้องการไป</SheetDescription>
          </SheetHeader>

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false)
              window.dispatchEvent(new Event('myfin:open-command'))
            }}
            className="mt-4 flex w-full items-center gap-3 rounded-ios border border-ios-gray-5 bg-ios-bg-secondary px-4 py-3 text-left transition-[transform,background-color] duration-150 active:scale-[0.99] dark:border-gray-800 dark:bg-gray-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ios-blue/10">
              <Search className="h-4 w-4 text-ios-blue" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ios-label-primary">
                ค้นหาทั้งแอป
              </span>
              <span className="block text-[11px] text-ios-label-tertiary">
                รายการ บัญชี หมวด หน้า และทางลัด
              </span>
            </span>
          </button>

          <div className="mt-3 grid grid-cols-3 gap-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive =
                location.pathname === item.href || location.pathname.startsWith(`${item.href}/`)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.href)
                    setMoreOpen(false)
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex flex-col items-center gap-2 rounded-ios border p-4 text-center transition-[transform,background-color,border-color] duration-150 active:scale-[0.98]',
                    isActive
                      ? 'ios-tile-active border-ios-blue/40 bg-ios-blue/[0.08]'
                      : 'ios-tile border-ios-gray-5 bg-ios-bg-secondary dark:border-gray-800 dark:bg-gray-900'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-xl',
                      isActive ? 'bg-ios-blue text-white' : 'bg-ios-blue/10'
                    )}
                  >
                    <Icon className={cn('h-5 w-5', isActive ? 'text-white' : 'text-ios-blue')} />
                  </span>
                  <span className="text-xs font-medium text-ios-label-primary">{item.label}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              openAdd('expense')
              setMoreOpen(false)
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-ios bg-ios-blue px-4 py-3 text-sm font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
          >
            <Plus className="h-5 w-5" />
            เพิ่มรายการใหม่
          </button>
        </SheetContent>
      </Sheet>
    </>
  )
}

function TabLink({
  tab,
  active,
}: {
  tab: (typeof TABS)[number]
  active: boolean
}) {
  const Icon = tab.icon
  return (
    <NavLink
      to={tab.href}
      aria-label={tab.label}
      title={tab.label}
      className={cn(
        'relative flex h-12 items-center justify-center rounded-[20px] transition-colors duration-150 active:scale-[0.94] motion-reduce:transition-none',
        active ? 'text-ios-blue' : 'text-ios-label-tertiary hover:text-ios-label-secondary'
      )}
    >
      <Icon
        className="h-6 w-6 transition-transform duration-200"
        strokeWidth={active ? 2.3 : 1.9}
      />
    </NavLink>
  )
}
