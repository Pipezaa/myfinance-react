import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Grouped-list row used by the transaction and payment forms. */
export function FormRow({
  icon,
  label,
  action,
  children,
  className,
}: {
  icon?: ReactNode
  label: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 border-b border-ios-gray-5/70 px-3 py-1.5 last:border-b-0 dark:border-gray-800',
        className
      )}
    >
      {icon && (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ios-bg-secondary text-ios-label-secondary dark:bg-gray-900">
          {icon}
        </span>
      )}
      <span className="w-20 shrink-0 text-[11px] leading-tight text-ios-label-tertiary">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}
