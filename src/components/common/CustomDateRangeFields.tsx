import { useId } from 'react'
import { cn } from '@/lib/utils'
import { DateInput } from '@/components/common/DateInput'

interface CustomDateRangeFieldsProps {
  start: string
  end: string
  onStartChange: (value: string) => void
  onEndChange: (value: string) => void
  className?: string
}

/** Shared start/end date picker used by custom date-range filters. */
export function CustomDateRangeFields({
  start,
  end,
  onStartChange,
  onEndChange,
  className,
}: CustomDateRangeFieldsProps) {
  const id = useId()
  const startId = `${id}-start`
  const endId = `${id}-end`

  const handleStart = (value: string) => {
    if (!value) return
    onStartChange(value)
    if (end && value > end) onEndChange(value)
  }

  const handleEnd = (value: string) => {
    if (!value) return
    onEndChange(value)
    if (start && value < start) onStartChange(value)
  }

  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-x-2 gap-y-2 sm:flex sm:flex-wrap',
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        <label htmlFor={startId} className="block text-[11px] font-medium text-ios-label-tertiary">
          ตั้งแต่วันที่
        </label>
        <DateInput
          id={startId}
          type="date"
          value={start}
          max={end || undefined}
          onChange={handleStart}
          className="h-9 w-full sm:w-40"
        />
      </div>
      <span className="pb-2.5 text-center text-xs text-ios-label-tertiary">→</span>
      <div className="min-w-0 space-y-1">
        <label htmlFor={endId} className="block text-[11px] font-medium text-ios-label-tertiary">
          ถึงวันที่
        </label>
        <DateInput
          id={endId}
          type="date"
          value={end}
          min={start || undefined}
          onChange={handleEnd}
          className="h-9 w-full sm:w-40"
        />
      </div>
    </div>
  )
}
