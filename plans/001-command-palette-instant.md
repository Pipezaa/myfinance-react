# 001 — Make the command palette open/close instant

- **Status**: DONE
- **Commit**: `22cdf74`
- **Severity**: HIGH
- **Category**: Purpose & frequency
- **Estimated scope**: 2 files, ~25 lines

## Problem

The command palette is opened 100+ times per day (keyboard-first UI). It currently uses the shared Dialog animation:

```tsx
// src/components/search/CommandPalette.tsx:295
<DialogContent className="top-[10%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[14%]">
```

```tsx
// src/components/ui/dialog.tsx:37 — shared content class
"ios-dialog-content ... duration-200 [animation-timing-function:cubic-bezier(0.16,1,0.3,1)] data-[state=open]:animate-in data-[state=closed]:animate-out ..."
```

```tsx
// src/components/ui/dialog.tsx:19 — overlay class
"fixed inset-0 z-50 bg-black/80 duration-200 ... data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 ..."
```

At this frequency the 200ms zoom/fade/slide delays the first keystroke and feels sluggish. The audit rule is explicit: 100+ times/day → no animation.

## Target

Command palette opens and closes in the same frame. The page behind still dims, but the dim and content do not animate. Other dialogs keep their existing motion.

```tsx
// target usage
<DialogContent
  instant
  className="top-[10%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[14%]"
>
```

## Repo conventions to follow

- Animation classes currently live inline in `src/components/ui/dialog.tsx`.
- Keep `cn(...)` composition and existing `data-[state=*]` conventions.
- Do not create a parallel motion system for one dialog.

## Steps

1. In `src/components/ui/dialog.tsx`, let `DialogContent` accept an opt-out:

```tsx
interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Skip open/close animation (used by the keyboard command palette). */
  instant?: boolean
}
```

2. Pass the flag to the overlay. Add the same optional prop to `DialogOverlay`:

```tsx
const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay> & { instant?: boolean }
>(({ className, instant = false, ...props }, ref) => (
  <DialogPrimitive.Overlay
    className={cn(
      'fixed inset-0 z-50 bg-black/80',
      !instant &&
        'duration-200 [animation-timing-function:ease-out] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className
    )}
    {...props}
    ref={ref}
  />
))
```

3. In `DialogContent`, split the static layout classes from the animation classes:

```tsx
const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, instant = false, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay instant={instant} />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'ios-dialog-content fixed left-[50%] top-[50%] z-50 grid max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] grid-cols-1 gap-3 overflow-y-auto overflow-x-hidden rounded-2xl border bg-background/95 p-3 shadow-ios-lg backdrop-blur-xl sm:gap-4 sm:p-6',
        !instant &&
          'duration-200 [animation-timing-function:cubic-bezier(0.16,1,0.3,1)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]',
        className
      )}
      {...props}
    >
      {children}
      {/* close button unchanged */}
    </DialogPrimitive.Content>
  </DialogPortal>
))
```

4. In `src/components/search/CommandPalette.tsx`, pass `instant` to the palette only:

```tsx
<DialogContent
  instant
  className="top-[10%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0 sm:top-[14%]"
>
```

## Boundaries

- Do NOT remove animation from other dialogs (TransactionDialog, MasterDialog, detail dialogs).
- Do NOT change palette markup, search logic, or positioning.
- Do NOT add a dependency.
- If `DialogContent`/`DialogOverlay` no longer match this shape, STOP and report drift.

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm test && npm run build` → all pass.
- **Feel check**:
  - Press `Ctrl/⌘K` repeatedly: the palette appears instantly with no zoom/fade/slide.
  - Press `Esc` repeatedly: it disappears instantly.
  - Open a transaction dialog: it still has its normal 200ms motion.
  - In DevTools → Animations, set playback to 10%: palette should still show no animation.
- **Done when**: palette has no opening/closing transition while other dialogs are unchanged.
