import { cn } from '@/lib/utils'

interface EmptyStateProps {
  title: string
  hint?: string
  className?: string
  action?: React.ReactNode
}

/** Friendly illustrated empty state (theme-aware via currentColor / CSS vars). */
export function EmptyState({ title, hint, className, action }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 py-6 text-center', className)}>
      <svg
        viewBox="0 0 120 84"
        className="h-20 w-28"
        aria-hidden="true"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse cx="60" cy="74" rx="38" ry="5" className="fill-ios-gray-5" opacity="0.55" />
        <rect
          x="24"
          y="26"
          width="72"
          height="44"
          rx="10"
          className="fill-ios-bg-secondary stroke-ios-gray-4"
          strokeWidth="2"
        />
        <rect
          x="32"
          y="18"
          width="56"
          height="40"
          rx="9"
          className="fill-ios-card stroke-ios-blue/40"
          strokeWidth="2"
          transform="rotate(-6 32 18)"
        />
        <rect x="24" y="40" width="72" height="9" className="fill-ios-blue/15" />
        <circle cx="78" cy="44.5" r="4" className="fill-ios-blue" />
        <circle cx="70" cy="21" r="3" className="fill-ios-green/70" />
        <circle cx="46" cy="14" r="2" className="fill-ios-orange/70" />
        <path
          d="M44 60c4-5 9-5 13 0"
          className="stroke-ios-label-tertiary"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <p className="text-sm font-semibold text-ios-label-primary">{title}</p>
      {hint && <p className="max-w-[260px] text-xs leading-snug text-ios-label-tertiary">{hint}</p>}
      {action}
    </div>
  )
}
