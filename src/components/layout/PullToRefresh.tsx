import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'

const THRESHOLD = 64

/**
 * Pull-to-refresh for touch devices. Pulling down at the very top of the page
 * shows a pill; releasing past the threshold triggers a manual sync.
 * Desktop uses the sync pill in the header instead.
 */
export function PullToRefresh() {
  const { isLive, retrySync, syncState } = useData()
  const [pull, setPull] = useState(0)
  const [requested, setRequested] = useState(false)
  const startY = useRef<number | null>(null)
  const pullRef = useRef(0)

  useEffect(() => {
    if (!isLive) return

    const dialogOpen = () =>
      Boolean(document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'))

    const updatePull = (value: number) => {
      pullRef.current = value
      setPull(value)
    }

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || window.scrollY > 0 || dialogOpen()) return
      startY.current = event.touches[0].clientY
    }
    const onMove = (event: TouchEvent) => {
      if (startY.current === null) return
      if (window.scrollY > 0) {
        startY.current = null
        updatePull(0)
        return
      }
      const dy = event.touches[0].clientY - startY.current
      updatePull(dy > 0 ? Math.min(110, dy * 0.5) : 0)
    }
    const onEnd = () => {
      if (startY.current === null) return
      const shouldRefresh = pullRef.current >= THRESHOLD
      startY.current = null
      updatePull(0)
      if (shouldRefresh) {
        setRequested(true)
        retrySync()
      }
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [isLive, retrySync])

  useEffect(() => {
    if (requested && syncState !== 'syncing') setRequested(false)
  }, [requested, syncState])

  if (!isLive) return null

  const refreshing = requested && syncState === 'syncing'
  const visible = pull > 0 || refreshing
  const offset = refreshing ? 12 : Math.min(pull, 64)

  return (
    <div
      aria-hidden={!visible}
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center pt-[env(safe-area-inset-top)] transition-opacity duration-150',
        visible ? 'opacity-100' : 'opacity-0'
      )}
      style={{ transform: `translateY(${offset}px)` }}
    >
      <span className="mt-2 flex h-9 items-center gap-2 rounded-full border border-ios-gray-5 bg-ios-bg-primary/95 px-3 text-[11px] font-medium text-ios-label-secondary shadow-ios backdrop-blur dark:border-gray-800 dark:bg-gray-950/95">
        {refreshing ? (
          <Loader2 className="h-4 w-4 animate-spin text-ios-blue" />
        ) : (
          <ArrowDown
            className={cn(
              'h-4 w-4 transition-transform',
              pull >= THRESHOLD && 'rotate-180 text-ios-blue'
            )}
          />
        )}
        {refreshing ? 'กำลังซิงค์…' : pull >= THRESHOLD ? 'ปล่อยเพื่อซิงค์' : 'ดึงลงเพื่อซิงค์'}
      </span>
    </div>
  )
}
