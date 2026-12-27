# Animation Plans

Source commit: `22cdf74` · Repo: `C:\myfinance-react` · Audit: `improve-animations` (Emil Kowalski rules, `AUDIT.md`)

These plans are read-only specs. Do not modify source while planning. Execute one plan at a time and verify with the listed feel-check.

| # | Plan | Severity | Status |
|---|---|---|---|
| 005 | Consolidate motion easings into tokens | LOW | DONE (`--ease-*` / `--duration-*` in `src/index.css`) |
| 001 | Make the command palette open/close instant | HIGH | DONE (`instant` prop + `[data-instant]` rule) |
| 002 | Fix mobile sheet exit easing | HIGH | DONE (`180ms var(--ease-out)`) |
| 004 | Respect reduced motion in the trend chart | MEDIUM | DONE (`usePrefersReducedMotion`) |
| 003 | Replace `transition-all` on high-traffic surfaces | MEDIUM | DONE |
| 007 | Add press feedback to buttons and palette rows | LOW | DONE |
| 006 | Animate dashboard widget reordering instead of jumping | MEDIUM | DONE (`withViewTransition` + scoped root suppression) |

All seven plans are done. Notes on the final implementation:

- `src/lib/viewTransition.ts` is now shared by the theme crossfade and the widget reorder.
- Widget `view-transition-name`s are applied only while a reorder animates (state + `flushSync`),
  so the theme crossfade still captures the page as one snapshot.
- `html[data-vt-scope="widgets"]::view-transition-old(root)` suppresses the page crossfade
  (verified in Chrome: computed `animation-name: none`).
- A 900ms safety net clears the names/scopes if the transition never reports `finished`
  (background/throttled tabs).

Rationale: 005 added `--ease-out` / `--ease-enter` / `--ease-drawer`, so 002–004 and 007 can
reference tokens instead of literals. 001 and 002 (both HIGH) are done; 004 and 003 are
cleanups, 007 is a small win, and 006 (View Transitions) is the largest change and benefits
from the tokens already existing.

Each plan is self-contained: if 005 is skipped, use the literal curves printed inside that
plan's snippets.

Dependencies:

- 002 and 003 assume the mobile sheet rules in `src/index.css` (`@media (max-width: 639px)`)
  still look as described. If they drift, stop and re-audit.
- 006 assumes `Dashboard.tsx` still renders the grid with `key={key}` wrappers and that
  reorder goes through `data.moveWidget` / `data.moveWidgetTo`.
- 007 touches `src/components/ui/button.tsx` only; 003 must not have already rewritten that
  base class (it does not).

Out of scope for this batch (re-audit after these land):

- Page-level route transitions (adding a crossfade between routes is a product decision).
- Charts other than `TrendChart` (`DonutChart`/`WaterfallChart` already use CSS keyframes
  that respect reduced motion).
- Drag-and-drop for the customize sheet list itself (it already uses pointer drag with a
  CSS transform preview).
