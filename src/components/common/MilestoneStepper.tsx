import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface MilestoneStep {
  label: string
  detail?: string
  done?: boolean
}

/** Horizontal animated milestone stepper (checkpoints with check marks + progress fill). */
export function MilestoneStepper({
  steps,
  progress,
  compact = false,
  className,
}: {
  steps: MilestoneStep[]
  progress: number
  compact?: boolean
  className?: string
}) {
  const clamped = Math.max(0, Math.min(1, progress))
  const activeIndex = steps.findIndex((step) => !step.done)
  return (
    <div className={cn('w-full', className)}>
      <div className="relative">
        <div className="absolute left-3 right-3 top-3 h-[3px] -translate-y-1/2 rounded-full bg-ios-gray-5 dark:bg-gray-800" />
        <div
          className="absolute left-3 top-3 h-[3px] -translate-y-1/2 origin-left rounded-full bg-ios-blue transition-transform duration-700 [transition-timing-function:var(--ease-enter)]"
          style={{ width: `calc((100% - 24px) * ${clamped})` }}
        />
        <ol className="relative flex items-start justify-between gap-1">
          {steps.map((step, index) => {
            const done = Boolean(step.done)
            const active = !done && index === activeIndex
            return (
              <li key={`${step.label}-${index}`} className="flex min-w-0 flex-1 flex-col items-center text-center">
                <span
                  className={cn(
                    'relative z-10 flex items-center justify-center rounded-full border transition-[background-color,color,box-shadow,transform] duration-300',
                    compact ? 'h-6 w-6' : 'h-7 w-7',
                    done
                      ? 'border-ios-blue bg-ios-blue text-white shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-ios-blue)_18%,transparent)]'
                      : active
                        ? 'border-ios-blue bg-ios-card text-ios-blue shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-ios-blue)_14%,transparent)]'
                        : 'border-ios-gray-5 bg-ios-card text-ios-label-tertiary dark:border-gray-700'
                  )}
                >
                  {done ? (
                    <Check className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={3} />
                  ) : active ? (
                    <span className="h-2 w-2 rounded-full bg-ios-blue animate-pulse" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                  )}
                </span>
                <span
                  className={cn(
                    'mt-1.5 block max-w-full truncate px-0.5 text-[10px] font-semibold',
                    done || active ? 'text-ios-label-primary' : 'text-ios-label-tertiary'
                  )}
                >
                  {step.label}
                </span>
                {!compact && step.detail && (
                  <span className="mt-0.5 block max-w-full truncate px-0.5 text-[9px] text-ios-label-tertiary">
                    {step.detail}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
