# 002 — Fix mobile sheet exit easing

- **Status**: DONE
- **Commit**: `22cdf74`
- **Severity**: HIGH
- **Category**: Easing & duration
- **Estimated scope**: 1 file, 1 value

## Problem

The mobile dialog/bottom-sheet exit uses `ease-in`, which starts slow at the exact moment the user is watching the sheet leave. Exits should start fast and decelerate (`ease-out`).

```css
/* src/index.css:468 — current */
.ios-dialog-content[data-state="closed"] {
  animation: sheet-up-out 200ms ease-in;
}
```

```css
/* src/index.css:428 — current keyframes */
@keyframes sheet-up-out {
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: translateY(28px) scale(0.98); }
}
```

Entering uses 280ms `cubic-bezier(0.16,1,0.3,1)`; exits should be shorter than enter.

## Target

```css
/* target — exact */
.ios-dialog-content[data-state="closed"] {
  animation: sheet-up-out 180ms cubic-bezier(0.23, 1, 0.32, 1);
}
```

Leave `sheet-up-in` at its current 280ms curve.

## Repo conventions to follow

- Mobile sheet rules are grouped under `@media (max-width: 639px)` in `src/index.css`.
- Existing animation curves use inline `cubic-bezier(...)`; if plan 005 is executed first, use `var(--ease-out)` instead of the literal.

## Steps

1. In `src/index.css`, replace only the closed-state `animation` line:

```css
.ios-dialog-content[data-state="closed"] {
  animation: sheet-up-out 180ms cubic-bezier(0.23, 1, 0.32, 1);
}
```

2. Do not change `sheet-up-in`, `sheet-up-out` keyframes, or other dialog rules.

## Boundaries

- Do NOT change desktop dialog animations.
- Do NOT change sheet dimensions/position or markup.
- Do NOT change `prefers-reduced-motion` rules.

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm run build`.
- **Feel check** (390px viewport):
  - Open a transaction dialog then press `Esc`: dismissal starts immediately and settles ~180ms.
  - Compare with opening: close feels faster than open.
  - In DevTools → Animations at 10% playback: the exit should not hold still for the first half.
- **Done when**: closed state uses the target easing/duration and other sheet animation values are unchanged.
