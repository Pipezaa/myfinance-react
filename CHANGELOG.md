# Changelog

ประวัติการแก้ไขของ MyWealth (React PWA) — ใช้รูปแบบเดียวกับ [Keep a Changelog](https://keepachangelog.com/th/1.1.0/)

## วิธีอัปเดตเวอร์ชัน

1. แก้ `APP_VERSION` ใน `src/lib/version.ts`
2. แก้ `version` ใน `package.json` ให้ตรงกัน
3. เพิ่มรายการใหม่ในไฟล์นี้ (วันที่ + Added / Changed / Fixed)
4. แสดงเวอร์ชันใน Sidebar และ Settings อ่านจาก `APP_VERSION` อัตโนมัติ

---

## [2.16.0] - 2027-01-02

### Added — Phase C: dark summary card + hero split layouts

- **Dashboard “เงินในบัญชี” widget** (`BankSummaryCard`): Kinlo-style dark ocean-slate card with big total cash, segmented bar of positive cash/bank accounts, top-3 account rows, two mini action tiles (บัตรเครดิตคงค้าง / หนี้สินคงเหลือ) and “จัดการบัญชี” link. Added to default widget order/settings/demo data; Dashboard grid is now a **hero split**: net-worth hero (8 cols) + bank card (4 cols) on desktop, stacked on mobile; widget is reorderable/toggleable in customize sheet.
- **Investments hero split**: replaced the 4 identical top KPI cards with a dark gradient portfolio summary card (total value, P/L badge, allocation segment bar by asset with % legend, footer summary line, filter clear action) on the left (7 cols) + 2×2 compact KPI tiles (จำนวนสินทรัพย์, ต้นทุนรวม, กำไร/ขาดทุน, ปันผล TTM) on the right (5 cols). Still fully scoped by the type filter.

### Planned phases complete
- Phase A (2.14.0): Tide Glass theme, wash, greeting, sidebar badges, glass fallbacks.
- Phase B (2.15.0): stagger, hover lift, hero sheen, milestone stepper, chart glow.
- Phase C (2.16.0): dark bank/portfolio cards + hero split.

---

## [2.15.0] - 2027-01-02

### Added — Phase B: motion pack (stagger, lift, stepper, chart glow)

- **Staggered grid entrance** (`.stagger-grid` + `rise-in` keyframes, backwards fill so hover transforms still work): first 8 children rise+fade in 45ms apart. Applied to the Dashboard widget grid, Investments KPI row and chart cards.
- **Subtle hover lift** (`.hover-lift`, pointer-fine only): translateY(-2px) + theme shadow on Dashboard widgets, Investments chart cards and holding cards.
- **Hero sheen sweep**: a soft diagonal light sweep across the Dashboard hero once on load (respects reduced motion).
- **MilestoneStepper** (`src/components/common/MilestoneStepper.tsx`): animated check/active/upcoming milestone timeline with connector fill:
  - **Liability Payoff → "เส้นทางปลดหนี้"**: เริ่มต้น → 25% → 50% → 75% → ปลดหนี้ พร้อมยอดเงินต้น/คงเหลือ;
  - **Reports → Budget Burn-down**: compact 25% / 50% / 80% / 100% usage milestones.
- **Chart glow**: soft drop-shadow on line curves (stronger cyan glow in Tide Glass) + glow on active dots.
- All motion disabled under `prefers-reduced-motion`.

### Next
- Phase C: dark portfolio/bank summary card + hero split layout.

---

## [2.14.1] - 2027-01-02

### Fixed

- **Swipe row actions showing through translucent cards**: the mobile transaction SwipeRow foreground used `bg-ios-card` alone; in themes where the card token is translucent/glass, the hidden edit/delete buttons behind peeked through. Added `.swipe-row-surface` which composites the translucent card colour over an opaque `--color-ios-bg-primary` base (works across all light/dark/glass themes).

---

## [2.14.0] - 2027-01-02

### Added — Phase A: Tide Glass theme + glass/wash polish

- **New 19th visual theme "Tide Glass"** (`tide`, dark group): ocean-slate architectural glass inspired by the Kite Console reference — deep slate-navy background with cyan/teal primary `#2bb8d0`, cyan/teal glow + warm ember radial wash, frosted card tokens (`rgba(17,31,47,.76)` + 22px blur/saturate), layered cyan-glow shadows and matching hero title/action/orb tokens, semantic green/coral/orange.
- **Dual-tone wash layer** on `.app-backdrop::after`: subtle blue + orange radial gradients driven by `--theme-wash-a/b` with sensible per-theme fallbacks (Tide overrides both), adding depth without flattening photo themes.
- **Dashboard greeting header**: time-of-day greeting with the user's first name + Thai weekday/date line above the period controls.
- **Sidebar count badges**: active credit cards / investment assets / active liabilities counts shown as compact pills next to nav labels (hidden on collapsed rail; active item badge tinted with the accent).
- **Glass accessibility fallbacks**: `@supports not (backdrop-filter)` and `@media (prefers-reduced-transparency: reduce)` render cards, dialogs, popovers, sticky header, sidebar and bottom bar as opaque layered surfaces (verified computed `backdrop-filter: none` under reduced-transparency emulation).

### Next phases (planned)
- Phase B: staggered card entrance, hover lift/sheen, payoff/budget stepper, chart glow.
- Phase C: dark portfolio/bank summary card + hero split layout.

---

## [2.13.4] - 2027-01-02

### Changed — balanced custom date-range layout

- `CustomDateRangeFields` now uses an even 3-column grid (`minmax(0,1fr) auto minmax(0,1fr)`) with an arrow between the two fields: both date boxes share the available width equally with no trailing empty space or overlap, and stay auto-width compact (`sm:w-40`) on larger screens.
- `DateInput` displays the original short locale format (e.g. "1 Jan 2027") again while keeping the fixed clickable picker (`showPicker()`) from 2.13.3.

---

## [2.13.3] - 2027-01-02

### Fixed

- **DateInput picker now opens on click/tap**: the invisible native input had `appearance: none` and opacity 0, so browsers did not open the date picker when clicking the field. `DateInput` now calls `input.showPicker()` from the field's click handler (with focus fallback), removes `appearance: none`, and supports Enter/Space from keyboard. Verified with a real click in headless Chrome: `showPicker()` called once, input focused, no errors.

---

## [2.13.2] - 2027-01-02

### Fixed / Changed

- **Mobile credit-card clipping**: the mobile media query's `aspect-ratio: auto` was being overridden by the base `.credit-card-face { aspect-ratio: 1.586/1 }` rule (same specificity, later in the stylesheet), so the card height stayed locked and content clipped on real phones. Added `aspect-ratio: auto !important; height: auto !important` (and `min-height` keeps a sensible minimum) on `≤767px` / coarse pointers — verified 393px viewport: face grows to fit the bottom tiles with full content visible.
- **Compact date fields everywhere**: new shared `DateInput` renders a consistent short numeric label (`DD/MM/YYYY` or `DD/MM/YYYY HH:mm`) with a calendar icon, while a transparent native `date` / `datetime-local` input overlaid on top still opens the OS picker on tap/click. Replaced all native date inputs: custom date-range filter (Dashboard/Reports/Transactions), transaction dialog date, credit-card & liability payment dates, new loan start date, investment trade date, asset value date, balance-sheet as-of date.

---

## [2.13.1] - 2027-01-01

### Changed

- Background-history gallery delete button is now **always visible** (a small dark glass trash button at the top-right corner of every thumbnail; hover turns red) instead of only appearing on hover.

---

## [2.13.0] - 2027-01-01

### Added — custom background history (upload list, select, delete)

- **Server (Code.gs)**: `saveSettings` now maintains `custom_background_urls` (JSON array of `{url, name, uploadedAt}`) in Apps Script UserProperties alongside active `custom_background_url`:
  - upload → Drive upload + prepend to history + set active;
  - `custom_background_select` → switch active to an existing history entry;
  - `custom_background_delete` → remove from list, clear active if it was selected, and move the Drive file to trash via `deleteFileFromDrive`;
  - selecting a predefined theme clears only the active URL (history is kept);
  - `getSettings` seeds history with the legacy active URL once for migration.
- **Client**: `Preferences.customBackgroundUrls` parsed from server settings; `backend.selectCustomBackground` / `deleteCustomBackground`; Settings → หน้าตา → รูปพื้นหลังของฉัน shows a gallery of all uploaded backgrounds (thumbnail, filename, truncated Drive URL, "ใช้อยู่" badge). Click a thumbnail to select it; trash button opens a confirm dialog and removes it from history + Drive trash. Demo mode keeps the same gallery in localStorage.
- First-time uploads keep the same flow, so existing backgrounds migrate automatically on next settings load.

---

## [2.12.7] - 2027-01-01

### Fixed — Investments type filter now scopes all KPIs, charts and history

- Selecting a type via the allocation donut (`typeFilter`) now filters: the 4 summary KPIs (already), the new **Investment Performance card** (unrealised/realised/dividends/concentration computed from filtered holdings), **Portfolio Scatter** (bubbles + weights), **Portfolio Growth** stacked areas + legend (only selected-type assets), **Dividend Timeline** (only dividends of selected-type assets when filtered), and the **investment transaction history** (scoped rows, header shows "กรองเฉพาะ <type>" and pagination counts update).

---

## [2.12.6] - 2027-01-01

### Changed — compact Investments layout

- **"สัดส่วนตามสินทรัพย์" card redesigned**: added a segmented allocation bar across the top, compact single-line rows (color dot, avatar, name, % share with inline P/L, value), and only the top 5 holdings shown by default with a "ดูสินทรัพย์ทั้งหมด (N) / ย่อลง" toggle — the right column now matches the card-stack height instead of stretching the page.
- **Investment transaction history paginated**: renamed to "ประวัติรายการลงทุน" and shows 8 transactions by default; footer shows remaining count with "แสดงเพิ่มอีก N รายการ" (+20 each click) and "ย่อกลับ", resetting to 8 rows. Header displays "แสดง X จาก N รายการ".

---

## [2.12.5] - 2027-01-01

### Fixed

- **Chart legend clicks now hit the buttons**: Recharts' chart SVG was painted above the absolutely positioned legend wrapper, so real pointer clicks landed on the SVG (JS `.click()` in tests had masked this). Added `z-index: 12` + `pointer-events: auto` on `.recharts-legend-wrapper` and `z-index: 13` on legend buttons. Verified with real CDP mouse events: clicking "รายรับ" changes `aria-pressed` to `false` and hides the income bar; clicking again restores it.

---

## [2.12.4] - 2027-01-01

### Added — clickable chart legends (filter series on/off)

- Shared `LegendFilter` helpers (`useSeriesVisibility`, `ClickableLegend`) render an accessible legend (`button` with `aria-pressed`, colored swatch/dashed line, strike-through + dimmed when hidden; hover highlight).
- Clicking a legend item hides/shows that series in the chart and Recharts recalculates the Y-axis; click again to restore. Legend items stay visible even when the series is hidden so it can always be toggled back.
- Added to: **TrendChart** (รายรับ / รายจ่าย / สุทธิ), **CategoryStackedBars** (top categories + อื่น ๆ), **PortfolioGrowthChart** (each asset + อื่น ๆ), **DivergingCashFlowChart** (รายรับ / รายจ่าย / สุทธิ), **CashFlowForecast** (คาดการณ์ / ช่วงคาดการณ์ ±), **LiabilityPayoff** (แผนปกติ / แผนโปะ).
- Verified in browser: hiding รายรับ leaves only the expense bar; clicking again restores both; stacked category bars drop from 36→30 rects when one category is hidden.

---

## [2.12.3] - 2027-01-01

### Improved — net-worth chart clarity & calculation audit

- Audited the 12-month Net Worth Composition calculation: each point uses `balanceSheet(state, monthEnd)` where assets = active cash/bank accounts (`initialBalance + transactions ≤ date`) + active investment asset values, liabilities = credit-card used + remaining loan balance (with future payments added back), and equity = assets − liabilities. The chart's stacked totals and equity line agree in every month (verified against the balance sheet formula).
- **Current-month snapshot is now clamped to today** (not end-of-month) so future-dated rows are not counted early.
- **Equity line now uses its own auto-scaled right axis**, so net-worth movement stays visible even when cash/investment totals are large (previously the line looked flat on a multi-million baht shared scale). Subtitle explains the right-axis scaling.
- Added a summary line under the chart: start → end net worth with Baht and % change, plus a note that figures are month-end snapshots (current month to today). If the line is flat after a month, it means no transactions/payments affected the accounts in that period — the values are real, not a calculation error.
- Added unit test for `periodRange('lastMonth' | 'lastYear')` (81 tests passing).

---

## [2.12.2] - 2027-01-01

### Fixed / Added

- **Mobile credit-card height**: on phones (`≤767px` / coarse pointer) the card face no longer locks to the ISO 1.586:1 aspect ratio — `aspect-ratio: auto` with `min-height` lets content grow so the bottom rows are never clipped at larger system font sizes; fixed the grid track (`grid-template-columns: minmax(0, 1fr)`) so the card fits the viewport width instead of overflowing.
- **Reports period selector**: added **เดือนที่แล้ว (lastMonth)** and **ปีที่แล้ว (lastYear)** options (also available in Transactions period filter); `periodRange()` handles both ranges.
- **Dark-mode tooltip text on all charts (incl. Portfolio Scatter)**: force `.recharts-tooltip-item` and its name/value/unit elements to `--color-ios-label-primary` with `!important`, so black text no longer appears on dark tooltips.

---

## [2.12.1] - 2027-01-01

### Fixed / Improved

- **Chart tooltips readable on every chart**: global `.recharts-default-tooltip` styling now uses a solid theme background (`--color-ios-bg-primary`), border, 14px radius, shadow and `z-index: 40` on the tooltip wrapper so it always sits above bars/areas; default bright grey hover band replaced with a soft accent cursor tint (`--color-ios-blue` 7%).
- **TrendChart line/net mismatch**: `TrendChart` now uses Recharts `ComposedChart` (proper container for Bar + Line) instead of mixing a Line inside a `BarChart`, fixing the dashed net line plotting incorrectly / flattening on longer ranges.
- **Reports tables show master/category images**: income & expense report rows render `CategoryAvatar` (master image or icon/emoji fallback) before the category name.
- **Treemap master images**: expense treemap cells show the category/payee master image (rounded glass chip) when available.
- **Treemap by payee dimension**: new toggle "ตามหมวด / ตามผู้รับเงิน" in Reports → Expense; clicking a payee block drills down by payeeId (unknown payees disabled).

---

## [2.12.0] - 2027-01-01

### Added — analytics & reports expansion (Sankey, net worth, insights, portfolio & payoff tools)

- **Sankey เงินไหลไปไหน** in Reports → Overview: custom SVG two-column flow from income sources → spending categories + savings (top categories grouped, balances with "ใช้เงินออมเดิม" when spending exceeds income).
- **Net Worth Composition** in Reports → Balance Sheet: 12-month stacked area of cash + investments vs liabilities below zero, with net-worth line.
- **Diverging Cash Flow** in Reports → Cash Flow: monthly bars above/below zero + net line, plus free-cash chips (cash, 30-day committed bills, free cash after commitments).
- **Expense Treemap** in Reports → Expense: slice-and-dice treemap with drilldown on click.
- **Category Stacked Bars** in Reports → Trend: 6-month stacked spending by top categories + other.
- **Budget Burn-down** in Reports → Budgets: cumulative actual vs ideal pace line with over-pace colouring and overspend chips.
- **Spending Heatmap** (weekday × top categories) + **Recurring Transactions detector** (same payee/note+amount in ≥2 of last 6 months) in Reports → Calendar.
- **Monthly Money Report** new Reports tab "สรุปรายเดือน": financial health score/grade (savings, budget adherence, credit utilisation, cash buffer), monthly summary, biggest category changes vs previous month, due bills/timelines, near-limit/over budgets, recurring items.
- **Yearly Slope Chart** in Yearly Comparison: category spend previous year → selected year with collision-spaced labels.
- **Forecast Cone** on Cash Flow Forecast: shaded low–high band (stacked Area) replacing separate high/low lines, legend updated to "ช่วงคาดการณ์ (±)".
- **Investments additions**: performance summary card (unrealised, realised P/L from sells, TTM dividends, top-holding concentration), **Portfolio Scatter** bubble map (weight % vs gain % vs value, click opens price chart), **Portfolio Growth** stacked area (8 months by asset), and **Dividend Timeline** (12 monthly bars + recent dividends).
- **Credit card utilisation & due timeline** panel on Credit Cards: per-card utilisation bars coloured by risk + due date countdown sorted by due date.
- **Debt strategy comparison** on Liability Payoff: Avalanche vs Snowball across all active liabilities with extra monthly payment (new `simulateDebtStrategy` in liabilityMath + test).

---

## [2.11.4] - 2027-01-01

### Fixed

- **Masters tabs background**: inactive `TabsTrigger` pills in จัดการข้อมูล now have a soft `bg-ios-bg-secondary` / dark `bg-gray-900` fill (active tab keeps the blue sliding indicator).
- **Auto budget plan calculation**: `autoPlanBudgets` now averages the **three complete months before the current month** (e.g. Oct–Dec 2026 for Jan 2027) instead of including the near-empty current month, skips categories with no spending in that window, and uses the rounded average (no arbitrary 500 floor / 0.9 factor). Toast shows the averaged month range and category count.
- **Auto budget plan saving**: only new or changed current-period budgets are sent to `saveBudget` (previously every budget in every period was saved sequentially, producing a long RPC chain where one failure reverted the optimistic state). New/changed budgets persist to the Budgets sheet and refresh cleanly.
- **Investments "ดูประวัติซื้อขาย" button**: fixed label colour to dark slate on the white pill so it stays readable in dark mode.

---

## [2.11.3] - 2026-12-31

### Fixed

- **Reports → Cash Flow outflow total colour**: the "รวม" amount for กระแสเงินสดจ่าย (operating outflows) was coloured green because its total is stored as a positive number. Section totals now use the section direction (`direction: 'outflow'` → red), while signed sections still colour by sign.

---

## [2.11.2] - 2026-12-31

### Changed / Fixed

- **Single photo card matches the new photo deck**: transparent frame, rounded image with soft shadow, deterministic slight tilt/offset, same `1 รูป` badge & zoom hint; removed the blurred glow backdrop.
- **Mobile credit-card flip overlap fixed**: on touch/small screens the 3D `preserve-3d` / `backface-visibility` was flattened by mobile Safari, showing front and back at once. On `(max-width: 767px)` or coarse pointers the card now swaps faces with a quick fade (hidden face `display: none`, no 180° rotation) so the back is upright and never overlaps the front.
- **Investment holdings as a Card Stack**: "สินทรัพย์ในพอร์ต" now defaults to a swipeable wallet-style stack of gradient holding cards (asset avatar, NAV value, gain badge, units/avg cost/price/yield tiles, ดูประวัติซื้อขาย + แก้ไข actions) with arrows/dots; a header toggle switches back to the sortable table view.

---

## [2.11.1] - 2026-12-31

### Changed / Fixed

- **Photo deck redesign**: outer frame is now transparent (no background box or border); each photo is a rounded print (`border-radius`, soft drop shadow) with a deterministic slight random tilt (±2.6°) and tiny vertical offset so stacked photos look like scattered overlapping snapshots. The `1 / 2` badge and "แตะเพื่อดูเต็มจอ" hint only render on the front card, so peeks stay clean.
- **Mobile lightbox swipe fixed**: removed native `pointerdown` / `touchstart` stopPropagation listeners on the lightbox root — they ran before React's portal listeners and swallowed all pointer events, so touch swipe (and pinch/pan) never fired. Swipe left/right, pinch-zoom and pan now work on touch; the underlying transaction dialog stays open behind the lightbox.

---

## [2.11.0] - 2026-12-31

### Added — phase 2 polish (groups, charts, insights, skeleton, empty state, accent)

- **Transactions grouped by day (mobile)**: sticky date header with weekday + daily income/expense totals; grouping follows the current sort.
- **KPI sparklines + Insight card (Dashboard)**: each KPI card (รายรับ / รายจ่าย / คงเหลือ / ออม) shows a lightweight theme-coloured sparkline driven by the existing trend series; an insight strip highlights the top spending category and its share of period expenses.
- **TrendChart upgrades**: gradient-filled bars (green/red) plus a dashed blue net-flow line (สุทธิ) with legend/tooltip support.
- **DonutChart hover**: slices spring-scale on hover (`donut-arc`, cubic-bezier overshoot) with smoother stroke/opacity transitions; disabled under reduced motion.
- **Hero mesh gradient**: soft animated mesh overlay inside the dashboard hero (transform/opacity only, respects reduced motion).
- **Dashboard-shaped skeleton**: lazy route fallback for `/dashboard` now mirrors the real layout (hero, quick tiles, KPI row, two widgets) instead of a generic list skeleton.
- **Illustrated empty state**: new `EmptyState` SVG wallet illustration used in the mobile transaction list when filters match nothing.
- **Custom accent colour per theme**: Settings → หน้าตา → สีเน้น (Accent) with 6 presets + native colour picker + reset; persists in localStorage and overrides `--color-ios-blue/indigo/purple` via `color-mix`.
- **Recent themes**: ThemeProvider remembers the last 4 visual themes and Settings shows a "ใช้ล่าสุด" row above favourites.

---

## [2.10.3] - 2026-12-31

### Performance — faster return to Dashboard

- **Below-the-fold dashboard widgets now mount lazily** (`DeferMount` + `IntersectionObserver`, 700px root margin, placeholder heights to avoid layout jumps). The first three visible widgets (hero, quick menu, stats) still render immediately; budget, charts (Recharts), waterfall chart, calendar heatmap, recent list and credit-card cards only mount when scrolled near the viewport. Measured on the demo data: returning to Dashboard on a 4×-throttled phone dropped from **~1.27s / 560ms longest task to ~0.54s / 107ms**, desktop ready time ~88ms with zero long tasks.
- **Icon-only bottom-nav fan backdrop** now only renders while the fan is open; previously a full-screen `backdrop-blur` layer stayed mounted at opacity 0 on every mobile page.
- Removed the leftover unused `Sparkline.tsx` file from the earlier sparkline experiment.

---

## [2.10.2] - 2026-12-31

### Fixed

- **Editing a transaction no longer resets its account to the first account (cash).** In `TransactionDialog`, the "fill late-arriving accounts" effect read the stale `accountId`/`toAccountId` closure from before the edit-seeding state update, and queued `setAccountId(activeAccounts[0].id)` after the seeded card/bank id — so the first save after opening the editor always switched a credit-card (or other) transaction to cash. Both fallbacks now use functional updates (`setX(current => current || fallback)`), so seeded values always win. Verified by editing a credit-card bill payment (`บัญชีเงินเดือน กสิกรไทย → บัตรเครดิต TMB`) and saving: account stays unchanged.

### Removed

- **Hero 30-day net-worth sparkline removed** from the dashboard per feedback about back-navigation lag; the `Sparkline` component, `netWorthTrend` helper, related CSS and test were removed. Dashboard navigation is back to the pre-sparkline flow.

---

## [2.10.1] - 2026-12-31

### Fixed

- **Dropdown options were clipped to one row**: `SelectContent` viewport had `h-[var(--radix-select-trigger-height)]`, so selects like "ชำระจากบัญชี / บัญชี" only showed the first option (เงินสด) and the rest were unreachable. Removed the height restriction so all options render (Radix Select now grows to content and scrolls when tall).
- **Dashboard back-navigation lag**: the hero sparkline was calling the full `balanceSheet` 30 times on mount (creating Sets and re-parsing dates per account per day). Added a fast `netWorthTrend()` analytics helper that parses dates once and sweeps balances/asset values/liabilities; the last point is verified against `balanceSheet().equity` in tests.
- **Credit card could not flip back**: the hidden front face still intercepted pointer events over the back face. Both faces now toggle `pointer-events: none` + `inert`/`aria-hidden` depending on which side is visible, so the "พลิกกลับด้านหน้า" button works reliably.

---

## [2.10.0] - 2026-12-31

### Added — credit-card realism pack, live theme preview, fan quick-add, image zoom & theme ambience

- **Credit-card realism pack** (`CreditCardFace`): EMV-style gold chip, contactless icon, masked card number (`•••• •••• •••• 5827`, stable per-card), subtle pointer tilt with moving glare/foil sheen (Luxury gold, Neon holo), and a one-tap 3D flip to a card back showing limit, usage, statement date, due date and outstanding balance.
- **Hero 30-day net-worth sparkline** in the dashboard hero (compact, theme-aware `currentColor`, animated draw; hidden on the smallest screens).
- **Settings → Appearance**: live mini-dashboard preview rendered with the active theme's real tokens, favourite-theme stars (stored locally, favourites row shown first), and a toggle for per-theme ambient effects.
- **Bottom-nav quick-add fan**: the centre + button now opens a fan of รายรับ / รายจ่าย / โอนเงิน / ลงทุน actions with staggered enter, backdrop dismiss, Escape, and rotate-to-× morph.
- **Theme ambience** (Sakura petals, Ocean bubbles, Sky clouds, Forest leaves, Matrix data streaks, Neon motes) — CSS transform/opacity only, off under `prefers-reduced-motion`, toggleable in Settings.
- **Lightbox zoom**: double-click / double-tap to zoom around the tapped point, pinch-to-zoom with two fingers, drag to pan while zoomed, plus a toolbar zoom button (works for single and multi-image galleries).
- **Transaction list mini receipt strip**: up to 3 attachment thumbnails inline on mobile rows (desktop keeps the paperclip count).
- **Sticky header compacts** its height and title size on scroll with a soft shadow.

---

## [2.9.3] - 2026-12-31

### Improved — credit-card proportion face + master-image watermark

- **Credit card face now uses real credit-card proportions** (`aspect-ratio: 1.586 / 1`, ISO/IEC 7810 ID-1) inside the Card Stack and grid, capped to a 480px-wide wallet card; hero content was compacted (balance + due date, usage bar, outstanding/unbilled tiles) so it fits both 460×290 desktop and 364×230 mobile without overflow.
- **Master image as subtle background watermark**: `card.image` is now rendered as a faint right-aligned watermark (`.credit-card-watermark`, 18% opacity, gradient mask fading left, object-contain) blended over the configured gradient colour.
- **Master image badge is now a rectangle, not a circle**: the top-right mark uses a small card-shaped `h-8 w-12 sm:h-9 sm:w-14 rounded-[9px]` plate (with `object-contain` + faint glass plate when an image exists) instead of the old 36×36 `rounded-xl` square that visually rounded into a circle. Liabilities hero badge updated to the same rectangular proportions (`h-10 w-14 rounded-[10px]`).

---

## [2.9.2] - 2026-12-31

### Improved — single-image attachment preview

- Attachments with exactly **1 image** no longer fall back to the old small cropped thumbnail: they now use **`SinglePhotoCard`** — full-width framed photo (dark neutral surface, theme border/shadow, rounded `--radius-ios-lg`), a **blurred ambient copy of the photo** as backdrop, the image shown uncropped (`object-contain`) with a soft drop shadow, a `1 รูป` badge and a “แตะเพื่อดูเต็มจอ” zoom hint. Tapping opens the fullscreen lightbox.
- Non-image attachments (PDF etc.) still show as file rows below the photo; multiple images keep the stacked Photo Deck.

---

## [2.9.1] - 2026-12-31

### Added — Photo Deck, stacked lightbox, Liabilities card stack

- **Photo Deck in Transaction Detail**: transaction attachments with 2+ images now render as a **stacked photo deck** (`PhotoDeck`, built on `CardStack`) — front photo + peeking cards behind, counter badge (`1 / 4`), zoom hint, arrows, dots and swipe. Tapping the front photo opens the fullscreen lightbox at that exact image index. Non-image attachments (PDF etc.) stay as file rows; single-image attachments keep the regular thumbnail.
- **Stacked swipe Lightbox**: fullscreen viewer now follows your finger (horizontal drag with slight rotate/scale), shows previous/next images peeking behind the active photo, slides in from the correct side (`slide-next` / `slide-prev`), adds dot indicators, and keeps keyboard arrows / ESC / caption / counter.
- **Liabilities Card Stack**: active debts now use the wallet-style **Card Stack** (with toggle between stack and full list) matching Credit Cards; CountUp added to the summary chips.
- **LiabilityDueCard mini stack**: dashboard "หนี้ถึงกำหนด" widget gets the layered mini-card stack (purple variant) alongside the CountUp total.
- Moved `CardStack` to `src/components/common/` so Credit Cards, Liabilities and Photo Deck share one component.
- Fixed lightbox backdrop under Clay/Neumorph themes: floating-panel `[role="dialog"]` rules were painting the lightbox with the theme card colour/white sheen; lightbox now opts out via `data-lightbox`, so it stays dark (`bg-black/90`).

---

## [2.9.0] - 2026-12-31

### Added — Motion polish + Investments/Charts fixes

- **Credit card stack**: Credit Cards page now shows a wallet-style **Card Stack** (2 cards peeking behind, swipe left/right, arrow buttons, dots, keyboard-accessible, aria-live label) with a toggle to the old grid ("แสดงทั้งหมด"). Includes a **shared-element View Transition** from the front card → the detail dialog hero.
- **Mini card stack** in the dashboard "บัตรครบกำหนด" widget (layered card faces + CountUp total).
- **Swipe actions on mobile transaction rows** (`SwipeRow`): swipe left to reveal Edit / Delete with rubber-band and snap; tapping the open row closes it. Row hover/click unchanged.
- **Drag-to-dismiss bottom sheets**: real drag handle on bottom sheets, rubber-band drag, velocity threshold, 180ms slide-out; used by the mobile "เพิ่มเติม" menu.
- **Validation feedback**: Save buttons in the transaction dialog stay tappable and show an inline slide-in error + amount-box shake (Web Animations API) instead of being silently disabled.
- **Row flash**: transactions that were just created/edited/synced flash a themed highlight for 1.4s.
- **Tactile controls**: checkbox check-pop, switch thumb squish, button/chevron hover nudges, bottom-nav icon bounce, theme press-scale tokens (Clay squish, Neumorph press, Minimal crisp).
- **CountUp** extended to Credit Cards summary chips + usage line, credit/liability due totals, safe-to-spend card and CashFlow Forecast KPIs; Investment KPIs now follow the active type filter.
- **Progress on view**: `Progress` bars and `ProgressRing` animate from zero when scrolled into view (IntersectionObserver), respecting reduced motion.
- **Charts**: donut center pop on hover, staggered TrendChart bars, line draw defaults; chart shadows moved to the **SVG root** (`.ios-donut-svg` / `.recharts-surface`) so **iOS Safari / mobile now shows the themed chart shadows** (CSS filters on inner SVG groups were ignored on iOS).
- **Theme ambient motion**: hero orbs float slowly (light + dark), Luxury hero gets a one-shot gold shimmer sweep, Matrix/Neon hero badge pulses softly; all disabled under `prefers-reduced-motion`.

### Fixed

- **Investments filtered KPI**: when filtering by asset type (donut slice), the 4 KPI cards now show totals of the filtered holdings (value, cost, unrealized P/L, TTM dividends + yield); donut center shows the filtered total with a "รวม <type>" label. The donut still lists all types so you can switch filters.

---

## [2.8.11] - 2026-12-30

### Added — hero card details per theme

- The dashboard hero card now carries semantic classes for everything inside it: `hero-orb-1/2` (decorative blobs), `hero-change` (flow delta pill), `hero-chip` (เงินสด / ลงทุน / บัตร), `hero-icon` (wallet badge), `hero-stat` (รายรับ / รายจ่าย / ออม), `hero-action-primary` (เพิ่มรายการ) and `hero-action-secondary` (ดูรายการ).
- New hero token set (`--hero-tile-*`, `--hero-action-*`, `--hero-change-border`, `--hero-orb-*`) with defaults and per-theme overrides for all 18 visual themes:
  - **Neumorph**: inset soft-UI tiles/chips, no border/blur, white raised primary + pressed secondary.
  - **Clay**: puffy translucent clay beads (white rim + inner shade + drop), rounded 18px tiles, clay-pad buttons.
  - **Matrix**: dark terminal panels with green hairline + glow, neon green primary with dark ink, green ghost secondary, green orbs.
  - **Luxury**: dark glass tiles with gold hairline, gold primary button + gold glow, gold orbs.
  - **Neon**: dark magenta-bordered panels with glow, fuchsia primary and neon secondary.
  - **Cosmic / Midnight / Aurora**: violet/cyan hairline glass tiles, tinted primary buttons and glow, themed orbs.
  - **Minimal**: flat dark outline tiles, no blur/shadow, square-ish 10px radius, pure white/ink primary, transparent outlined secondary, orbs removed.
  - **Ocean / Sakura / Sky / Forest / Sand / Vintage / Pastel / Wood / iOS**: tinted glass tiles with per-theme border/ring/shadow, themed primary text/button colour, matching orbs (Timber gets warm carved shadows and a cream button).
- Hover/active states for chips and actions are driven by the same tokens, so they stay consistent per theme.

---

## [2.8.10] - 2026-12-30

### Added — themed depth inside charts

- New per-theme chart shadow tokens **`--chart-shadow`** (SVG `drop-shadow`) and **`--chart-bar-shadow`** (HTML bar `box-shadow`) applied to marks inside charts:
  - Donut rings (`.ios-donut-arcs`), Recharts bars/lines/areas/pie sectors (`.ios-chart` wrappers on Trend / Forecast / Payoff / Asset price / Liability detail charts), and the waterfall chart's bars (`.waterfall-bar`).
  - **Neumorph**: dual soft-UI pair (dark bottom-right + white top-left) so rings and bars look embossed like the cards.
  - **Clay**: puffy indigo-tinted drop (`drop-shadow(0 5px 6px rgba(98,106,170,.35))`) and a clay bar of inset highlight/shade — chart marks look like clay pieces.
  - **Luxury / Matrix / Neon / Cosmic / Aurora / Midnight / Pastel / Sand / Ocean / Sakura / Sky / Forest / Vintage** (light + dark): hue-tinted drop shadows; dark variants add a soft accent glow (matrix green, neon magenta, luxury gold, cosmic/ midnight violet, aurora cyan, etc.).
  - **Minimal**: crisp neutral shadow; **Wood**: deep carved shadow; **iOS**: clean neutral depth.
- Chart colours that were hardcoded iOS hex values (#34c759, #ff9f0a, #007aff, #af52de in the liability detail chart and asset price chart) now use theme tokens (`var(--color-ios-green/orange/blue/purple)`).

---

## [2.8.9] - 2026-12-30

### Fixed — Clay coloured cards (hero/gradient cards)

- **Hero / gradient cards no longer get the white clay highlight ring**: in Clay, `.hero-surface` (dashboard hero, credit-card cards, liability cards, login glass card) used `--shadow-ios-lg`, whose large white inset highlight is only right for white cards — on coloured gradients it produced a hazy white frame.
  - The card rim, inner bottom shade and outer drop are now derived from the theme accent with `color-mix()`: crisp tinted 1px top rim, deep tinted inner shade, layered tinted drop — so coloured cards read as solid glossy clay instead of washed-out white haze (light + dark variants).
- **Clay pads** (`--clay-pad` / `--clay-pad-sm`) switched their inner bottom shade from purple-tinted to neutral dark ink so green/red/amber/blue buttons and tiles shade naturally.

---

## [2.8.8] - 2026-12-30

### Fixed — Neumorph light-mode floating shadows

- Dialogs, sheets, popovers, menus and select panels in **Neumorph light mode** now use a crisp, layered **neutral-dark drop shadow** (1px contact + tight mid + deep ambient + subtle 1px inner top highlight) instead of the soft blue-grey/white dual neumorph pair, which looked hazy over the dimmed backdrop.
- Dark mode keeps the original soft raised pair; cards (`.ios-card`) and tooltips are unchanged.

---

## [2.8.7] - 2026-12-30

### Polish — all remaining themes (text shadows, card shadows, per-theme accents)

Audited every non-skin theme (iOS, Ocean, Vintage, Minimal, Sakura, Sky, Forest, Luxury, Timber/Wood, Matrix, Cosmic, Aurora, Sand, Neon, Pastel, Midnight) in light and dark with dashboard/settings/dialog/mobile screenshots.

- **Layered, modern card shadows for every theme** (`--shadow-ios` / `--shadow-ios-lg`):
  - All glass themes now use a key shadow + soft ambient drop + a 1px inset top highlight (`inset 0 1px 0`) so dark glass cards get a crisp glass edge and light cards get subtle depth instead of a flat blur.
  - **Minimal** lost its inset/sunken card shadows → clean crisp cards with soft outer lift (light) and elevated dark cards with a rim highlight (dark).
  - **Timber/Wood** keeps its carved wood identity but adds an outer drop shadow to the carved inset pair, so panels lift off the page.
  - **Luxury** gets a gold hairline ring + layered black drop + gold glow; **Matrix** keeps its neon ring but gains black depth + inner glow; **Cosmic / Midnight / Aurora / Neon / Pastel / Sand / Vintage / Ocean / Sakura / Sky / Forest** each got layered shadows tuned to their hue with an inset sheen.
- **Text shadows tuned per spot**:
  - New `--text-shadow-hero-soft` for hero labels/subtitles/chips/buttons (crisp 1px shadow + soft halo) while `.hero-amount` keeps the stronger `--text-shadow-hero`; hero copy is now legible on every gradient without blurring card headings.
  - Soft heading shadows on light themes dialed down (crisper typography); dark themes use a consistent two-layer dark shadow; Matrix/Neon keep their neon glow but slightly tighter, with a matching hero-label glow.
- **Per-theme accent harmony** (`--color-ios-purple` + `--color-ios-indigo`):
  - Every theme now defines its own secondary accent so the "ลงทุน" quick action, brand mark, FAB, investment badges and tags match the palette instead of the default iOS purple (e.g. Sand → mauve/terracotta, Timber → plum/walnut, Luxury → antique gold, Matrix → neon cyan, Ocean → blue-violet, Minimal → graphite monochrome).
- **Dark-mode legibility fixes**:
  - `--color-ios-blue` now has proper dark values for Minimal (`#a1a1aa`), Forest (`#5fb37f`), Sand (`#cfa67c`), Sakura (`#ff8fab`), Sky (`#2bb8f0`), and iOS (`#0a84ff`) — links/accents were too dark on dark backgrounds.
  - Filled accent buttons (`bg-ios-green/red/blue/orange/purple/indigo`) switch to dark ink in dark mode, fixing low-contrast white labels on bright dark-theme accents.
  - Tabs in dark themes: active pill is now lighter than its track (`--color-ios-gray-5`) with an inset highlight instead of sinking to the page colour.
- **Chrome / overlays**: Sidebar and mobile tab bar now use the themed `shadow-ios-lg` (no hardcoded `shadow-2xl` / black shadow); dialog overlay is a lighter frosted scrim (`bg-black/55 backdrop-blur-sm`) instead of 80% black.

---

## [2.8.6] - 2026-12-29

### Fixed — "Failed to fetch dynamically imported module" after a deploy

- **Auto-recover once from stale hashed chunks**: `main.tsx` now listens for Vite's `vite:preloadError` event and reloads the page once (15-second guard in `sessionStorage`) so a tab or service-worker shell from the previous build picks up the new deployment instead of failing on a removed `assets/*.js` file.
- **Service worker asset recovery**: `sw.js` retries a failed asset fetch once after 400 ms with `cache: 'no-store'` + a `_r` cache-busting query (bypassing a transient edge-node 404 or cached not-found during deploy propagation), and then caches the recovered response under the original asset URL.
- **Friendlier chunk-error fallback**: `ErrorBoundary` detects chunk load failures and shows "มีเวอร์ชันใหม่ของแอป" with a single "โหลดเวอร์ชันใหม่" action (no pointless "ลองอีกครั้ง", which cannot re-run a rejected lazy import). The "ล้างแคชในเครื่องแล้วโหลดใหม่" action now also unregisters service workers and clears Cache Storage, not only IndexedDB.
- Verified a fresh browser on `myfinance-react.pages.dev` opens the credit-card detail dialog (chunk `CreditCardDetailDialog-mzJESQwW.js` returns 200); simulated blocked chunks confirm the auto-reload then the friendly fallback.

---

## [2.8.5] - 2026-12-29

### Fixed — Clay theme consistency pass

- **Clay now follows one rule everywhere** (puffy card surface + candy sheen; outer drop + top-left highlight + bottom-right shade; raised beads = tiles/chips/buttons, pressed grooves = fields/tracks):
  - **Chrome**: header is a card-coloured puffy strip with a soft shadow; sidebar is a card-coloured slab (no gradient/blur blobs); active nav item is a raised accent-tinted bead; sidebar search/profile/footer and hairlines are cleaned up. Mobile tab bar is a puffy white pill with a pressed active slot and a clay FAB with rim.
  - **Buttons**: every filled button (accent, destructive, status colours, gradient CTAs) is a clay pad and presses in; outline/secondary buttons are raised clay pills instead of hairline boxes. Login stays dark glass.
  - **Tabs / segmented controls**: groove track + raised clay active pill; Master-data pill tabs use raised beads and a clay-indicator. Active segment use a dedicated `--clay-pill` (lighter in dark mode) instead of `dark:bg-gray-800`.
  - **Chips, tiles, panels, sub-boxes**: every secondary-surface block (chips, table tags, filter tray, settings boxes, bottom-sheet tiles, dialog sub-boxes) is a raised clay bead; segment tracks and progress bars stay pressed grooves.
  - **Switch / checkbox / option tiles**: groove off-state, clay pad on-state, raised thumb; font-picker tiles are raised beads with a clay selected shadow; dialog footers share the card surface with no hairline.
  - **Dialogs / sheets / popovers / toasts** share the puffy sheen and clay shadow; `--color-gray-900`/`gray-700` mapped to Clay's dark secondary/track colours so `dark:bg-gray-900` chips match `bg-ios-bg-secondary`.
  - Added reusable `--clay-*` depth tokens (bead, pad, press, sheen, border, pill, thumb) for light/dark.

---

## [2.8.4] - 2026-12-29

### Fixed — Neumorph theme consistency pass

- **Every surface now follows the same soft-UI rules** (surface = page colour; raised = outer shadow pair; pressed = inner inset pair; no hairlines, no blur):
  - **Cards** in Settings / Map / Yearly Comparison now use `.ios-card` instead of a separate `bg-card shadow-sm` card, so they match every other card and get the soft hover lift.
  - **Floating panels** (dialog, sheet, popover, dropdown, select menu, tooltip) share a new `.ios-float` surface utility driven by theme tokens instead of hardcoded `bg-popover/95 border shadow-lg backdrop-blur-xl`. In Neumorph they use the raised pair, opaque surface and no blur.
  - **Tabs & segmented controls**: pressed track, raised active pill; Master-data pill tabs keep their accent indicator but it is raised, and unselected chips are raised pills. The white active-segment pill no longer loses to `dark:bg-gray-800`.
  - **Sidebar / header / mobile tab bar**: opaque theme surface, no gradient/border/blur; header and sidebar use soft grooves; active nav item is a pressed pill; mobile tab bar is a raised pill with a pressed active indicator and raised FAB.
  - **Buttons**: all filled buttons (accent, destructive, status colours, gradient CTAs) are raised and press in on `:active`; outline and secondary buttons are raised pills without the border. Login screen is excluded so its dark-glass look stays intact.
  - **Form controls**: every input/textarea/select/combobox (including the tag multi-combobox that was missing `role="combobox"`) gets the inset field pair; the command-palette search and login fields are excluded.
  - **Wells**: chips, tiles, bordered sub-boxes inside cards/dialogs, meter tracks, switches, checkboxes and the "option tile" font picker all use the pressed/raised pairs consistently.
  - **Toasts**: sonner now follows the app's `resolvedTheme` (dark mode fix for all themes), uses the app font and gets the soft-UI surface in Neumorph.
  - **Bottom-sheet "more" menu** got proper page padding (`p-4` + safe area) — its heading and first tile were flush/clipped at the screen edge.
- **Dark-mode token fix**: `--color-gray-900` now maps to the secondary surface (`#2a3044`) instead of the card colour, so `dark:bg-gray-900` chips/table heads match `bg-ios-bg-secondary`; `--color-gray-700` matches the meter track.
- **Clay**: cards, dialogs/popovers and the card typography now inherit the shared `.ios-card` / `.ios-float` surfaces (full Clay skin pass is next).

---

## [2.8.3] - 2026-12-29

### Fixed

- **Font picker felt unresponsive**: the selected font is now applied to `<html>` synchronously inside the click handler (not only from an effect) and each tap shows a confirmation toast, so the change is visible even if a render is pending. Buttons also got `cursor-pointer` + press scale.
- **In-app changelog was stale** (`2.6.1`): all release notes since 2.6.1 had been appended to that one entry. The list now carries proper entries for 2.8.2 / 2.8.0 / 2.7.4 / 2.7.3 / 2.7.0, so Settings → ประวัติการอัปเดต matches `APP_VERSION`.

---

## [2.8.2] - 2026-12-29

### Added

- **Font is now a separate setting from the theme** (Settings → รูปลักษณ์ → แบบอักษร): choose *ตามธีม* (default) or Sarabun / Prompt / Mali / Sriracha / Source Code Pro. The picker previews each family with Thai text and the amount `฿1,234.56`; decorative families are fetched on demand and the choice is stored per browser (`myfin_font_family`), like the visual theme.
- Applies app-wide by setting an inline `--font-sans` on `<html>`, which wins over the theme token; choosing *ตามธีม* removes it so the theme's typography returns.

### Fixed

- **Card hover glowed white in dark mode** with the Neumorph/Clay themes: the hover shadow reused the light-mode inset highlight. Dark now uses black insets (`neumorph` + `clay`).
- **Header, sidebar and the mobile tab bar now follow the active theme** instead of hardcoded `gray-950`/`gray-800`: surfaces use `ios-bg-primary`/`ios-gray-*` tokens and the borders are tinted with the theme accent (`color-mix(… 14–18%)`), so the new themes visibly recolour the chrome too.

---

## [2.8.1] - 2026-12-29

### Changed — full skin for the two soft-surface themes

- **Neumorph**: header groove shadow, embossed hero edge, chips/tiles inside cards pressed in (`inset 3px/6px` pair), progress tracks milled, filled buttons raised (and pushed in on `:active`), pointer-only hover lift, dark variant with the same light logic.
- **Clay**: candy sheen gradient on cards, glossy top edge + inner shade on hero cards, mini-clay tiles inside cards, grooved meters, puffy primary buttons that compress on press, hover lift, dark variant.
- **Fields everywhere** (inputs, textareas, selects, combobox triggers, note editor) get the pressed-in pair per theme; placeholders bumped to the tertiary label colour so they stay legible on the inset surface.
- Both themes disable display text shadows (`--text-shadow-soft/hero: none`), so headings and numbers inside cards render crisp instead of fuzzy.
- Hover lift is gated behind `(hover: hover) and (pointer: fine)` and disabled under `prefers-reduced-motion`.

---

## [2.8.0] - 2026-12-29

### Added — two new visual themes (18 total)

- **Neumorph (Soft UI)** — page and card share one surface colour (`#e9ecf5`), no glass blur, and a single light source from the top-left: `8px 8px 16px rgba(163,177,198,.55)` + `-8px -8px 16px rgba(255,255,255,.9)` (and a larger variant for big cards). Rounded 20px cards. Purple-violet accent `#5a50e6` with AA contrast, Prompt font; full dark variant (light + dark dual shadows).
- **Clay (3D puffy)** — three-shadow recipe on opaque cards: outer drop shadow + inset top-left highlight + inset bottom-right shade, 22px radii, Mali font, violet `#6a5ae0` primary, soft periwinkle gradient page; full dark variant.
- Both themes set their own semantic colours (green/red/orange) and keep text contrast ≥ 4.5:1 on the surface.

---

## [2.7.4] - 2026-12-29

### Changed (mobile density)

- `main` gutter/rhythm: `px-3 pt-3` on phones (`sm:px-4 md:px-6 md:pt-5` on larger screens) — 12px matches the floating bottom bar's own `px-3`, gaining 8px of usable width per side vs 16px without hugging the screen edges.
- `Card` header/content/footer padding: `p-6` → `p-4 sm:p-6` (affects Map report, Settings, Yearly comparison on phones).
- Dashboard: card stack gap `space-y-3 sm:space-y-4`; hero card `p-4 sm:p-5`.
- Settings: section gap `space-y-4 sm:space-y-5`.
- Balance-sheet empty state and ErrorBoundary card: `p-4 sm:p-6`.

---

## [2.7.3] - 2026-12-29

### Fixed

- **“อื่น ๆ (พิมพ์เอง)” place field accepted only one character.** The typed value was injected into the select's option list, so the select switched to it and the text field unmounted after the first keystroke. The picker now tracks a `customPlace` flag and keeps the field mounted while typing.
- **Telegram notification showed ฿0 for budget spent and month totals.** `tx.date` comes from Sheets as a `Date` (or an ISO string from the cache), and `String(date).slice(0,7)` only matched ISO — so no rows reached the month/today sums. All Telegram date checks now go through `tgTxDate()` / `tgDayKey()` (also fixes the day boundary for rows stored in UTC).

---

## [2.7.2] - 2026-12-28

### Fixed

- **A newly saved row could stay invisible on the web** (e.g. a future-dated transaction) while every older row showed. Cause: the delta-sync cursor (`myfin:last-sync`) was the *device* clock, so a clock a few minutes ahead of Apps Script filtered out rows written near the boundary — and once the cursor advanced past them they were never fetched again. Symptoms disappeared only after clearing the `*-sync` keys.
  - The cursor is now taken from the **server clock** (`serverTime` in the `getInitialData` response).
  - Cursor key moved to `myfin:last-sync:v2`; the old key is deleted once, which also forces a full sync for anyone already stuck.
  - Safety margin raised from 2 to 5 minutes (duplicate rows merge by id, missed rows never come back).
  - `ErrorBoundary` reset clears both keys.

---

## [2.7.1] - 2026-12-28

### Added / Fixed

- **Rich note in the other write paths** (previously only the main transaction form had it):
  - Investment buy/sell dialog — the note is now a rich-text editor, and it is **no longer dropped** (it used to be sent nowhere; `saveInvestmentTransaction` ignored it).
  - Credit-card payment dialog and liability repayment dialog — optional “บันทึกเพิ่มเติม (ไม่บังคับ)” field, stored as `note_html` on the generated transfer/expense rows.
- Server descriptions keep their original prefix (`ชำระบิลบัตรเครดิต`, `ดอกเบี้ยเงินกู้: …`, `ชำระเงินต้น: …`, `ซื้อ/ขาย <asset>`) and append the user note after ` • `, so existing detection/parsing keeps working. The card-payment detector now matches the prefix instead of the exact string.
- Investment rows now map `note_html` back into the app, and the investment note is written to both the investment row and its cash-flow transfer.

---

## [2.7.0] - 2026-12-28

### Added

- Deep link `/transactions?tx=<id>` opens that transaction's detail dialog — used by the new Telegram notification button “เปิดในแอป”.

### Backend (Apps Script, DEV repo)

- On-save Telegram notification now shows the **balance after the entry**, the **category budget** (with ⚠️/⛔), **month-to-date income/expense/net**, **money available after cards**, the **place name**, and the rich note as a quote — plus inline buttons (open in app / today's list).
- Daily PDF report gained **charts** (donut of the month's categories + 7-day expense bar, generated with the Apps Script Charts service), a “money available after cards” KPI, and a shorter caption suited to Telegram's limit.
- `tgSend` now truncates to Telegram's 4096-character limit, disables link previews, and retries once when Telegram answers 429 (`retry_after`).

---

## [2.6.4] - 2026-12-28

### Changed

- Place lookups now cost **one** Places request in the common case: a 60 m sweep is enough on most blocks, and the 250 m sweep only runs when fewer than 5 venues come back.
- Nearby results are cached per ~110 m cell in `localStorage` for 24 hours (max 60 cells), so re-opening the form at the same place does not call the paid API again.
- Background: Places Nearby Search is a *Pro* SKU (5,000 free calls/month, then $32 per 1,000); Geocoding is Essentials (10,000 free, then $5/1,000); map loads are Essentials (10,000 free, then $7/1,000).

---

## [2.6.3] - 2026-12-28

### Fixed

- The place picker could come up empty and stay on “กำลังค้นหาสถานที่ใกล้เคียง…”: the Maps script cached by the service worker may have been loaded **without the `places` library**, so `maps.places` was undefined and the lookup silently returned nothing. The lookup now calls `maps.importLibrary('places')` on demand.
- Nearby lookup no longer relies on `rankBy: 'distance'` (rejected by some API/key combinations). It sweeps 60 m + 250 m, merges by name and ranks by the distance we compute, so the venue you are standing in is always in the list.
- After venues arrive, the field is filled with the nearest POI within 120 m (previously a slow reverse-geocode could overwrite it with a street name).
- A 6-second timeout stops the “searching…” hint from hanging when the Maps key/network is unavailable; the picker then shows “ไม่พบสถานที่ใกล้เคียงจาก Google — เลือกจากรายการหรือพิมพ์ชื่อเอง”.

---

## [2.6.2] - 2026-12-28

### Changed

- Place suggestions now come from **Places Nearby Search ranked by distance** (`rankBy: 'distance'`, broad `point_of_interest` type, topped up with a radius search when the list is thin). Google's default ranking is by *prominence*, which is why a popular restaurant ~150 m away could outrank the 7-Eleven directly outside.
- Auto-fill priority is now: nearest POI within **120 m** → a place you already used within 80 m → nearest POI within 250 m → reverse-geocoded street/venue name. Previously a previously-used place within 80 m always won, even when another venue was closer.

---

## [2.6.1] - 2026-12-28

### Fixed

- The amount field in the transaction form rendered at 14px on desktop browsers with a mouse, while phones and touch laptops showed it at 30–36px. Cause: `Input` used `pointer-fine:text-sm`, and Tailwind emits capability-variant utilities **after** normal ones, so it overrode the call-site `text-3xl sm:text-4xl` (both have the same specificity). `Input` is back to `text-base sm:text-sm`, which `tailwind-merge` can drop when a field asks for a bigger size; the coarse-pointer rule in `index.css` still forces 16px on touch to prevent iOS zoom.

---

## [2.6.0] - 2026-12-28

### Added

- **`note_html` column** (Transactions sheet) + a **full WYSIWYG editor** for the transaction note: bold, italic, underline, strikethrough, bullet/numbered lists, links, **text colour (8-swatch palette)**, **font family (Sarabun / Prompt / Mali / Source Code Pro)** and **size (16 / 18 / 22px)**, plus “clear formatting”. Built on `contentEditable` (no dependency); pasted text is forced to plain text.
- The sanitizer keeps an allowlist of tags **and inline styles**: only `color`, `background-color`, `font-family` (whitelisted names), `font-size` (px), `font-weight`, `font-style`, `text-decoration` survive, and values that can load a resource (`url()`, `expression`, `javascript:`) are rejected. Legacy `<font color face size>` is converted to a `<span style>` instead of being dropped.
- Rendering prefers `note_html` and falls back to the previous markdown text, so rows written by the legacy app or before this release still display correctly.
- **`place_name` column** (Transactions sheet): a human-readable place for the stored coordinates.
  - The transaction form now has a place picker with ~10 suggestions ordered by distance (places you already used → favourites → generic labels). The nearest is selected automatically; when nothing is within 300 m it falls back to Google reverse-geocoding, and you can always type your own.
  - “★” saves the current place to `preferences.favoritePlaces` (max 10).
  - Places show up in the transaction list (chip), the detail dialog (with a Google Maps link), the map report and the CSV export (`place` column).
- **Map report** (`/map-report`):
  - Search is token-based (every word must match) across place, note, payee, category, account, date and amount.
  - Filters are stored in the URL (`?q=&type=&from=&to=`), so a view can be refreshed or shared; `?tx=<id>` opens that transaction directly.
  - Pin cards show the place name, item count and total, list each transaction, and offer “ดูเฉพาะสถานที่นี้”.
  - Demo pins now use the real coordinates from the sample data instead of a synthetic spread.

### Requires

- Apps Script redeploy: `Code.gs` now calls `ensureColumn(TRANSACTIONS_SHEET, 'note_html')` and `'place_name'` on save, and `getMapReportData` returns `placeName`. The columns are created automatically on the first save; no manual sheet edit needed.

---

## [2.5.1] - 2026-12-27

### Added

- **Rich note editor** for the transaction “บันทึก” field (`RichNoteEditor`): bold, italic and bullet list with a live preview. Storage stays plain text in the same sheet column using a tiny markdown subset (`**bold**`, `*italic*`, `• ` lines), so the sheet, CSV export, search and the legacy app keep reading clean text.
- Rendering is pure React text nodes (`RichNoteView`) — no `innerHTML`, so a note can never inject markup.
- Transaction detail now renders the formatting; every list, notification, search haystack, CSV cell and map seed uses `plainNote()` so markdown markers never leak into one-line UI.
- 9 unit tests for parse/plain/toggle helpers.

### Notes

- Legacy GAS/PWA and the raw sheet cell show the markers (`**ตัวหนา**`) — that is the trade-off of keeping the column plain text. Master “notes” fields are unchanged.

---

## [2.5.0] - 2026-12-27

### Fixed (UX pass)

- Dashboard widget order now matches the 2-column/12-column grid row-major order (removed dense flow); one-time migration pairs “รายการล่าสุด” with the calendar and persists it.
- Customize sheet shows เต็ม/ครึ่ง per widget and explains left→right / top→bottom order.
- Command palette master results now deep-link to `/masters?tab=…&edit=…` and open that master's editor (previously just opened the Masters page).
- Masters tab is URL-synced; closing the deep-linked editor clears `edit`.
- Mobile: re-enabled pinch zoom, added dynamic viewport height, safe-area padding for sidebar, 16px form controls on touch (portrait and landscape, so iOS no longer zooms when focusing a field), sheet overscroll containment, control text selection off, dynamic `theme-color`.

### Demo mode & local storage

- Demo (“ดูตัวอย่างแอป”, no password) now ships a deterministic **12-month dataset**: 300+ transactions, 6 accounts incl. 2 credit cards, 17 categories, 18 payees, 6 tags, 6 assets with 12-point price history, 3 active liabilities with repayments, 18 budgets over 3 months, 2 installment plans and 70+ mapped transactions. Same seed → identical numbers on every device, so screenshots and demos always match.
- Demo state moved from `localStorage` (whole state JSON) to **IndexedDB**, the same path as the live cache: instant deterministic boot from code, no 5 MB ceiling, no main-thread `JSON.stringify` on every edit. Old `myfin.react.state.v7` data is cleared on first run.
- Header shows a “ตัวอย่าง” chip while demoing; tapping it asks before resetting the sample data (`resetData` now clears the IndexedDB demo cache too).
- Login copy states demo mode needs no password and never touches real data.

### Fixed

- Credit card “ชำระเงิน” was a dead tap on cards where `used` (balance-derived) had dropped to 0 while an unpaid bill still existed — e.g. right after over-paying. The button now opens the dialog whenever the card has unpaid rows, and shows an explanatory toast when there is genuinely nothing to pay. The payment dialog also defaults to the source account with the highest balance instead of the first one.

### Changed (motion)

- Command palette (`Ctrl/⌘K`) now opens and closes in the same frame — the 200ms zoom/fade was adding delay to the most frequent action in the app.
- Bottom sheet dismissal uses a decelerating curve at 180ms instead of `ease-in` at 200ms, so closing starts immediately instead of stalling.
- Motion curves consolidated into `--ease-out` / `--ease-enter` / `--ease-drawer` plus duration tokens; dialogs, charts, calendar slides and page entrances reference them instead of repeating literals.
- Trend chart bars now skip their growth animation when the OS asks for reduced motion.
- Replaced `transition-all` on the sidebar, credit-card usage bar (now `scaleX`), theme cards, progress bars, balance-sheet bars and the header search button with explicit properties.
- Buttons and command-palette rows dip slightly on press (disabled for reduced motion).
- Dashboard widget reordering glides between slots on desktop (View Transitions); it stays instant on mobile and with reduced motion.
- Bottom navigation rebuilt: floating glass pill that rides just above the home indicator (offset derived from the safe-area inset), icon-only tabs (ภาพรวม · รายการ · รายงาน · เพิ่มเติม), a slightly raised centre “เพิ่มรายการ” action, sliding highlight and press feedback. Secondary pages highlight “เพิ่มเติม”.
- Improvement plans for the motion work live in `plans/` (all seven are implemented).

---

## [2.4.0] - 2026-12-26

### Added

- ธีมใหม่ 3 ตัว: **Aurora** (teal/violet dark), **Sand** (warm paper light), **Neon** (violet/magenta dark)
  - รองรับ shadow, glass blur, text-shadow, semantic colors และ dark surfaces ของแต่ละธีม
- Sidebar ดีไซน์ใหม่: โลโก้ gradient, ปุ่มเพิ่มรายการแบบ gradient, ช่องค้นหาแบบ field,
  active indicator, กลุ่มเมนูมีเส้นคั่น, การ์ดโปรไฟล์ด้านล่าง
- ตัวเลือกสีหมวดหมู่เพิ่มเป็น 20 สี + **สีกำหนดเอง** (`input type=color`)
- ตัวเลือกสีการ์ดบัญชีเพิ่มเป็น 12 gradient
- Dashboard: “รายการล่าสุด” แสดงคู่กับปฏิทิน และปรับ grid การ์ดให้ลงตัวขึ้น
- คำอธิบายในหน้าจัดการข้อมูลว่าสีถูกใช้กับอะไร (avatar/ป้าย/กราฟ/การ์ดบัญชี)

---

## [2.3.0] - 2026-12-26

### Changed (UX/UI pass)

- Sidebar จัดกลุ่ม “หลัก / รายงาน / ข้อมูล” และเปลี่ยนชื่อเป็น “สรุปปี”, “แผนที่รายจ่าย”
- Year in Review ใช้ dropdown เลือกปี + แสดงปี พ.ศ. ไม่ใช้ปุ่มปีเต็มแถว
- Dashboard เปลี่ยนเป็น responsive grid: การ์ดจับคู่ 2 คอลัมน์บนเดสก์ท็อป
- หน้าตั้งค่า: ข้อความแคชถูกต้อง, แสดงวันที่อัปเดต, เพิ่ม dialog ประวัติการอัปเดต, ซ่อน FAB ไม่ให้ทับปุ่มบันทึก
- Theme picker จัดกลุ่มสว่าง / ภาพพื้นหลัง / มืด (Header + Settings)
- Forecast assumptions แสดงค่าเฉลี่ยจริง + สลับโหมดอัตโนมัติ/กำหนดเอง
- เพิ่มทางเข้าค้นหาทั้งแอปในเมนู “เพิ่มเติม” ของ BottomNav
- Notification Center จัดกลุ่มตามความเร่งด่วน
- รายการ: เพิ่มเมนู ⋯ (ดู/แก้ไข/ทำซ้ำ/ลบ) และ “บันทึก & เพิ่มใหม่”
- Semantic colors (เขียว/แดง/ส้ม) ปรับตามธีม + สีกราฟใช้ CSS variables
- ตัวเลขการเงินใช้ tabular-nums ทั้งแอป

---

## [2.2.0] - 2026-12-25

### Added

- **Global search / Command palette** (`Cmd/Ctrl+K`)
  - ค้นรายการ, บัญชี, หมวด, ผู้รับ/จ่าย, สินทรัพย์, หนี้สิน, แท็ก, หน้า และทางลัด
  - เปิดรายละเอียดรายการได้ทันที, ค้นหาล่าสุด 5 รายการ, รองรับมือถือ
- **ชำระหนี้แบบลดต้นลดดอก**: กรอกยอดชำระรวมแล้วแตกเงินต้น/ดอกเบี้ยอัตโนมัติ (รายวัน actual/365) แก้ไขได้ก่อนบันทึก
- **หน้าจำลองการโปะหนี้** (`/liabilities/payoff`)
  - เทียบแผนปกติกับโปะเพิ่ม/โปะก้อนเดียว, ประหยัดดอกเบี้ย, หมดเร็วขึ้น, ตารางและกราฟ
- **พยากรณ์กระแสเงินสด 30/60/90 วัน** (`/forecast`)
  - รวมยอดบัตร/หนี้ที่รู้แน่นอน + ค่าเฉลี่ยรายรับ–รายจ่าย 90 วัน (hybrid, ปรับสมมติฐานได้)
  - การ์ดพยากรณ์ 30 วันบน Dashboard
- เทสต์เพิ่ม: liability split/amortization/cash-flow forecast (รวม **53 tests**)

### Changed

- เวอร์ชันแอปเป็น **2.2.0**

---

## [2.1.0] - 2026-12-25

### Added

- **รูปโปรไฟล์**: อัปโหลด/เปลี่ยน/ลบรูปได้ใน Settings → โปรไฟล์
  - ย่อและครอปเป็น 256×256 แล้วเก็บเป็น data URL ใน `preferences` (localStorage)
  - แสดงใน Header, Sidebar และหน้าโปรไฟล์
- หน้า Dashboard: การ์ด **บัตรครบกำหนด**, **หนี้ถึงกำหนด**, **เงินใช้ได้จริง**
- หน้า Dashboard: กราฟ **กระแสเงินสด (Waterfall)** พร้อมโหมดซูมแกน Y ตามช่วงข้อมูล
- หน้า Year in Review: แถว **ไฮไลต์ของปี** (เดือนใช้จ่ายสูงสุด, เดือนออมมากสุด, หมวดรายจ่ายสูงสุด, รายจ่ายเฉลี่ย/เดือน)
- Cached Google Maps API key หลัง login (localStorage + preload script) แผนที่พร้อมใช้เร็วขึ้น
- New-loan dialog: บันทึกเงินกู้และรายการรับเงินเข้าบัญชีในครั้งเดียว (`recordNewLoan`)
- Master images/tags/payee/pivot/receivables/calendar due dates (งานก่อนหน้าในรอบ 2.1)

### Changed

- Dashboard trend chart แสดงตามช่วงที่เลือก: เดือน = รายวัน, ปี = รายเดือน, custom = ตามช่วง
- ปรับ shadow/blur/text-shadow ของทุกธีม (รวม dark mode) ให้เป็นรายธีม
- `dark:*gray-*` ทั้งแอปผูกกับ palette ของธีมแล้ว (ไม่ใช่เทากลางๆ)
- หน้าต่าง “ปรับแต่งหน้าภาพรวม” เลื่อนได้ และลากไอคอน ≡ เพื่อสลับลำดับวิดเจ็ต
- ฟอร์มบันทึก/ลงทุน/รับเงินกู้ไม่ถูก reset เมื่อ background sync ทำงาน
- แสดงเวอร์ชันจาก `APP_VERSION` แทนการ hardcode

### Fixed

- งบดุลย้อนหลัง: เงินกู้ที่เริ่มหลังวันที่เลือกไม่ถูกนำมาแสดงเต็มจำนวนแล้ว (เช็ก `startDate`)
- Year in Review: เดือนซ้ำ/ข้ามเดือน เพราะ `addMonths` ล้นจากวันที่ 31 → ยึดวันที่ 1 ของเดือน
- Year in Review: เปิดปีปัจจุบันเป็นค่าเริ่มต้น (ไม่กระโดดไปปีล่วงหน้าที่ว่าง)
- ลบเมนู “Year in Review” ที่ซ้ำใน dropdown ผู้ใช้
- Drilldown: คลิกแท่งกราฟแล้วกราฟแนวโน้มกรองตามช่วงที่เลือกด้วย (ไม่ใช่แค่ pie/ตาราง)
- ประวัติราคาสินทรัพย์อัปเดตจากเซิร์ฟเวอร์เมื่อซิงค์/เปิดหน้าต่างราคา (เดิมค้างที่ cache)
- Master names ที่ถูก HTML-escape แสดงถูกต้อง (`SCBRMS&P500`)
- แท็บหน้าเทียบปีและหน้าตั้งค่าจัดวางบนมือถือใหม่
- เลขหน้า/ตารางบัตรเครดิตและรายการแสดงเวลาและข้อมูลครบขึ้น

### Commits (รอบนี้)

`dc848a4`, `c4a13cf`, `332e3c0`, `cc73a9b`, `50b1b13`, `fc654c1`, `5b23e8d`, `3b5ac7f`, `97da5ea`, `cd37c22`, `67f60e3`, `ef156c2`, `93e3cef`

---

## [2.0.0] - 2026-12-18

- React + TypeScript + Vite + Tailwind PWA (`pwa` เดิม → React) เชื่อม GAS `/exec` ผ่าน Worker
- หน้าหลัก: Dashboard, รายการ, บัตรเครดิต, การลงทุน, รายงาน, หนี้สิน, จัดการข้อมูล, ตั้งค่า
- ธีมภาพ (iOS, Ocean, Vintage, Minimal, Sakura, Sky, Forest, Luxury, Timber, Matrix, Cosmic, Pastel, Midnight)
- IndexedDB cache + delta sync + offline write guard
