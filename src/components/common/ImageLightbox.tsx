import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react'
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
      {state && createPortal(<LightboxView state={state} onChange={setState} onClose={close} />, document.body)}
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
  const [touchStartX, setTouchStartX] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const total = state.urls.length
  const currentUrl = state.urls[state.index]
  const caption = state.captions[state.index] ?? ''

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

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto fixed inset-0 z-[500] flex flex-col bg-black/92 text-white backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ดูรูปภาพ"
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => {
        event.stopPropagation()
        if (event.target === event.currentTarget) onClose()
      }}
      onTouchStart={(event) => {
        event.stopPropagation()
        setTouchStartX(event.touches[0]?.clientX ?? null)
      }}
      onTouchEnd={(event) => {
        if (touchStartX === null) return
        const endX = event.changedTouches[0]?.clientX ?? touchStartX
        const delta = endX - touchStartX
        setTouchStartX(null)
        if (Math.abs(delta) > 50) go(delta > 0 ? -1 : 1)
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
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          aria-label="ปิด"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-5 pt-2 sm:px-16"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
        {total > 1 && (
          <button
            type="button"
            onClick={() => go(-1)}
            className="absolute left-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65 sm:left-4"
            aria-label="รูปก่อนหน้า"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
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
            className={cn('max-h-full max-w-full select-none rounded-ios object-contain shadow-2xl')}
          />
        )}

        {total > 1 && (
          <button
            type="button"
            onClick={() => go(1)}
            className="absolute right-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65 sm:right-4"
            aria-label="รูปถัดไป"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      <p className="pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[11px] text-white/40">
        กด ESC เพื่อปิด{total > 1 ? ' • ใช้ปุ่มลูกศรเพื่อเปลี่ยนรูป' : ''}
      </p>
    </div>
  )
}
