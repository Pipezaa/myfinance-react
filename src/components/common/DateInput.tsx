import { useId, useRef } from 'react'
import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DateInputProps {
  id?: string
  type?: 'date' | 'datetime-local'
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  disabled?: boolean
  className?: string
  'aria-label'?: string
}

function formatDateDisplay(value: string, type: 'date' | 'datetime-local'): string {
  if (!value) return type === 'datetime-local' ? 'เลือกวันที่และเวลา' : 'เลือกวันที่'
  const [datePart, timePart] = value.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  if (!year || !month || !day) return value
  // Use the same short locale format the native date input shows (e.g. "1 Jan 2027").
  const date = new Date(year, month - 1, day)
  const dateText = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  if (type === 'datetime-local' && timePart) {
    return `${dateText} ${timePart.slice(0, 5)}`
  }
  return dateText
}

/**
 * Compact date / datetime field: renders a consistent short DD/MM/YYYY (+ HH:mm)
 * label instead of the long locale text native mobile inputs show, while a
 * transparent native input on top still opens the OS picker on tap/click.
 */
export function DateInput({
  id,
  type = 'date',
  value,
  onChange,
  min,
  max,
  disabled,
  className,
  'aria-label': ariaLabel,
}: DateInputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const inputRef = useRef<HTMLInputElement>(null)

  const openPicker = () => {
    const input = inputRef.current
    if (!input || disabled) return
    try {
      if (typeof input.showPicker === 'function') {
        input.showPicker()
        return
      }
    } catch {
      /* fall through to focus */
    }
    input.focus()
  }

  return (
    <div
      onClick={openPicker}
      className={cn(
        'relative inline-flex h-9 w-auto min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-ios border border-ios-gray-5 bg-ios-card px-2.5 text-xs font-medium text-ios-label-primary transition-colors focus-within:border-ios-blue dark:border-gray-800',
        disabled && 'pointer-events-none opacity-50',
        className
      )}
    >
      <CalendarDays className="h-3.5 w-3.5 shrink-0 text-ios-label-tertiary" />
      <span className={cn('min-w-0 flex-1 truncate tabular-nums', !value && 'text-ios-label-tertiary')}>
        {formatDateDisplay(value, type)}
      </span>
      <input
        ref={inputRef}
        id={inputId}
        type={type}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openPicker()
          }
        }}
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer rounded-ios opacity-0"
      />
    </div>
  )
}
