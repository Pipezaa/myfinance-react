# 007 — Add press feedback to buttons and palette rows

- **Status**: TODO
- **Commit**: `22cdf74`
- **Severity**: LOW
- **Category**: Physicality / feedback
- **Estimated scope**: 2 files, ~6 lines

## Problem

Buttons only respond to hover and focus; pressing does nothing until the action completes.
On touch devices (no hover) there is no visual acknowledgement at all, so fast taps on
`บันทึก` / `เพิ่มรายการ` feel dead and get double-tapped.

```tsx
// src/components/ui/button.tsx:7 — current base
"inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
```

```tsx
// src/components/search/CommandPalette.tsx — result rows (current, hover/active only)
className={cn(
  'flex w-full items-center gap-3 rounded-ios px-3 py-2.5 text-left text-sm transition-colors',
  isActive ? 'bg-ios-blue/12' : 'hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
)}
```

## Target

- Every `Button` dips slightly on press: `scale(0.98)`, `150ms`, `--ease-out`.
- Palette rows dip less (`scale(0.995)`) because they are wide rows, not compact buttons.
- Nothing moves for users with reduced motion.

```tsx
// button.tsx — target base
"inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-[transform,background-color,color,border-color,box-shadow] duration-150 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
```

```tsx
// CommandPalette.tsx — target row class
className={cn(
  'flex w-full items-center gap-3 rounded-ios px-3 py-2.5 text-left text-sm transition-[transform,background-color] duration-150 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] active:scale-[0.995] motion-reduce:transition-none motion-reduce:active:scale-100',
  isActive ? 'bg-ios-blue/12' : 'hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
)}
```

## Repo conventions to follow

- `transition-colors` is used throughout; this plan narrows it to the properties that
  actually change (see plan 003 for the same rule on other surfaces).
- Tailwind `motion-reduce:` is the same media query as the CSS block at the bottom of
  `src/index.css`; both are acceptable, but use `motion-reduce:` for per-component state.
- Keep `disabled:pointer-events-none` — disabled buttons must not scale.

## Steps

1. Replace the base class string in `src/components/ui/button.tsx:7` with the target above.
2. Replace the row class string in `src/components/search/CommandPalette.tsx` result
   buttons with the target above.
3. If plan 005 has landed, swap the literal curve for `var(--ease-out)`:
   `[transition-timing-function:var(--ease-out)]`.

## Boundaries

- Do NOT add scale to `link` variant (it is inline text).
- Do NOT change button sizes, padding, radius, or colour variants.
- Do NOT animate `:hover` scale — press only.
- Do NOT touch `Sidebar` / `BottomNav` items (they get colour-only feedback by design).

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm test && npm run build`.
- **Feel check**:
  - Press and hold `เพิ่มรายการ`: it stays visually dipped while held, returns on release.
  - Tap a palette row: single crisp dip, no bounce.
  - Enable reduced motion: nothing scales, colours still change.
  - Disabled button in a form: no press reaction, no click.
- **Done when**: pointer-down produces immediate visual feedback on every `Button`, and
  release returns to rest without overshoot.
