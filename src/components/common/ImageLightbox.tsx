import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, ImageOff, X, ZoomIn, ZoomOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { imageDisplayUrl } from '@/components/common/AttachmentThumb'

interface LightboxState {
  urls: string[]
  index: number
  captions: string[]
}

interface LightboxContextValue {
  openLightbox: (urls: string[], index?: number, captions?: string[]) => void
}

const LightboxContext = createContext<LightboxContextValue | null>(null)

export function LightboxProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LightboxState | null>(null)

  const openLightbox = useCallback((urls: string[], index = 0, captions?: string[]) => {
    const list = urls.filter(Boolean)
    if (list.length === 0) return
    setState({
      urls: list,
      index: Math.min(Math.max(index, 0), list.length - 1),
      captions: captions && captions.length > 0 ? captions : list.map(() => ''),
    })
  }, [])

  const close = useCallback(() => setState(null), [])
  const value = useMemo(() => ({ openLightbox }), [openLightbox])

  return (
    <LightboxContext.Provider value={value}>
      {children}
      {state &&
        createPortal(
          <LightboxView state={state} onChange={setState} onClose={close} />,
          document.body
        )}
    </LightboxContext.Provider>
  )
}

export function useLightbox(): LightboxContextValue {
  const ctx = useContext(LightboxContext)
  if (!ctx) throw new Error('useLightbox must be used inside LightboxProvider')
  return ctx
}

