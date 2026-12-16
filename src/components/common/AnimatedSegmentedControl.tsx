import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface SegmentedOption {
  value: string
  label: string
}

interface AnimatedSegmentedControlProps {
  options: SegmentedOption[]
  value: string
  onChange: (value: string) => void
  className?: string
}

/** iOS-style segmented control with a sliding active pill. */
export function AnimatedSegmentedControl({
  options,
  value,
  onChange,
  className,
}: AnimatedSegmentedControlProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return

    const update = () => {
      const active = container.querySelector<HTMLElement>('[data-active="true"]')
      if (!active) {
        setPill(null)
        return
      }
      setPill({ left: active.offsetLeft, width: active.offsetWidth })
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(container)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [options.length, value])

  return (
    <div
      ref={containerRef}
      className={cn(
        'no-scrollbar relative flex max-w-full overflow-x-auto rounded-full bg-ios-bg-secondary p-1 dark:bg-gray-900',
        className
      )}
    >
      {pill && (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-1 top-1 rounded-full bg-ios-bg-primary shadow-sm transition-[left,width] duration-300 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] dark:bg-gray-800"
          style={{ left: pill.left, width: pill.width }}
        />
      )}
      {options.map((option) => {
        const active = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            data-active={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative z-10 shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
              active ? 'text-ios-label-primary' : 'text-ios-label-tertiary hover:text-ios-label-secondary'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
