import { useId } from 'react'
import { cn } from '@/lib/utils'

interface SparklineProps {
  data: number[]
  className?: string
  label?: string
  strokeWidth?: number
}

/** Tiny area sparkline drawn with the current text colour (no animation loop). */
export function Sparkline({ data, className, label = 'แนวโน้ม', strokeWidth = 1.8 }: SparklineProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const points = data.filter((value) => Number.isFinite(value))
  if (points.length < 2) return null
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const width = 100
  const height = 28
  const pad = 2.5
  const coords = points.map((value, index) => ({
    x: (index / (points.length - 1)) * width,
    y: height - pad - ((value - min) / span) * (height - pad * 2),
  }))
  const line = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      className={cn('overflow-visible', className)}
    >
      <defs>
        <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${uid}-fill)`} />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
