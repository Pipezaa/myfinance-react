"use client"

import * as React from "react"
import * as CollapsiblePrimitive from "@radix-ui/react-collapsible"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

const Collapsible = CollapsiblePrimitive.Root
const CollapsibleTrigger = CollapsiblePrimitive.Trigger
const CollapsibleContent = CollapsiblePrimitive.Content

export interface SidebarItem {
  label: string
  icon: React.ReactNode
  href?: string
  onClick?: () => void
  badge?: string
  children?: SidebarItem[]
}

export interface SidebarProps {
  items: SidebarItem[]
  className?: string
  collapsed?: boolean
  onCollapseChange?: (collapsed: boolean) => void
}

export function Sidebar({
  items,
  className,
  collapsed: _collapsed = false,
  onCollapseChange: _onCollapseChange,
}: SidebarProps) {
  return (
    <nav className={cn("flex flex-col gap-1", className)}>
      {items.map((item, index) => (
        <SidebarItem key={index} item={item} />
      ))}
    </nav>
  )
}

interface SidebarItemProps {
  item: SidebarItem
  level?: number
}

function SidebarItem({ item, level = 0 }: SidebarItemProps) {
  // level is used for indentation in recursive calls
  void level
  const hasChildren = item.children && item.children.length > 0
  const [open, setOpen] = React.useState(false)

  if (hasChildren) {
    return (
      <div className="group">
        <button
          className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors w-full"
          onClick={() => setOpen(!open)}
        >
          <span className="flex-shrink-0">{item.icon}</span>
          <span className="flex-1">{item.label}</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
          {item.badge && (
            <span className="ml-auto px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 rounded-full">
              {item.badge}
            </span>
          )}
        </button>
        <CollapsibleContent>
          <div className="pl-4 space-y-1 mt-1">
            {item.children?.map((child, index) => (
              <SidebarItem key={index} item={child} level={1} />
            ))}
          </div>
        </CollapsibleContent>
      </div>
    )
  } else {
    return (
      <button
        className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors w-full"
        onClick={item.onClick}
      >
        <span className="flex-shrink-0">{item.icon}</span>
        <span className="flex-1">{item.label}</span>
        {item.badge && (
          <span className="ml-auto px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 rounded-full">
            {item.badge}
          </span>
        )}
      </button>
    )
  }
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }