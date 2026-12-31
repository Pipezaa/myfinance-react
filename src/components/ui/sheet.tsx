"use client"

import * as React from "react"
import * as SheetPrimitive from "@radix-ui/react-dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

const Sheet = SheetPrimitive.Root
const SheetTrigger = SheetPrimitive.Trigger
const SheetClose = SheetPrimitive.Close
const SheetPortal = SheetPrimitive.Portal

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
    ref={ref}
  />
))
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName

const sheetVariants = cva(
  "fixed z-50 gap-4 overscroll-contain bg-ios-card text-ios-label-primary shadow-ios-lg transition ease-in-out data-[state=open]:animate-in data-[state=closed]:animate-out",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        bottom:
          "inset-x-0 bottom-0 border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        left: "inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
        right:
          "inset-y-0 right-0 h-full w-3/4 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm",
      },
    },
    defaultVariants: {
      side: "right",
    },
  }
)

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  /** Bottom sheets only: called after dragging the handle down to dismiss. */
  onDragDismiss?: () => void
}

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(({ side = "right", className, children, onDragDismiss, style, ...props }, ref) => {
  const [dragY, setDragY] = React.useState(0)
  const [dragging, setDragging] = React.useState(false)
  const [closing, setClosing] = React.useState(false)
  const dragRef = React.useRef<{ startY: number; startTime: number } | null>(null)
  const dragEnabled = side === "bottom" && Boolean(onDragDismiss)

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragEnabled) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* ignore */
    }
    dragRef.current = { startY: event.clientY, startTime: performance.now() }
    setDragging(true)
    setClosing(false)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current
    if (!state) return
    let dy = Math.max(0, event.clientY - state.startY)
    if (dy > 200) dy = 200 + (dy - 200) * 0.35
    setDragY(dy)
  }

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current
    dragRef.current = null
    if (!state) return
    setDragging(false)
    const dy = Math.max(0, event.clientY - state.startY)
    const elapsed = Math.max(1, performance.now() - state.startTime)
    if (dy > 90 || dy / elapsed > 0.55) {
      setClosing(true)
      setDragY(typeof window !== "undefined" ? window.innerHeight : 800)
      window.setTimeout(() => {
        onDragDismiss?.()
        setClosing(false)
        setDragY(0)
      }, 190)
    } else {
      setDragY(0)
    }
  }

  const dragStyle: React.CSSProperties | undefined = dragEnabled
    ? {
        translate: dragY ? `0 ${dragY}px` : undefined,
        transition: dragging
          ? "none"
          : closing
            ? "translate 180ms var(--ease-out)"
            : "translate 320ms var(--ease-drawer)",
      }
    : undefined

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={ref}
        className={cn(sheetVariants({ side }), dragEnabled && "ios-sheet-bottom", className)}
        style={{ ...style, ...dragStyle }}
        {...props}
      >
        {dragEnabled && (
          <div
            aria-hidden="true"
            className="sheet-drag-handle mx-auto -mt-1 mb-1 flex h-6 w-full shrink-0 cursor-grab touch-none select-none items-center justify-center active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={() => {
              dragRef.current = null
              setDragging(false)
              setDragY(0)
            }}
          >
            <span className="h-1.5 w-10 rounded-full bg-ios-gray-4" />
          </div>
        )}
        {children}
        <SheetPrimitive.Close className="absolute right-3 top-3 rounded-full p-1.5 opacity-60 ring-offset-background transition-colors hover:bg-accent hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  )
})
SheetContent.displayName = SheetPrimitive.Content.displayName

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-left", className)} {...props} />
)
SheetHeader.displayName = "SheetHeader"

const SheetFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props}
  />
)
SheetFooter.displayName = "SheetFooter"

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold text-foreground", className)}
    {...props}
  />
))
SheetTitle.displayName = SheetPrimitive.Title.displayName

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
SheetDescription.displayName = SheetPrimitive.Description.displayName

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetClose,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
