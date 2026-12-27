import { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { NAV_ITEMS, PRIMARY_NAV_ITEMS } from '@/lib/nav'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { LayoutGrid, Plus, Search } from 'lucide-react'

/** 4 primary destinations + "เพิ่มเติม". */
const ITEM_COUNT = PRIMARY_NAV_ITEMS.length + 1

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const [fabHidden, setFabHidden] = useState(false)
  const { openAdd } = useTxDialog()
  const navigate = useNavigate()
  const location = useLocation()
  // The settings form has its own primary save button near the FAB; never cover it.
  const hideFab = location.pathname === '/settings'

  const primaryIndex = PRIMARY_NAV_ITEMS.findIndex(
    (item) => location.pathname === item.href || location.pathname.startsWith(`${item.href}/`)
  )
  // Anything outside the four primary routes lives behind "เพิ่มเติม", so that
  // tab takes the highlight instead of leaving the bar with no active state.
  const activeIndex = primaryIndex >= 0 ? primaryIndex : ITEM_COUNT - 1
  const moreActive = primaryIndex < 0

  // Get out of the way while reading: hide the FAB when scrolling down,
  // bring it back when scrolling up or near the top.
  useEffect(() => {
    let lastY = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const delta = y - lastY
      if (Math.abs(delta) < 6) return
      if (y < 120) setFabHidden(false)
      else setFabHidden(delta > 0)
      lastY = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <button
        type="button"
        onClick={() => openAdd('expense')}
        className={cn(
          'fixed right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-ios-blue to-ios-indigo text-white shadow-[0_10px_30px_-6px_var(--color-ios-blue)] ring-1 ring-white/25 transition-[transform,opacity] duration-200 active:scale-95 lg:hidden',
          'bottom-[calc(env(safe-area-inset-bottom)+5.5rem)]',
          fabHidden || hideFab ? 'pointer-events-none translate-y-3 opacity-0' : 'opacity-100'
        )}
        aria-label="เพิ่มรายการ"
        aria-hidden={fabHidden || hideFab}
        tabIndex={fabHidden || hideFab ? -1 : 0}
      >
        <Plus className="h-6 w-6" strokeWidth={2.5} />
      </button>

      <nav
        aria-label="เมนูหลัก"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] lg:hidden"
      >
        <div className="pointer-events-auto relative mx-auto max-w-md overflow-hidden rounded-[26px] border border-black/[0.06] bg-ios-bg-primary/75 shadow-[0_10px_40px_-12px_rgba(0,0,0,0.35)] backdrop-blur-2xl dark:border-white/10 dark:bg-gray-950/75">
          {/* Sliding highlight: one pill that travels between tabs. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-1.5 left-0 rounded-[20px] bg-ios-blue/[0.13] transition-transform duration-300 [transition-timing-function:var(--ease-drawer)] motion-reduce:transition-none dark:bg-white/10"
            style={{
              width: `calc(100% / ${ITEM_COUNT})`,
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />

          <div className="relative grid" style={{ gridTemplateColumns: `repeat(${ITEM_COUNT}, minmax(0, 1fr))` }}>
            {PRIMARY_NAV_ITEMS.map((item, index) => {
              const Icon = item.icon
              const isActive = primaryIndex === index
              return (
                <NavLink
                  key={item.id}
                  to={item.href}
                  className={cn(
                    'relative flex flex-col items-center gap-1 rounded-[20px] px-1 pb-2.5 pt-2 text-[10.5px] font-medium transition-colors duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100',
                    isActive ? 'text-ios-blue' : 'text-ios-label-tertiary'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-[22px] w-[22px] transition-transform duration-200',
                      isActive ? 'scale-105' : 'scale-100'
                    )}
                    strokeWidth={isActive ? 2.3 : 1.9}
                  />
                  <span className="max-w-full truncate">{item.label}</span>
                </NavLink>
              )
            })}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              className={cn(
                'relative flex flex-col items-center gap-1 rounded-[20px] px-1 pb-2.5 pt-2 text-[10.5px] font-medium transition-colors duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100',
                moreActive ? 'text-ios-blue' : 'text-ios-label-tertiary'
              )}
            >
              <LayoutGrid
                className={cn(
                  'h-[22px] w-[22px] transition-transform duration-200',
                  moreActive ? 'scale-105' : 'scale-100'
                )}
                strokeWidth={moreActive ? 2.3 : 1.9}
              />
              <span className="max-w-full truncate">เพิ่มเติม</span>
            </button>
          </div>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto overscroll-contain rounded-t-3xl border-0"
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
                      ? 'border-ios-blue/40 bg-ios-blue/[0.08]'
                      : 'border-ios-gray-5 bg-ios-bg-secondary dark:border-gray-800 dark:bg-gray-900'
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
