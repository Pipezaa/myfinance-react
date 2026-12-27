"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"
import { cn } from "@/lib/utils"

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> & {
    indicatorClassName?: string
    /** Accessible name for screen readers (progress bars need one). */
    label?: string
  }
>(({ className, indicatorClassName, value, label = "ความคืบหน้า", ...props }, ref) => (
  <ProgressPrimitive.Root
    ref={ref}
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
        "h-full w-full flex-1 bg-ios-blue transition-transform duration-500 [transition-timing-function:var(--ease-out)]",
        indicatorClassName
      )}
      style={{ transform: `translateX(-${100 - (value ?? 0)}%)` }}
    />
  </ProgressPrimitive.Root>
))
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
