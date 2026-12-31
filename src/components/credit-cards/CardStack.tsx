import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CardStackProps<T> {
  items: T[]
  getKey: (item: T) => string
  getLabel?: (item: T) => string
  renderItem: (item: T, index: number, active: boolean) => ReactNode
  /** view-transition-name applied to the front card (for card → detail morph). */
  activeViewTransitionName?: string
  className?: string
}

/** Wallet-style card stack: swipe / arrows / dots to cycle, 2 cards peeking behind. */
export function CardStack<T>({
  items,
  getKey,
  getLabel,
  renderItem,
  activeViewTransitionName,
  className,
}: CardStackProps<T>) {
  const [index, setIndex] = useState(0)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const drag = useRef<{
    startX: number
    startY: number
    axis: null | 'x' | 'y'
    pointerId: number
  } | null>(null)
  const suppressClick = useRef(false)
  const count = items.length

  useEffect(() => {
    if (index >= count) setIndex(0)
  }, [count, index])

  const go = (delta: 1 | -1) => {
    if (count <= 1) return
    setDirection(delta)
    setIndex((current) => (current + delta + count) % count)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (count <= 1) return
    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      axis: null,
      pointerId: event.pointerId,
    }
    suppressClick.current = false
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current
    if (!state) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (state.axis === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      state.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (state.axis === 'x') {
        try {
          event.currentTarget.setPointerCapture(state.pointerId)
        } catch {
          /* ignore */
        }
        setDragging(true)
      }
    }
    if (state.axis === 'x') {
      suppressClick.current = Math.abs(dx) > 6
      setDragX(dx)
    }
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current
    drag.current = null
    if (!state) return
    if (state.axis === 'x') {
      const dx = event.clientX - state.startX
      if (dx < -70) go(1)
      else if (dx > 70) go(-1)
      setDragX(0)
      setDragging(false)
      window.setTimeout(() => {
        suppressClick.current = false
      }, 60)
    }
  }

  const onPointerCancel = () => {
    drag.current = null
    setDragging(false)
    setDragX(0)
  }

  if (count === 0) return null

  const activeItem = items[Math.min(index, count - 1)] ?? items[0]

  return (
    <div className={cn('card-stack-wrap', className)}>
      <div
        className="card-stack"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={onPointerCancel}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault()
            event.stopPropagation()
          }
        }}
      >
        {items.map((item, itemIndex) => {
          const offset = (itemIndex - index + count) % count
          const active = offset === 0
          const visible = offset <= 2
          const dragRotation = active ? dragX * 0.035 : 0
          return (
            <div
              key={getKey(item)}
              className={cn('card-stack-item', active && 'is-active')}
              aria-hidden={!active}
              style={{
                zIndex: 30 - offset,
                opacity: visible ? 1 : 0,
                pointerEvents: active ? 'auto' : 'none',
                transform: active
                  ? `translate3d(${dragX}px, 0, 0) rotate(${dragRotation}deg)`
                  : `translate3d(0, ${offset * 16}px, 0) scale(${1 - offset * 0.035})`,
                transition: active && dragging ? 'none' : undefined,
                viewTransitionName: active ? activeViewTransitionName : undefined,
              }}
            >
              {renderItem(item, itemIndex, active)}
            </div>
          )
        })}
      </div>

      {count > 1 && (
        <>
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="บัตรก่อนหน้า"
              onClick={() => go(-1)}
              className="ios-card stack-control flex h-8 w-8 items-center justify-center rounded-full text-ios-label-secondary transition-transform active:scale-90"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5" role="tablist" aria-label="เลือกบัตร">
              {items.map((item, itemIndex) => (
                <button
                  key={getKey(item)}
                  type="button"
                  role="tab"
                  aria-selected={itemIndex === index}
                  aria-label={getLabel?.(item) ?? `บัตร ${itemIndex + 1}`}
                  onClick={() => {
                    setDirection(itemIndex > index ? 1 : -1)
                    setIndex(itemIndex)
                  }}
                  className={cn(
                    'h-2 rounded-full transition-[width,background-color] duration-300 [transition-timing-function:var(--ease-drawer)]',
                    itemIndex === index ? 'w-6 bg-ios-blue' : 'w-2 bg-ios-gray-4 dark:bg-gray-700'
                  )}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="บัตรถัดไป"
              onClick={() => go(1)}
              className="ios-card stack-control flex h-8 w-8 items-center justify-center rounded-full text-ios-label-secondary transition-transform active:scale-90"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <p
            className="mt-1.5 text-center text-[11px] text-ios-label-tertiary"
            aria-live="polite"
          >
            {direction > 0 ? 'ปัดซ้ายหรือกดลูกศรเพื่อดูใบถัดไป' : 'ปัดขวาหรือกดลูกศรเพื่อย้อนกลับ'}
            {getLabel ? ` • ${getLabel(activeItem)}` : ''}
          </p>
        </>
      )}
    </div>
  )
}