function LightboxView({
  state,
  onChange,
  onClose,
}: {
  state: LightboxState
  onChange: (next: LightboxState | null) => void
  onClose: () => void
}) {
  const [failed, setFailed] = useState(false)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [drag, setDrag] = useState({ x: 0, dragging: false })
  const [zoom, setZoom] = useState({ scale: 1, x: 0, y: 0 })
  const [panning, setPanning] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<{
    distance: number
    scale: number
    x: number
    y: number
  } | null>(null)
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 })
  const dragRef = useRef<{
    startX: number
    startY: number
    axis: null | 'x' | 'y' | 'pan'
    pointerId: number
    baseX: number
    baseY: number
    moved: boolean
  } | null>(null)

  const clampZoom = (next: { scale: number; x: number; y: number }) => {
    const scale = Math.max(1, Math.min(5, next.scale))
    if (scale <= 1.01) return { scale: 1, x: 0, y: 0 }
    const rect = stageRef.current?.getBoundingClientRect()
    const maxX = rect ? (rect.width * (scale - 1)) / 2 : 400
    const maxY = rect ? (rect.height * (scale - 1)) / 2 : 400
    return {
      scale,
      x: Math.max(-maxX, Math.min(maxX, next.x)),
      y: Math.max(-maxY, Math.min(maxY, next.y)),
    }
  }

  const toggleZoom = (clientX?: number, clientY?: number) => {
    const current = zoomRef.current
    if (current.scale > 1.01) {
      setZoom({ scale: 1, x: 0, y: 0 })
      return
    }
    const nextScale = 2.4
    const rect = stageRef.current?.getBoundingClientRect()
    if (!rect || clientX === undefined || clientY === undefined) {
      setZoom({ scale: nextScale, x: 0, y: 0 })
      return
    }
    const px = clientX - (rect.left + rect.width / 2)
    const py = clientY - (rect.top + rect.height / 2)
    setZoom(clampZoom({ scale: nextScale, x: px * (1 - nextScale), y: py * (1 - nextScale) }))
  }
  const total = state.urls.length
  const currentUrl = state.urls[state.index]
  const caption = state.captions[state.index] ?? ''
  const prevUrl = total > 1 ? state.urls[(state.index - 1 + total) % total] : null
  const nextUrl = total > 1 ? state.urls[(state.index + 1) % total] : null

  // Radix Dialog uses document-level pointer handlers for outside-dismiss.
  // Stop those events at the lightbox root so clicking the lightbox never closes
  // the dialog underneath it.
  useEffect(() => {
    const element = rootRef.current
    if (!element) return
    const stop = (event: Event) => event.stopPropagation()
    element.addEventListener('pointerdown', stop)
    element.addEventListener('mousedown', stop)
    element.addEventListener('touchstart', stop, { passive: true })
    return () => {
      element.removeEventListener('pointerdown', stop)
      element.removeEventListener('mousedown', stop)
      element.removeEventListener('touchstart', stop)
    }
  }, [])

  useEffect(() => {
    setFailed(false)
    setZoom({ scale: 1, x: 0, y: 0 })
    setPanning(false)
    pointersRef.current.clear()
    pinchRef.current = null
  }, [currentUrl])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  const go = useCallback(
    (delta: number) => {
      if (total <= 1) return
      setZoom({ scale: 1, x: 0, y: 0 })
      setDirection(delta > 0 ? 1 : -1)
      const nextIndex = (state.index + delta + total) % total
      onChange({ ...state, index: nextIndex })
    },
    [state, total, onChange]
  )

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        event.stopPropagation()
        go(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        event.stopPropagation()
        go(1)
      }
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [go, onClose])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values())
      const current = zoomRef.current
      pinchRef.current = {
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        scale: current.scale,
        x: current.x,
        y: current.y,
      }
      dragRef.current = null
      setDrag({ x: 0, dragging: false })
      setPanning(false)
      return
    }
    if (zoomRef.current.scale > 1.01) {
      // Pan around the zoomed image instead of swiping between images.
      dragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        axis: 'pan',
        pointerId: event.pointerId,
        baseX: zoomRef.current.x,
        baseY: zoomRef.current.y,
        moved: false,
      }
      setPanning(true)
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* ignore */
      }
      return
    }
    if (total <= 1) return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      axis: null,
      pointerId: event.pointerId,
      baseX: 0,
      baseY: 0,
      moved: false,
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const pinch = pinchRef.current
    if (pinch && pointersRef.current.size >= 2) {
      const [a, b] = Array.from(pointersRef.current.values())
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      const scale = Math.max(1, Math.min(5, pinch.scale * (distance / pinch.distance)))
      setZoom(clampZoom({ scale, x: pinch.x, y: pinch.y }))
      return
    }
    const start = dragRef.current
    if (!start) return
    const dx = event.clientX - start.startX
    const dy = event.clientY - start.startY
    if (start.axis === 'pan') {
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) start.moved = true
      setZoom(
        clampZoom({
          scale: zoomRef.current.scale,
          x: start.baseX + dx,
          y: start.baseY + dy,
        })
      )
      return
    }
    if (start.axis === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      start.moved = true
      if (start.axis === 'x') {
        try {
          event.currentTarget.setPointerCapture(start.pointerId)
        } catch {
          /* ignore */
        }
      }
    }
    if (start.axis === 'x') {
      setDrag({ x: dx, dragging: true })
    }
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId)
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) {
        pinchRef.current = null
        const current = zoomRef.current
        if (current.scale <= 1.02) setZoom({ scale: 1, x: 0, y: 0 })
        else setZoom(clampZoom(current))
      }
      return
    }
    const start = dragRef.current
    dragRef.current = null
    const handleTap = () => {
      if (event.pointerType === 'mouse') return
      const now = Date.now()
      const last = lastTapRef.current
      if (now - last.time < 300 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 32) {
        toggleZoom(event.clientX, event.clientY)
        lastTapRef.current = { time: 0, x: 0, y: 0 }
      } else {
        lastTapRef.current = { time: now, x: event.clientX, y: event.clientY }
      }
    }
    if (!start) {
      handleTap()
      return
    }
    if (start.axis === 'pan') {
      setPanning(false)
      if (!start.moved) handleTap()
      return
    }
    if (start.axis === 'x') {
      const dx = event.clientX - start.startX
      if (dx < -56) go(1)
      else if (dx > 56) go(-1)
      setDrag({ x: 0, dragging: false })
    } else if (start.axis === null) {
      handleTap()
    }
  }

  const cancelDrag = (event?: ReactPointerEvent<HTMLDivElement>) => {
    if (event) pointersRef.current.delete(event.pointerId)
    pinchRef.current = null
    dragRef.current = null
    setPanning(false)
    setDrag({ x: 0, dragging: false })
  }

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto fixed inset-0 z-[500] flex flex-col bg-black/90 text-white backdrop-blur-sm"
      role="dialog"
      data-lightbox
      aria-modal="true"
      aria-label="ดูรูปภาพ"
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        event.stopPropagation()
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div className="min-w-0">
          {total > 1 && (
            <p className="text-xs font-medium text-white/70">
              {state.index + 1} / {total}
            </p>
          )}
          {caption && <p className="truncate text-sm text-white/90">{caption}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => toggleZoom()}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            aria-label={zoom.scale > 1.01 ? 'ย่อรูปกลับ' : 'ขยายรูป'}
            aria-pressed={zoom.scale > 1.01}
          >
            {zoom.scale > 1.01 ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            aria-label="ปิด"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden px-4 pb-5 pt-2 sm:px-16"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onDoubleClick={(event) => toggleZoom(event.clientX, event.clientY)}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
        {total > 1 && (
          <button
            type="button"
            onClick={() => go(-1)}
            className="absolute left-2 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65 sm:left-4"
            aria-label="รูปก่อนหน้า"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {/* Stack peeks: previous / next images sit behind the front image. */}
        {prevUrl && !failed && (
          <img
            key={`prev-${prevUrl}`}
            src={imageDisplayUrl(prevUrl)}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute max-h-[68%] max-w-[58%] select-none rounded-ios object-contain shadow-2xl transition-[opacity,transform] duration-200"
            style={{
              opacity:
                zoom.scale > 1.01
                  ? 0
                  : drag.dragging
                    ? Math.min(0.55, Math.max(0, drag.x) / 220)
                    : 0.13,
              transform: `translate3d(calc(-46% + ${Math.max(0, drag.x) * 0.12}px), 0, 0) scale(0.86) rotate(-2deg)`,
            }}
          />
        )}
        {nextUrl && !failed && (
          <img
            key={`next-${nextUrl}`}
            src={imageDisplayUrl(nextUrl)}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none absolute max-h-[68%] max-w-[58%] select-none rounded-ios object-contain shadow-2xl transition-[opacity,transform] duration-200"
            style={{
              opacity:
                zoom.scale > 1.01
                  ? 0
                  : drag.dragging
                    ? Math.min(0.55, Math.abs(Math.min(0, drag.x)) / 220)
                    : 0.13,
              transform: `translate3d(calc(46% + ${Math.min(0, drag.x) * 0.12}px), 0, 0) scale(0.86) rotate(2deg)`,
            }}
          />
        )}

        {failed ? (
          <div className="flex flex-col items-center gap-2 text-center text-white/70">
            <ImageOff className="h-10 w-10" />
            <p className="text-sm">ไม่สามารถแสดงรูปภาพนี้ได้</p>
          </div>
        ) : (
          <img
            key={currentUrl}
            src={imageDisplayUrl(currentUrl)}
            alt={caption || 'รูปภาพ'}
            draggable={false}
            onError={() => setFailed(true)}
            className={cn(
              'lightbox-image relative z-10 max-h-full max-w-full select-none rounded-ios object-contain shadow-2xl',
              drag.dragging
                ? 'is-dragging'
                : zoom.scale > 1.01
                  ? panning
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : direction > 0
                    ? 'slide-next'
                    : 'slide-prev',
              zoom.scale > 1.01 && !panning && 'transition-transform duration-200 [transition-timing-function:var(--ease-out)]'
            )}
            style={
              drag.dragging
                ? {
                    transform: `translate3d(${drag.x}px, 0, 0) rotate(${drag.x * 0.008}deg) scale(${1 - Math.min(Math.abs(drag.x) / 2400, 0.05)})`,
                  }
                : zoom.scale > 1.01
                  ? {
                      transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})`,
                      willChange: 'transform',
                    }
                  : undefined
            }
          />
        )}

        {total > 1 && (
          <button
            type="button"
            onClick={() => go(1)}
            className="absolute right-2 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65 sm:right-4"
            aria-label="รูปถัดไป"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {total > 1 && (
        <div className="flex items-center justify-center gap-1.5 pb-2">
          {state.urls.map((url, index) => (
            <button
              key={`${url}-${index}`}
              type="button"
              aria-label={`รูปที่ ${index + 1}`}
              aria-current={index === state.index}
              onClick={() => {
                setDirection(index > state.index ? 1 : -1)
                onChange({ ...state, index })
              }}
              className={cn(
                'h-2 rounded-full transition-[width,background-color] duration-300 [transition-timing-function:var(--ease-drawer)]',
                index === state.index ? 'w-6 bg-white' : 'w-2 bg-white/35'
              )}
            />
          ))}
        </div>
      )}

      <p className="pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[11px] text-white/40">
        กด ESC เพื่อปิด{total > 1 ? ' • ปัดซ้าย-ขวาหรือใช้ปุ่มลูกศรเพื่อเปลี่ยนรูป' : ''}
      </p>
    </div>
  )
}
