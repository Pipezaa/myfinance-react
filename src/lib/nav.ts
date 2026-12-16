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

export interface NavItem {
  id: string
  label: string
  href: string
  icon: ComponentType<{ className?: string }>
  primary?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'ภาพรวม', href: '/dashboard', icon: LayoutDashboard, primary: true },
  { id: 'transactions', label: 'รายการ', href: '/transactions', icon: List, primary: true },
  { id: 'credit-cards', label: 'บัตรเครดิต', href: '/credit-cards', icon: CreditCard, primary: true },
  { id: 'investments', label: 'การลงทุน', href: '/investments', icon: TrendingUp, primary: true },
  { id: 'reports', label: 'รายงาน', href: '/reports', icon: PieChart },
  { id: 'liabilities', label: 'หนี้สิน', href: '/liabilities', icon: Landmark },
  { id: 'masters', label: 'จัดการข้อมูล', href: '/masters', icon: Database },
  { id: 'yearly-comparison', label: 'Year in Review', href: '/yearly-comparison', icon: CalendarRange },
  { id: 'map-report', label: 'Map Report', href: '/map-report', icon: Map },
  { id: 'settings', label: 'ตั้งค่า', href: '/settings', icon: Settings },
]

export const PRIMARY_NAV_ITEMS = NAV_ITEMS.filter((item) => item.primary)
