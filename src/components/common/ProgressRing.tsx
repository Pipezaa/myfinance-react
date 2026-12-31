import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { useInView } from '@/lib/useInView'

interface ProgressRingProps {
  value: number
  size?: number
  stroke?: number
  className?: string
  trackClassName?: string
  indicatorClassName?: string
  children?: ReactNode
}

/** Circular progress with a smooth draw-in (when scrolled into view) and value transitions. */
export function ProgressRing({
  value,
  size = 56,
  stroke = 5,
  className,
  trackClassName,
  indicatorClassName,
  children,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  const [animated, setAnimated] = useState(0)
  const [inViewRef, inView] = useInView<HTMLDivElement>()
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - animated / 100)

  useEffect(() => {
    if (!inView) return
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setAnimated(clamped)
      return
    }
    const frame = requestAnimationFrame(() => setAnimated(clamped))
    return () => cancelAnimationFrame(frame)
  }, [clamped, inView])

  return (
    <div
      ref={inViewRef}
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className={cn('stroke-ios-bg-secondary dark:stroke-gray-800', trackClassName)}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn(
            'ios-progress-ring text-ios-green transition-[stroke-dashoffset] duration-700 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
            indicatorClassName
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}
