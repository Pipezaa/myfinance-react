import { useEffect, useRef, useState, type ReactNode } from 'react'

interface DeferMountProps {
  /** Render immediately (above-the-fold widgets). */
  eager?: boolean
  /** Placeholder height while the widget waits below the fold. */
  minHeight?: number
  children: ReactNode
}

/**
 * Avoids mounting expensive below-the-fold widgets (Recharts, calendars, long
 * lists) until they are near the viewport. Keeps the dashboard's first paint
 * light when navigating back to it; falls back to immediate mount when
 * IntersectionObserver is unavailable.
 */
export function DeferMount({ eager = false, minHeight = 220, children }: DeferMountProps) {
  const [mounted, setMounted] = useState(eager)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (mounted) return
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') {
      setMounted(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true)
          observer.disconnect()
        }
      },
      { rootMargin: '700px 0px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [mounted])

  if (mounted) return <>{children}</>
  return <div ref={ref} aria-hidden="true" style={{ minHeight }} className="min-w-0" />
}
