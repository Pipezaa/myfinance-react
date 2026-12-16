import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SortDir } from '@/lib/tableSort'

interface SortableThProps<K extends string> {
  label: ReactNode
  columnKey: K
  sortKey?: K
  sortDir?: SortDir
  onSort: (key: K) => void
  align?: 'left' | 'center' | 'right'
  className?: string
}

export function SortableTh<K extends string>({
  label,
  columnKey,
  sortKey,
  sortDir = 'asc',
  onSort,
  align = 'left',
  className,
}: SortableThProps<K>) {
  const active = sortKey === columnKey
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn(
        'px-3 py-2 text-xs font-semibold text-ios-label-tertiary',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className
      )}
    >
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        title="คลิกเพื่อเรียงลำดับ"
        className={cn(
          'inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded px-0.5 font-semibold transition-colors hover:text-ios-label-primary',
          align === 'right' && 'flex-row-reverse',
          active && 'text-ios-label-primary'
        )}
      >
        <span className="truncate">{label}</span>
        {active ? (
          sortDir === 'asc' ? (
            <ArrowUp className="h-3 w-3 shrink-0" />
          ) : (
            <ArrowDown className="h-3 w-3 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 shrink-0 opacity-30" />
        )}
      </button>
    </th>
  )
}
