# 005 — Consolidate motion easings into tokens

- **Status**: DONE
- **Commit**: `22cdf74`
- **Severity**: LOW
- **Category**: Cohesion
- **Estimated scope**: 1 file (`src/index.css`), ~10 declarations

## Problem

The same curves are retyped across CSS and Tailwind arbitrary values, with three different
"ease out" variants in use. Nothing is shared, so tuning motion means editing many places,
and it is hard to see which surfaces are meant to feel the same.

```css
/* src/index.css — current duplicates (values differ slightly) */
@keyframes sheet-in-right ...            /* uses: 280ms cubic-bezier(0.16, 1, 0.3, 1) */
.calendar-slide-next { animation: ... 280ms cubic-bezier(0.16, 1, 0.3, 1) both; }
.donut-anim { animation: donut-in 520ms cubic-bezier(0.16, 1, 0.3, 1) both; }
::view-transition-old(root) { animation-duration: 320ms; animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1); }
```

```tsx
// src/components/ui/dialog.tsx:19,37 — inline curves
"[animation-timing-function:ease-out]"
"[animation-timing-function:cubic-bezier(0.16,1,0.3,1)]"
```

## Target

Four named tokens on `:root`, used by every duration/blur animation. The values are the
audit-approved set (exits decelerate harder; drawers use the iOS-like curve).

```css
/* target — add near the top of the :root token block */
:root {
  /* UI feedback: hover, press, small transitions */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  /* Entering surfaces: dialogs, sheets, cards */
  --ease-enter: cubic-bezier(0.16, 1, 0.3, 1);
  /* Large slides (sidebar, calendar paging, theme swap) */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  /* Durations */
  --duration-fast: 150ms;
  --duration-base: 200ms;
  --duration-enter: 280ms;
}
```

Usage rule (state it in a comment next to the tokens):

| Motion | Token |
| --- | --- |
| Hover / press / color | `--duration-fast` + `--ease-out` |
| Dialog, sheet, popover in | `--duration-enter` + `--ease-enter` |
| Dialog, sheet out | `180ms` + `--ease-out` |
| Sidebar, calendar slide, theme swap | `300ms` + `--ease-drawer` |

## Repo conventions to follow

- Tokens live in `:root` in `src/index.css`; theme blocks (`:root[data-theme="…"]`) override
  colors only — do not put easings in theme blocks.
- Tailwind arbitrary properties are already used, e.g.
  `[animation-timing-function:cubic-bezier(0.16,1,0.3,1)]`.
- `prefers-reduced-motion` rules at the bottom of `src/index.css` must keep working; they
  force `transition-duration: 0.01ms !important` so they are unaffected by tokens.

## Steps

1. Add the token block above to `:root`.
2. Replace literal curves in `src/index.css` (do not change durations yet, only the curve
   literal → `var(...)`):
   - `.donut-anim`, `.waterfall-anim`, `.calendar-slide-next/prev`, `::view-transition-*`
     → `var(--ease-enter)` (calendar/view transition → `var(--ease-drawer)`).
   - `.ios-dialog-content[data-state="closed"]` → `var(--ease-out)` (after plan 002).
3. Replace the inline curve in `src/components/ui/dialog.tsx` overlay/content with
   `[animation-timing-function:var(--ease-enter)]` / `[transition-timing-function:var(--ease-enter)]`.
4. Grep for leftovers and confirm no raw `cubic-bezier(` remains outside the token block:

```powershell
cd C:\myfinance-react
Select-String -Path src\*.css,src\**\*.tsx -Pattern "cubic-bezier"
```

## Boundaries

- Do NOT change any duration, delay, or keyframe transform values in this plan.
- Do NOT change `--shadow-*`, color, or theme tokens.
- Do NOT add a JS animation library.
- Keep the tailwind `tw-animate-css` import as-is.

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm test && npm run build`.
- **Feel check**: open/close a dialog, a sheet, the calendar month pager, and the sidebar —
  timing and feel must be identical to before the refactor.
- **Done when**: `cubic-bezier(` appears only in the `:root` token block (and in
  `tailwindcss` internals), and reduced-motion still kills every animation.
