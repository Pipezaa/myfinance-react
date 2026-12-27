# 003 — Replace `transition-all` on high-traffic surfaces

- **Status**: TODO
- **Commit**: `22cdf74`
- **Severity**: MEDIUM
- **Category**: Performance
- **Estimated scope**: 3 files, 4 class strings

## Problem

`transition-all` forces the browser to watch every animatable property, including layout/paint properties, on surfaces that are visible constantly.

```tsx
// src/components/layout/Sidebar.tsx:34 — current
'... backdrop-blur-xl transition-all duration-300 ...'

// src/components/layout/Sidebar.tsx:152 — current nav item
'relative flex items-center gap-3 rounded-ios px-3 py-2.5 text-sm transition-all'

// src/pages/CreditCards.tsx:233 — current progress fill
className={cn('h-full rounded-full transition-all', over ? 'bg-ios-red' : 'bg-white')}
style={{ width: `${Math.min(percent, 100)}%` }}

// src/pages/Settings.tsx:465 — current theme card
className={`group relative overflow-hidden rounded-ios border-2 text-left transition-all ${...}`}
```

The sidebar is persistent (desktop + mobile); the credit-card progress and theme cards change on every relevant render. `transition-all` can animate unintended properties and keeps work off the compositor.

## Target

Explicit properties only. Use the audit curve for UI feedback:

```tsx
// Sidebar aside — width/transform are the only changing properties
'... backdrop-blur-xl transition-[width,transform] duration-300 [transition-timing-function:cubic-bezier(0.32,0.72,0,1)] ...'

// Sidebar nav item — only colors change
'relative flex items-center gap-3 rounded-ios px-3 py-2.5 text-sm transition-colors duration-150'

// CreditCards progress — animate transform, not width
<div
  className={cn(
    'h-full origin-left rounded-full transition-[transform,background-color] duration-300 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]',
    over ? 'bg-ios-red' : 'bg-white'
  )}
  style={{ width: '100%', transform: `scaleX(${Math.min(percent, 100) / 100})` }}
/>

// Settings theme card
className={`group relative overflow-hidden rounded-ios border-2 text-left transition-[border-color,box-shadow,transform] duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] ${...}`}
```

## Repo conventions to follow

- Tailwind arbitrary properties are already used (`[animation-timing-function:...]`).
- If plan 005 is executed first, use `var(--ease-out)` / `var(--ease-drawer)` instead of the literal curves.
- The sidebar collapse changes layout width; that is a deliberate layout exception. Do not try to FLIP the whole app shell here.

## Steps

1. `src/components/layout/Sidebar.tsx:34` — replace `transition-all` with `transition-[width,transform]` and the drawer curve.
2. `src/components/layout/Sidebar.tsx:152` — replace `transition-all` with `transition-colors duration-150`.
3. `src/pages/CreditCards.tsx:233-234` — remove the width transition; set full width and `transform: scaleX(percent/100)`; add `origin-left`.
4. `src/pages/Settings.tsx:465` — replace `transition-all` with the explicit property list.

## Boundaries

- Do NOT change sidebar width values, breakpoints, or markup.
- Do NOT change the credit-card percentage calculation.
- Do NOT change theme card hover/border colors.
- If any line has drifted, STOP and report.

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm test && npm run build`.
- **Feel check**:
  - Collapse/expand sidebar: width changes smoothly; no unrelated flicker.
  - Hover nav items: color-only transition.
  - Change a credit-card month/filter so usage percent changes: the bar scales from the left with no layout shift in rows below.
  - Hover theme cards: border/shadow transitions only.
- **Done when**: `grep -R "transition-all" src` returns no matches in these files.
