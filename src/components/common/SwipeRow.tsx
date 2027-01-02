import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SwipeRowProps {
  children: ReactNode
  onEdit: () => void
  onDelete: () => void
  className?: string
  /** Briefly flash the row after a sync/create/update. */
  flash?: boolean
  actionWidth?: number
}

/** Mobile swipe-to-reveal-actions wrapper for list rows (touch/pen + mouse drag). */
export function SwipeRow({
  children,
  onEdit,
  onDelete,
  className,
  flash,
  actionWidth = 140,
}: SwipeRowProps) {
  const [open, setOpen] = useState(false)
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{
    startX: number
    startY: number
    base: number
    axis: null | 'x' | 'y'
    pointerId: number
  } | null>(null)
  const suppressClick = useRef(false)

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      base: open ? -actionWidth : 0,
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
      let next = state.base + dx
      if (next > 0) next = next * 0.12
      if (next < -actionWidth) next = -actionWidth + (next + actionWidth) * 0.18
      suppressClick.current = Math.abs(dx) > 6
      setDragX(next)
    }
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current
    drag.current = null
    if (!state) return
    if (state.axis === 'x') {
      let next = state.base + (event.clientX - state.startX)
      if (next < -actionWidth) next = -actionWidth
      setOpen(next < -actionWidth * 0.42)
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

  const translate = dragging ? dragX : open ? -actionWidth : 0

  return (
    <li className={cn('relative overflow-hidden', flash && 'row-flash', className)}>
      <div
        className="absolute inset-y-0 right-0 flex"
        style={{ width: actionWidth }}
        aria-hidden={!open}
      >
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false)
            onEdit()
          }}
          className="flex w-1/2 flex-col items-center justify-center gap-0.5 bg-ios-blue text-[11px] font-semibold text-white transition-[filter] active:brightness-90"
          aria-label="แก้ไขรายการ"
        >
          <Pencil className="h-4 w-4" />
          แก้ไข
        </button>
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            setOpen(false)
            onDelete()
          }}
          className="flex w-1/2 flex-col items-center justify-center gap-0.5 bg-ios-red text-[11px] font-semibold text-white transition-[filter] active:brightness-90"
          aria-label="ลบรายการ"
        >
          <Trash2 className="h-4 w-4" />
          ลบ
        </button>
      </div>
      <div
        className="swipe-row-surface relative transition-transform duration-300 [transition-timing-function:var(--ease-drawer)]"
        style={{
          transform: `translate3d(${translate}px, 0, 0)`,
          transition: dragging ? 'none' : undefined,
          touchAction: 'pan-y',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={onPointerCancel}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault()
            event.stopPropagation()
            return
          }
          if (open) {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
          }
        }}
      >
        {children}
      </div>
    </li>
  )
}
