import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'

interface CelebrationContextValue {
  celebrate: (message?: string) => void
}

const CelebrationContext = createContext<CelebrationContextValue | null>(null)

const COLORS = ['#007aff', '#34c759', '#ff9f0a', '#af52de', '#ff3b30', '#5ac8fa', '#ffcc00']

interface ConfettiPiece {
  id: number
  left: number
  delay: number
  duration: number
  drift: number
  spin: number
  color: string
  width: number
  height: number
}

function makePieces(): ConfettiPiece[] {
  return Array.from({ length: 44 }, (_, index) => ({
    id: index,
    left: 4 + Math.random() * 92,
    delay: Math.random() * 420,
    duration: 1500 + Math.random() * 1200,
    drift: (Math.random() - 0.5) * 180,
    spin: 360 + Math.random() * 900,
    color: COLORS[index % COLORS.length],
    width: 5 + Math.random() * 5,
    height: 9 + Math.random() * 8,
  }))
}

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [pieces, setPieces] = useState<ConfettiPiece[]>([])
  const timerRef = useRef<number | null>(null)

  const celebrate = useCallback((message = 'สำเร็จแล้ว!') => {
    toast.success(message)

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    setPieces(makePieces())
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => {
      setPieces([])
      timerRef.current = null
    }, 3000)
  }, [])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    []
  )

  const value = useMemo(() => ({ celebrate }), [celebrate])

  return (
    <CelebrationContext.Provider value={value}>
      {children}
      {pieces.length > 0 && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-[300] overflow-hidden">
          {pieces.map((piece) => (
            <span
              key={piece.id}
              className="celebration-piece"
              style={
                {
                  left: `${piece.left}%`,
                  width: piece.width,
                  height: piece.height,
                  backgroundColor: piece.color,
                  '--delay': `${piece.delay}ms`,
                  '--duration': `${piece.duration}ms`,
                  '--drift': `${piece.drift}px`,
                  '--spin': `${piece.spin}deg`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
    </CelebrationContext.Provider>
  )
}

export function useCelebration(): CelebrationContextValue {
  const ctx = useContext(CelebrationContext)
  if (!ctx) throw new Error('useCelebration must be used inside CelebrationProvider')
  return ctx
}
