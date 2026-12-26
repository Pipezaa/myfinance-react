import {
  LayoutDashboard,
  List,
  CreditCard,
  TrendingUp,
  PieChart,
  Landmark,
  CalendarRange,
  Map,
  Settings,
  Database,
} from 'lucide-react'
import type { ComponentType } from 'react'

export type NavGroup = 'main' | 'reports' | 'data'

export interface NavItem {
  id: string
  label: string
  href: string
  icon: ComponentType<{ className?: string }>
  group: NavGroup
  primary?: boolean
}

export const NAV_GROUPS: Array<{ id: NavGroup; label: string }> = [
  { id: 'main', label: 'หลัก' },
  { id: 'reports', label: 'รายงาน' },
  { id: 'data', label: 'ข้อมูล' },
]

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'ภาพรวม', href: '/dashboard', icon: LayoutDashboard, group: 'main', primary: true },
  { id: 'transactions', label: 'รายการ', href: '/transactions', icon: List, group: 'main', primary: true },
  { id: 'credit-cards', label: 'บัตรเครดิต', href: '/credit-cards', icon: CreditCard, group: 'main', primary: true },
  { id: 'investments', label: 'การลงทุน', href: '/investments', icon: TrendingUp, group: 'main', primary: true },
  { id: 'liabilities', label: 'หนี้สิน', href: '/liabilities', icon: Landmark, group: 'main' },
  { id: 'reports', label: 'รายงาน', href: '/reports', icon: PieChart, group: 'reports' },
  {
    id: 'yearly-comparison',
    label: 'สรุปปี',
    href: '/yearly-comparison',
    icon: CalendarRange,
    group: 'reports',
  },
  { id: 'map-report', label: 'แผนที่รายจ่าย', href: '/map-report', icon: Map, group: 'reports' },
  { id: 'masters', label: 'จัดการข้อมูล', href: '/masters', icon: Database, group: 'data' },
  { id: 'settings', label: 'ตั้งค่า', href: '/settings', icon: Settings, group: 'data' },
]

export const PRIMARY_NAV_ITEMS = NAV_ITEMS.filter((item) => item.primary)
