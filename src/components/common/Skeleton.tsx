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

/** Dashboard-shaped skeleton: hero, quick tiles, KPI row and two widgets. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-3 sm:space-y-4" aria-busy>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-64 rounded-full" />
        <Skeleton className="ml-auto h-5 w-16" />
      </div>
      <div className="skeleton-hero rounded-ios-xl p-4 sm:p-5">
        <Skeleton className="h-3 w-24 bg-white/25" />
        <Skeleton className="mt-2 h-9 w-48 bg-white/30" />
        <div className="mt-2 flex gap-2">
          <Skeleton className="h-5 w-24 rounded-full bg-white/20" />
          <Skeleton className="h-5 w-24 rounded-full bg-white/20" />
          <Skeleton className="h-5 w-24 rounded-full bg-white/20" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Skeleton className="h-12 rounded-xl bg-white/15" />
          <Skeleton className="h-12 rounded-xl bg-white/15" />
          <Skeleton className="h-12 rounded-xl bg-white/15" />
        </div>
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-9 flex-1 bg-white/30" />
          <Skeleton className="h-9 flex-1 bg-white/15" />
        </div>
      </div>
      <div className="ios-card space-y-3 p-4">
        <Skeleton className="h-4 w-24" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-11 rounded-ios" />
          ))}
        </div>
      </div>
      <SummarySkeleton />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="ios-card space-y-3 p-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-16 rounded-ios" />
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-2/3" />
        </div>
        <div className="ios-card space-y-3 p-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-16 rounded-ios" />
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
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
