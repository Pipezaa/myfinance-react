import { useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { CreditCard as CardIcon, RotateCw, Wifi } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion'
import type { Account } from '@/lib/types'

interface CreditCardFaceProps {
  card: Account
  statementLabel: string
  dueDateLabel: string
  remainingLimitLabel: string
  dueInLabel: string
  usedLabel: string
  limitLabel: string
  outstandingLabel: string
  unbilledLabel: string
  percent: number
  over: boolean
}

function cardLast4(id: string): string {
  let hash = 7
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) % 10000
  }
  return String(hash).padStart(4, '0')
}

/**
 * Realistic credit-card face: ISO ID-1 proportions, chip + contactless,
 * masked number, master-image watermark and a 3D flip to the back side.
 */
export function CreditCardFace({
  card,
  statementLabel,
  dueDateLabel,
  remainingLimitLabel,
  dueInLabel,
  usedLabel,
  limitLabel,
  outstandingLabel,
  unbilledLabel,
  percent,
  over,
}: CreditCardFaceProps) {
  const reduceMotion = usePrefersReducedMotion()
  const [flipped, setFlipped] = useState(false)
  const [tilt, setTilt] = useState({ x: 0, y: 0, gx: 50, gy: 35 })
  const last4 = cardLast4(card.id)
  const gradient = card.gradient ?? 'from-slate-600 to-slate-800'

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (reduceMotion) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    setTilt({
      x: (0.5 - py) * 7,
      y: (px - 0.5) * 9,
      gx: px * 100,
      gy: py *100,
    })
  }

  const resetTilt = () => setTilt({ x: 0, y: 0, gx: 50, gy: 35 })
  const flip = (event: React.MouseEvent) => {
    event.stopPropagation()
    setFlipped((prev) => !prev)
  }

  const faceClasses = cn(
    'credit-card-face hero-surface relative overflow-hidden bg-gradient-to-br p-3 text-white sm:p-4',
    gradient
  )

  return (
    <div
      className="credit-card-tilt"
      onPointerMove={onPointerMove}
      onPointerLeave={resetTilt}
      style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
    >
      <div className={cn('credit-card-3d', flipped && 'is-flipped')}>
        {/* Front */}
        <div
          className={cn(faceClasses, flipped && 'pointer-events-none')}
          aria-hidden={flipped}
          inert={flipped || undefined}
        >
          {card.image && (
            <img
              src={card.image}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="credit-card-watermark"
            />
          )}
          <span
            aria-hidden="true"
            className="credit-card-glare"
            style={
              {
                '--glare-x': `${tilt.gx}%`,
                '--glare-y': `${tilt.gy}%`,
              } as CSSProperties
            }
          />
          <div className="relative z-10 flex h-full flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold sm:text-base">{card.name}</p>
                <p className="mt-0.5 truncate text-[10px] text-white/80 sm:text-xs">
                  ตัดรอบวันที่ {statementLabel} • ครบกำหนด {dueDateLabel}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={flip}
                  aria-label="พลิกดูด้านหลังบัตร"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white/90 transition-colors hover:bg-white/25 active:scale-90"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <span
                  className={cn(
                    'flex h-8 w-12 items-center justify-center overflow-hidden rounded-[9px] sm:h-9 sm:w-14',
                    card.image ? 'bg-white/10 p-0.5' : 'bg-white/20'
                  )}
                >
                  {card.image ? (
                    <img src={card.image} alt={card.name} className="h-full w-full object-contain" />
                  ) : (
                    <CardIcon className="h-4 w-4" />
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="card-chip" aria-hidden="true" />
              <Wifi className="h-4 w-4 rotate-90 text-white/75" aria-hidden="true" />
              <p className="font-mono text-[10px] tracking-[0.16em] text-white/80 sm:text-[11px]">
                •••• •••• •••• {last4}
              </p>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] text-white/70 sm:text-[11px]">วงเงินคงเหลือ</p>
                <p className="truncate text-xl font-bold sm:text-2xl">{remainingLimitLabel}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[10px] text-white/70 sm:text-[11px]">
                  ครบกำหนด {dueDateLabel}
                </p>
                <p className="text-sm font-bold sm:text-base">{dueInLabel}</p>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-white/80 sm:text-[11px]">
                <span>ใช้ไป {percent}%</span>
                <span className="truncate">
                  {usedLabel} / {limitLabel}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/20 sm:h-2">
                <div
                  className={cn(
                    'h-full origin-left rounded-full transition-[transform,background-color] duration-300 [transition-timing-function:var(--ease-out)]',
                    over ? 'bg-ios-red' : 'bg-white'
                  )}
                  style={{ width: '100%', transform: `scaleX(${Math.min(percent, 100) / 100})` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/10 p-2 text-[10px] sm:p-2.5 sm:text-[11px]">
              <div className="min-w-0">
                <p className="truncate text-white/70">ยอดที่ต้องชำระรอบนี้</p>
                <p className="truncate text-xs font-bold sm:text-sm">{outstandingLabel}</p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-white/70">ยอดที่จะต้องจ่ายรอบถัดไป</p>
                <p className="truncate text-xs font-semibold sm:text-sm">{unbilledLabel}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Back */}
        <div
          className={cn(faceClasses, 'credit-card-back', !flipped && 'pointer-events-none')}
          aria-hidden={!flipped}
          inert={!flipped || undefined}
        >
          {card.image && (
            <img
              src={card.image}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="credit-card-watermark"
            />
          )}
          <div className="relative z-10 flex h-full flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70">
                  MyWealth · Credit
                </p>
                <p className="mt-0.5 truncate text-sm font-bold sm:text-base">{card.name}</p>
              </div>
              <button
                type="button"
                onClick={flip}
                aria-label="พลิกกลับด้านหน้า"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white/90 transition-colors hover:bg-white/25 active:scale-90"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="rounded-lg bg-black/25 px-2.5 py-2">
              <p className="font-mono text-sm tracking-[0.18em] text-white/90 sm:text-base">
                •••• •••• •••• {last4}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[10px] sm:text-[11px]">
              <div>
                <p className="text-white/65">วงเงินรวม</p>
                <p className="truncate font-semibold">{limitLabel}</p>
              </div>
              <div className="text-right">
                <p className="text-white/65">ยอดใช้ไป</p>
                <p className="truncate font-semibold">{usedLabel}</p>
              </div>
              <div>
                <p className="text-white/65">รอบตัดบัญชี</p>
                <p className="truncate font-semibold">{statementLabel}</p>
              </div>
              <div className="text-right">
                <p className="text-white/65">ครบกำหนดชำระ</p>
                <p className="truncate font-semibold">{dueDateLabel}</p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-white/65">
              <span>ยอดคงค้าง {outstandingLabel}</span>
              <span>ใช้ไป {percent}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
