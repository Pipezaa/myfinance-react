# 004 — Respect reduced motion in the trend chart

- **Status**: DONE
- **Commit**: `22cdf74`
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 2 files, ~25 lines

## Problem

The Recharts trend chart always animates its bars, even when the OS asks for reduced motion. CSS `prefers-reduced-motion` rules cannot stop Recharts' JS animation.

```tsx
// src/components/charts/TrendChart.tsx:91-118 — current
<Bar
  dataKey="income"
  fill="var(--color-ios-green)"
  radius={[6, 6, 0, 0]}
  maxBarSize={36}
  isAnimationActive
  animationDuration={650}
  ...
/>
<Bar
  dataKey="expense"
  fill="var(--color-ios-red)"
  ...
  isAnimationActive
  animationDuration={650}
  ...
/>
```

`CountUp` already respects reduced motion; the chart should match it.

## Target

- Add a small reusable hook that tracks `(prefers-reduced-motion: reduce)`.
- Disable Recharts animation when reduced motion is requested.

```ts
// src/lib/usePrefersReducedMotion.ts (new)
import { useEffect, useState } from 'react'

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}
```

```tsx
// TrendChart.tsx — target
const reduceMotion = usePrefersReducedMotion()
// ...
<Bar
  ...
  isAnimationActive={!reduceMotion}
  animationDuration={reduceMotion ? 0 : 650}
/>
```

Apply to both `income` and `expense` bars. Do not remove the bar colors, radius, maxBarSize, or onClick.

## Repo conventions to follow

- `CountUp` reads `window.matchMedia('(prefers-reduced-motion: reduce)')` in an effect — mirror that behavior.
- `src/lib/` already contains small hooks/utilities; add the hook there.
- Keep `isAnimationActive` controlled by props; do not globally disable Recharts.

## Steps

1. Create `src/lib/usePrefersReducedMotion.ts` exactly as above.
2. Import it in `src/components/charts/TrendChart.tsx`.
3. Inside `TrendChart`, call `const reduceMotion = usePrefersReducedMotion()`.
4. Replace both `isAnimationActive` with `isAnimationActive={!reduceMotion}`.
5. Replace both `animationDuration={650}` with `animationDuration={reduceMotion ? 0 : 650}`.

## Boundaries

- Do NOT touch `DonutChart`, `WaterfallChart`, or CSS animations in this plan.
- Do NOT change chart data, sorting, colors, or click handlers.
- Do NOT add a third-party motion library.

## Verification

- **Mechanical**: `cd C:\myfinance-react && npx tsc -b && npm test && npm run build`.
- **Feel check**:
  - Normal OS setting: Dashboard trend bars animate in ~650ms.
  - Enable `Emulate CSS media feature prefers-reduced-motion: reduce` in DevTools (or OS setting): bars render immediately, no growth animation.
  - Toggle the preference while the page is open: the next chart render uses the new state.
- **Done when**: reduced motion makes both bar series non-animated, with identical final rendering.
