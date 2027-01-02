import { NavLink, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, NAV_ITEMS } from '@/lib/nav'
import { useData } from '@/lib/store'
import { APP_VERSION } from '@/lib/version'
import { useTxDialog } from '@/components/transactions/TransactionDialogProvider'
import { ChevronLeft, ChevronRight, Plus, Search, Wallet, X } from 'lucide-react'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onMobileClose }: SidebarProps) {
  const { openAdd } = useTxDialog()
  const { preferences, accounts, liabilities, assets } = useData()
  const navigate = useNavigate()
  const navBadges: Record<string, number> = {
    'credit-cards': accounts.filter((account) => account.type === 'credit' && account.status === 'Active').length,
    liabilities: liabilities.filter((item) => item.status === 'Active' && item.remaining > 0.005).length,
    investments: assets.filter((asset) => asset.status === 'Active').length,
  }

  return (
    <>
      {/* Mobile overlay */}
      <div
        onClick={onMobileClose}
        className={cn(
          'fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />

      <aside
        className={cn(
          'fixed left-0 top-0 z-50 flex h-dvh flex-col overflow-hidden border-r border-ios-gray-5 bg-gradient-to-b from-ios-bg-primary via-ios-bg-primary to-ios-bg-secondary/60 pt-[env(safe-area-inset-top)] shadow-ios-lg backdrop-blur-xl transition-[width,translate] duration-300 [transition-timing-function:var(--ease-drawer)]',
          'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          'lg:translate-x-0',
          collapsed ? 'lg:w-[76px]' : 'lg:w-64'
        )}
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-ios-blue/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-ios-purple/10 blur-3xl" />

        {/* Brand */}
        <div className="relative flex h-16 items-center justify-between gap-2 border-b border-ios-gray-5/70 px-4">
          <div className={cn('flex items-center gap-2.5 overflow-hidden', collapsed && 'lg:hidden')}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-ios-blue to-ios-purple text-white shadow-ios-lg ring-1 ring-white/20">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-ios-label-primary">MyWealth</p>
              <p className="truncate text-[10px] uppercase tracking-[0.14em] text-ios-label-tertiary">
                Personal Finance
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-lg p-2 text-ios-label-secondary hover:bg-ios-gray-6 lg:hidden"
            aria-label="ปิดเมนู"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              'hidden rounded-lg p-2 text-ios-label-secondary transition-colors hover:bg-ios-gray-6 lg:block',
              collapsed && 'mx-auto'
            )}
            aria-label={collapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
          >
            {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
        </div>

        {/* Add transaction */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              openAdd('expense')
              onMobileClose()
            }}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-ios bg-gradient-to-r from-ios-blue to-ios-blue/80 px-3 py-2.5 text-sm font-semibold text-white shadow-ios-lg transition-[transform,filter] hover:brightness-110 active:scale-[0.99]',
              collapsed && 'lg:px-0'
            )}
          >
            <Plus className="h-5 w-5 shrink-0" />
            <span className={cn(collapsed && 'lg:hidden')}>เพิ่มรายการ</span>
          </button>
        </div>

        {/* Global search (mobile-friendly entry point) */}
        <div className="px-2 pb-1">
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new Event('myfin:open-command'))
              onMobileClose()
            }}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-ios border border-ios-gray-5/70 bg-ios-bg-secondary/50 px-3 py-2 text-sm text-ios-label-secondary transition-colors hover:border-ios-blue/40 hover:bg-ios-bg-secondary hover:text-ios-label-primary',
              collapsed && 'lg:justify-center lg:px-0'
            )}
            title="ค้นหาทั้งแอป (Ctrl/⌘ K)"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span className={cn('min-w-0 flex-1 truncate text-left', collapsed && 'lg:hidden')}>
              ค้นหาทั้งแอป
            </span>
            <span
              className={cn(
                'shrink-0 rounded border border-ios-gray-5 px-1 text-[9px] text-ios-label-tertiary dark:border-gray-700',
                collapsed && 'lg:hidden'
              )}
            >
              ⌘K
            </span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-3 overflow-y-auto px-2 pb-4">
          {NAV_GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group.id)
            if (items.length === 0) return null
            return (
              <div key={group.id} className="space-y-1">
                <p
                  className={cn(
                    'flex items-center gap-2 px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary',
                    collapsed && 'lg:hidden'
                  )}
                >
                  <span>{group.label}</span>
                  <span className="h-px flex-1 bg-ios-gray-5/70 dark:bg-gray-800" />
                </p>
                {items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.id}
                      to={item.href}
                      onClick={onMobileClose}
                      className={({ isActive }) =>
                        cn(
                          'relative flex items-center gap-3 rounded-ios px-3 py-2.5 text-sm transition-colors duration-150',
                          collapsed && 'lg:justify-center lg:px-0',
                          isActive
                            ? 'bg-gradient-to-r from-ios-blue/15 to-transparent font-semibold text-ios-blue before:absolute before:left-0 before:top-1/2 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-ios-blue'
                            : 'text-ios-label-secondary hover:bg-ios-gray-6 hover:text-ios-label-primary'
                        )
                      }
                      title={item.label}
                    >
                      {({ isActive }) => (
                        <>
                          <Icon className="h-5 w-5 shrink-0" />
                          <span className={cn('min-w-0 flex-1 truncate', collapsed && 'lg:hidden')}>
                            {item.label}
                          </span>
                          {(navBadges[item.id] ?? 0) > 0 && (
                            <span
                              className={cn(
                                'shrink-0 rounded-full px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums',
                                isActive
                                  ? 'bg-ios-blue/15 text-ios-blue'
                                  : 'bg-ios-bg-secondary text-ios-label-tertiary',
                                collapsed && 'lg:hidden'
                              )}
                            >
                              {navBadges[item.id]}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            )
          })}
        </nav>

        {/* Footer */}
        <div className="border-t border-ios-gray-5 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-gray-800">
          <button
            type="button"
            onClick={() => {
              navigate('/settings')
              onMobileClose()
            }}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-ios border border-ios-gray-5/70 bg-gradient-to-r from-ios-bg-secondary/80 to-ios-bg-primary/40 px-3 py-2 text-left shadow-ios transition-colors hover:border-ios-blue/30 dark:border-gray-800/70',
              collapsed && 'lg:justify-center lg:px-0'
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ios-blue/10 text-xs font-bold text-ios-blue ring-2 ring-ios-blue/25">
              {preferences.avatar ? (
                <img src={preferences.avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                'MW'
              )}
            </span>
            <span className={cn('min-w-0', collapsed && 'lg:hidden')}>
              <span className="block truncate text-xs font-semibold text-ios-label-primary">
                {preferences.displayName.split(' ')[0] || 'MyWealth'}
              </span>
              <span className="block truncate text-[11px] text-ios-label-tertiary">เวอร์ชัน {APP_VERSION}</span>
            </span>
          </button>
        </div>
      </aside>
    </>
  )
}
