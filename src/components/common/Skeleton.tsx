import { cn } from '@/lib/utils'

/** Shimmer placeholder used while data or a lazy route loads. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-lg', className)} aria-hidden />
}

export function SummarySkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="ios-card space-y-2 p-3">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  )
}

/** Full-page skeleton used for the initial live load and lazy routes. */
export function PageSkeleton({ withHero = false }: { withHero?: boolean }) {
  return (
    <div className="space-y-4" aria-busy>
      {withHero && (
        <div className="ios-card space-y-3 p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-56" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        </div>
      )}
      <SummarySkeleton />
      <div className="ios-card space-y-3 p-4">
        <Skeleton className="h-4 w-28" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-[24%]" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-2.5 w-1/4" />
            </div>
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
    </div>
  )
}
