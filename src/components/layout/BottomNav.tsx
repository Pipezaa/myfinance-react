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

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const [fabHidden, setFabHidden] = useState(false)
  const { openAdd } = useTxDialog()
  const navigate = useNavigate()
  const location = useLocation()
  // The settings form has its own primary save button near the FAB; never cover it.
  const hideFab = location.pathname === '/settings'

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
          'fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-ios-blue text-white shadow-ios-lg transition-[transform,opacity] duration-200 active:scale-95 lg:hidden',
          fabHidden || hideFab ? 'pointer-events-none translate-y-3 opacity-0' : 'opacity-100'
        )}
        aria-label="เพิ่มรายการ"
        aria-hidden={fabHidden || hideFab}
        tabIndex={fabHidden || hideFab ? -1 : 0}
      >
        <Plus className="h-6 w-6" />
      </button>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-ios-gray-5 bg-ios-bg-primary/90 backdrop-blur-xl lg:hidden dark:border-gray-800 dark:bg-gray-950/90">
        <div className="safe-bottom">
          <div className="grid grid-cols-5">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.id}
                  to={item.href}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors',
                      isActive ? 'text-ios-blue' : 'text-ios-label-tertiary'
                    )
                  }
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              )
            })}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-ios-label-tertiary transition-colors"
            >
              <LayoutGrid className="h-5 w-5" />
              <span>เพิ่มเติม</span>
            </button>
          </div>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl border-0"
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
            className="mt-4 flex w-full items-center gap-3 rounded-ios border border-ios-gray-5 bg-ios-bg-secondary px-4 py-3 text-left dark:border-gray-800 dark:bg-gray-900"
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
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.href)
                    setMoreOpen(false)
                  }}
                  className="flex flex-col items-center gap-2 rounded-ios border border-ios-gray-5 bg-ios-bg-secondary p-4 text-center transition-colors active:bg-ios-gray-5 dark:border-gray-800 dark:bg-gray-900"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ios-blue/10">
                    <Icon className="h-5 w-5 text-ios-blue" />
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
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-ios bg-ios-blue px-4 py-3 text-sm font-semibold text-white"
          >
            <Plus className="h-5 w-5" />
            เพิ่มรายการใหม่
          </button>
        </SheetContent>
      </Sheet>
    </>
  )
}
