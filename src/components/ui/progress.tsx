"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"
import { cn } from "@/lib/utils"
import { useInView } from "@/lib/useInView"

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> & {
    indicatorClassName?: string
    /** Accessible name for screen readers (progress bars need one). */
    label?: string
  }
>(({ className, indicatorClassName, value, label = "ความคืบหน้า", ...props }, ref) => {
  const [inViewRef, inView] = useInView<HTMLDivElement>()
  const target = Math.max(0, Math.min(100, value ?? 0))
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const shown = inView || reduceMotion

  return (
    <ProgressPrimitive.Root
      ref={(node) => {
        inViewRef.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node
      }}
      aria-label={label}
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-ios-gray-5 dark:bg-gray-700",
        className
      )}
      value={value}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn(
          "h-full w-full flex-1 bg-ios-blue transition-transform duration-700 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
          "ios-progress-fill",
          indicatorClassName
        )}
        style={{ transform: `translateX(-${shown ? 100 - target : 100}%)` }}
      />
    </ProgressPrimitive.Root>
  )
})
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
