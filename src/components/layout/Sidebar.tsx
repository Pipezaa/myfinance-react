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
  const { preferences } = useData()
  const navigate = useNavigate()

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
          'fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-ios-gray-5 bg-ios-bg-primary transition-all duration-300 dark:border-gray-800',
          'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          'lg:translate-x-0',
          collapsed ? 'lg:w-[76px]' : 'lg:w-64'
        )}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between gap-2 border-b border-ios-gray-5 px-4 dark:border-gray-800">
          <div className={cn('flex items-center gap-2 overflow-hidden', collapsed && 'lg:hidden')}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ios-blue/10">
              <Wallet className="h-5 w-5 text-ios-blue" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ios-label-primary">MyWealth</p>
              <p className="truncate text-[11px] text-ios-label-tertiary">Personal Finance</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onMobileClose}
            className="rounded-lg p-2 text-ios-label-secondary hover:bg-ios-gray-6 lg:hidden dark:hover:bg-gray-800"
            aria-label="ปิดเมนู"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn(
              'hidden rounded-lg p-2 text-ios-label-secondary transition-colors hover:bg-ios-gray-6 lg:block dark:hover:bg-gray-800',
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
              'flex w-full items-center justify-center gap-2 rounded-ios bg-ios-blue px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-600',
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
              'flex w-full items-center gap-3 rounded-ios px-3 py-2.5 text-sm text-ios-label-secondary transition-colors hover:bg-ios-gray-6 hover:text-ios-label-primary dark:hover:bg-gray-800',
              collapsed && 'lg:justify-center lg:px-0'
            )}
            title="ค้นหาทั้งแอป (Ctrl/⌘ K)"
          >
            <Search className="h-5 w-5 shrink-0" />
            <span className={cn('truncate', collapsed && 'lg:hidden')}>ค้นหาทั้งแอป</span>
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
                    'px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary',
                    collapsed && 'lg:hidden'
                  )}
                >
                  {group.label}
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
                          'flex items-center gap-3 rounded-ios px-3 py-2.5 text-sm transition-colors',
                          collapsed && 'lg:justify-center lg:px-0',
                          isActive
                            ? 'bg-ios-blue/10 font-semibold text-ios-blue'
                            : 'text-ios-label-secondary hover:bg-ios-gray-6 hover:text-ios-label-primary dark:hover:bg-gray-800'
                        )
                      }
                      title={item.label}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className={cn('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            )
          })}
        </nav>

        {/* Footer */}
        <div className="border-t border-ios-gray-5 p-3 dark:border-gray-800">
          <button
            type="button"
            onClick={() => {
              navigate('/settings')
              onMobileClose()
            }}
            className={cn(
              'flex w-full items-center gap-2 rounded-ios bg-ios-gray-6 px-3 py-2 text-left transition-colors hover:bg-ios-gray-5 dark:bg-gray-800 dark:hover:bg-gray-700',
              collapsed && 'lg:justify-center lg:px-0'
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ios-blue/10 text-xs font-bold text-ios-blue">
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
