# 006 — Animate dashboard widget reordering instead of jumping

- **Status**: DONE
- **Commit**: `22cdf74`
- **Severity**: MEDIUM
- **Category**: Missed opportunity / spatial continuity
- **Estimated scope**: 2 files, ~70 lines

## Problem

The dashboard is a CSS grid rendered straight from `preferences.widgetOrder`. Reordering
(arrastar icon or ▲▼ in the customize sheet) re-renders instantly, so every card teleports
to its new slot. On desktop the jump spans several hundred pixels and the eye loses which
card moved. This is the one place in the app where motion carries real meaning
(what moved where), and it currently has none.

```tsx
// src/pages/Dashboard.tsx:1193-1211 — current, no transition
<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
  {data.preferences.widgetOrder
    .filter((key) => data.preferences.widgets[key] !== false)
    .map((key) => {
      const widget = widgetMap[key]
      if (!widget) return null
      return (
        <div
          key={key}
          className={cn('min-w-0 [&>div]:h-full', WIDGET_LAYOUT[key] ?? 'md:col-span-2 lg:col-span-12')}
        >
          {widget}
        </div>
      )
    })}
</div>
```

## Target

When widget order changes, cards glide to their new slots; everything else (charts, data)
does not re-animate. Use the View Transitions API with a hard fallback to the current
instant swap. Duration: `300ms`, `cubic-bezier(0.32, 0.72, 0, 1)`.

```tsx
// src/lib/viewTransition.ts (new)
type Apply = () => void

type DocumentWithTransition = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> }
}

/** Run a layout change inside a view transition when the browser supports it. */
export function withViewTransition(apply: Apply, enabled = true) {
  const doc = document as DocumentWithTransition
  if (!enabled || typeof doc.startViewTransition !== 'function') {
    apply()
    return
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    apply()
    return
  }
  doc.startViewTransition(() => {
    apply()
    // React 18+/19 flushes inside flushSync for the snapshot to be correct.
  })
}
```

Because React state updates are async, the callback must flush synchronously:

```tsx
import { flushSync } from 'react-dom'

const transitionTo = (apply: () => void) =>
  withViewTransition(() => flushSync(apply))
```

Store action wrappers need to be called inside that flush:

```tsx
// Dashboard.tsx — arrow buttons in the customize sheet
onClick={() => transitionTo(() => data.moveWidget(key, 'up'))}
onClick={() => transitionTo(() => data.moveWidget(key, 'down'))}

// Dashboard.tsx — drag settle (currently line ~1144)
transitionTo(() => data.moveWidgetTo(dragKey, dragOverKey))
```

Give each widget a stable transition name so the browser pairs old/new slots:

```tsx
<div
  key={key}
  style={{ viewTransitionName: `widget-${key}` }}
  className={cn('min-w-0 [&>div]:h-full', WIDGET_LAYOUT[key] ?? 'md:col-span-2 lg:col-span-12')}
>
```

Skip the transition on mobile (`< 768px`), where widgets stack in one column and the
change is a plain list reorder readers follow anyway:

```tsx
const canAnimateOrder = window.matchMedia('(min-width: 768px)').matches
```

## Repo conventions to follow

- Small browser-capability helpers live in `src/lib/` (see `usePrefersReducedMotion` in plan 004).
- The app never imports an animation library; use platform APIs and CSS only.
- `prefers-reduced-motion` must degrade to an instant swap, matching `CountUp`.
- Dashboard cards are plain `div`s; do not convert them to Radix primitives.

## Steps

1. Add `src/lib/viewTransition.ts` with the guarded `withViewTransition` helper (typed
   without `any`, tolerate browsers missing the API).
2. In `Dashboard.tsx`, import `flushSync` from `react-dom` and define
   `const transitionTo = (apply: () => void) => withViewTransition(() => flushSync(apply))`.
3. Add `style={{ viewTransitionName: ... }}` to the grid item wrapper (line ~1200), only
   when `canAnimateOrder` is true.
4. Wrap the three reorder call sites (arrow up, arrow down, drag settle) in `transitionTo`.
5. In `src/index.css`, set the shared duration for these transitions (no per-element rules):

```css
::view-transition-group(*) {
  animation-duration: 300ms;
  animation-timing-function: var(--ease-drawer, cubic-bezier(0.32, 0.72, 0, 1));
}
```

6. Confirm the customize sheet's own list styling still moves instantly (it is inside the
   sheet, not the grid) — that is expected and desirable.

## Boundaries

- Do NOT animate data changes (loading, month switch) — only order changes.
- Do NOT add `transition: all` to grid items; the transition is the browser snapshot.
- Do NOT enable on mobile single-column layout.
- Do NOT change `moveWidget` / `moveWidgetTo` logic in `src/lib/store.tsx`.
- If `startViewTransition` is unsupported, behaviour must be exactly today's instant swap.

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm test && npm run build`.
- **Feel check** (desktop 1440px):
  - Open ปรับแต่ง, press ▲ on a half-width widget: both affected cards slide, nothing
    else flickers.
  - Drag a widget with ≡ and release: cards settle into place over ~300ms, no snap.
  - Narrow to 390px: reorder is instant, no animation.
  - Enable reduced motion: reorder is instant everywhere.
  - Rapidly press ▲ five times: no jank, no stuck mid-transition cards.
- **Done when**: order changes animate on desktop, remain instant on mobile/reduced motion,
  and widget content (charts, numbers) does not re-run its entrance animation.
