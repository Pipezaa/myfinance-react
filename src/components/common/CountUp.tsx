import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface CountUpProps {
  value: number
  format?: (value: number) => string
  duration?: number
  className?: string
}

/** Animated number that eases toward a new value. Respects reduced-motion. */
export function CountUp({
  value,
  format = (next) => String(Math.round(next)),
  duration = 600,
  className,
}: CountUpProps) {
  const [display, setDisplay] = useState(0)
  const displayRef = useRef(0)

  useEffect(() => {
    const from = displayRef.current
    const to = Number.isFinite(value) ? value : 0

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      displayRef.current = to
      setDisplay(to)
      return
    }

    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = from + (to - from) * eased
      displayRef.current = next
      setDisplay(next)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [duration, value])

  return <span className={cn('tabular-nums', className)}>{format(display)}</span>
}
