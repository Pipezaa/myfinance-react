# HANDOFF — MyWealth React PWA

> อ่านไฟล์นี้ก่อนเริ่มงานทุกครั้งใน session ใหม่
> ไฟล์ที่ควรอ่านต่อ: `CHANGELOG.md`, `README.md` และ `src/lib/version.ts`

## สถานะล่าสุด

| รายการ | ค่า |
|---|---|
| โปรเจกต์ | MyWealth — Personal Finance (React PWA) |
| Path | `C:\myfinance-react` |
| Branch | `main` |
| Commit ล่าสุด | ดู `git log -1 --oneline` (branch `main`) |
| Version | `2.7.0` (2026-12-28) |
| Deploy | Cloudflare Pages `myfinance-react.pages.dev` (อัปโหลด zip เอง) |
| Backend | Google Apps Script `Code.gs` ที่ `G:\My Drive\Financial Application\Code Project\DEV` |
| สถานะ git | สะอาด ณ วันที่เขียน (ยกเว้นไฟล์นี้ที่เพิ่งสร้าง) |

## กฎสำคัญก่อนแก้โค้ด

1. **ห้ามแก้ `Code.gs` เองโดยไม่ถามผู้ใช้ก่อน** — ใช้ RPC/top-level function ที่มีอยู่ ถ้าจำเป็นต้องเพิ่มฝั่งเซิร์ฟเวอร์ให้สรุปเหตุผลและขออนุญาต
2. UI เป็น **ภาษาไทย** และคงเอกลักษณ์เดิม (iOS-style, ธีมภาพ, glass cards)
3. ไม่มี `package.json` build pipeline พิเศษ — ใช้ Vite/Tailwind v4 ตามที่มี
4. ทุกครั้งที่แก้ไฟล์ที่ถูก cache ให้ bump version + `CHANGELOG.md` (ดูหัวข้อ Release)
5. Deploy เป็น **manual**: build zip แล้วผู้ใช้อัปโหลด Cloudflare Pages เอง (ยังไม่มี Wrangler/API token ในเครื่อง)
6. อย่าใส่ token/secret ลงในแชทหรือไฟล์

## เริ่มงานเร็ว

```powershell
cd C:\myfinance-react
npm install          # ถ้าเครื่องใหม่
npm run dev          # Vite (ปกติ port 5173)
npx tsc -b
npm test             # Vitest
npm run build
npm run lint         # oxlint (warning เดิมมีอยู่ ไม่ต้องแก้ทั้งหมด)
npm run zip:pages    # สร้าง myfinance-react-pages.zip
```

ถ้า dev server ค้าง/transform cache เพี้ยน: ปิด `node` ของ Vite แล้ว `npm run dev -- --port 5173 --strictPort`

## สถาปัตยกรรมย่อ

- **`src/lib/api.ts`** — transport ไป GAS `/exec` ผ่าน Cloudflare Worker ก่อน แล้ว fallback ตรง; `callServer()` ใช้ `rpcAny`; token เก็บใน localStorage
- **`src/lib/backend.ts`** — map server rows → state, save/CRUD, master mapping, HTML entity decode, asset price history, liability derivation
- **`src/lib/store.tsx`** — DataProvider: state, IndexedDB cache, delta sync, write queue, optimistic updates, preferences (localStorage), widget order migration
- **`src/lib/demoData.ts`** — ชุดข้อมูลตัวอย่างแบบ deterministic (12 เดือน, seed คงที่) ใช้เมื่อไม่ได้ต่อ backend; demo boot จากโค้ดทันทีแล้ว hydrate จาก IndexedDB (`myfin:demo-state:v2`)
- **`src/lib/richNote.ts`** — markdown-lite ของช่องบันทึก (`richNoteToHtml` / `sanitizeNoteHtml` / `plainNote`) — คอลัมน์ `description` เก็บข้อความล้วน, `note_html` เก็บ HTML ที่ sanitize
- **`src/lib/places.ts`** + `lib/googleMaps.ts` (`reverseGeocodePlace`) — ตัวเลือสถานที่ตามระยะทาง + reverse geocode; ชื่อเก็บในคอลัมน์ `place_name`
- **`src/lib/analytics.ts`** — รายรับ/รายจ่าย, งบดุลย้อนหลัง, บัตรเครดิต, หนี้สิน, สินทรัพย์, กระแสเงินสด
- **`src/lib/liabilityMath.ts`** — ดอกเบี้ยรายวัน actual/365, split เงินต้น/ดอกเบี้ย, amortization/payoff simulator
- **`src/lib/forecast.ts`** — cash-flow forecast 30/60/90 วัน (hybrid: committed + ค่าเฉลี่ย 90 วัน + override)
- **`src/lib/themes.ts`** + `src/index.css` — ธีมภาพ 16 ธีม, tokens เงา/blur/text-shadow/semantic colors รายธีม (light/dark)
- **`public/sw.js`** — service worker แบบ cache-first; build script inject version

### หน้าหลักและ route

`/dashboard`, `/transactions`, `/credit-cards`, `/investments`, `/reports`, `/liabilities`, `/liabilities/payoff`, `/forecast`, `/masters`, `/yearly-comparison`, `/map-report`, `/settings`

## ฟีเจอร์ที่มีแล้ว (2.4.0)

- Dashboard: hero, quick actions, stats, budget, charts, waterfall, calendar + recent list (จับคู่กัน), บัตรครบกำหนด, หนี้ถึงกำหนด, เงินใช้ได้จริง, forecast 30 วัน
- Dashboard responsive grid (1/2/12 คอลัมน์) + drag-to-reorder widgets
- Global search / command palette (`Ctrl/⌘K`) + ทางเข้าใน Sidebar/BottomNav
- รายการ: mobile cards, desktop table, ⋯ action menu, บันทึก & เพิ่มใหม่, split/installment/paid card/tags/attachments
- หนี้สิน: รับเงินกู้, ชำระคืนแบบ auto split ดอกเบี้ยรายวัน (แก้ไขได้), payoff simulator, Avalanche plan
- บัตรเครดิต: bill payment dialog, statement/unbilled/due cycle, credit usage
- การลงทุน: buy/sell/dividend, asset value, price history, portfolio stats
- รายงาน: ภาพรวม, รายรับ/จ่าย, แนวโน้ม, P/L, งบประมาณ, งบดุลย้อนหลัง, กระแสเงินสด, Pivot, tags, payee, calendar, map report
- Year in Review: dropdown ปี, highlights, donuts, heatmap, monthly, compare
- Forecast 30/60/90 วัน + assumptions auto/manual
- ธีม 16 ธีม: iOS, Ocean, Vintage, Minimal, Sakura, Sky, Forest, Luxury, Timber, Matrix, Cosmic, Pastel, Midnight, **Aurora, Sand, Neon**
- Search, notification center (จัดกลุ่ม), avatar local, changelog dialog, version source

## งานที่ยังค้าง / ยังไม่ได้ทำ

1. **Push notifications จริง** — ยังไม่ทำ (ต้อง Cloudflare Worker + KV + Cron + VAPID; iOS ต้องติดตั้ง PWA)
2. **Offline write outbox** — ตอนนี้ออฟไลน์เขียนไม่ได้ (`guardOnlineWrite` บล็อก)
3. **Backup/Restore** — export JSON มี แต่ import/restore ยังไม่มี
4. **CI/auto deploy** — ยังไม่มี GitHub Actions; deploy manual
5. **Recurring transactions** — ยังไม่มี; forecast ใช้ค่าเฉลี่ย 90 วันแทน
6. **รายงานลูกหนี้ aging** — ยังไม่มี แม้มี account type `receivable`
7. **Accessibility pass เต็มรูปแบบ** — ทำ `aria-pressed`/label บางส่วนแล้ว ยังไม่ได้ audit ทั้งแอป
8. **Mobile row swipe actions** — มี ⋯ menu แล้ว; swipe ยังไม่มี

## ธีม/สี

- `VISUAL_THEMES` / `VISUAL_THEME_GROUPS` ใน `src/lib/themes.ts`
- Theme tokens อยู่ใน `src/index.css`:
  - `--shadow-ios`, `--shadow-ios-lg`
  - `--card-blur`, `--card-saturate`
  - `--text-shadow-soft`, `--text-shadow-hero`
  - `--color-gray-950/900/800/700` ใน `.dark` ของแต่ละธีม
  - `--color-ios-green/red/orange` รายธีม
- กราฟใช้ `var(--color-ios-*)` ไม่ hardcode hex
- Category colors: `CATEGORY_COLORS` (20 สี) + custom color ใน `MasterDialog`
- Account gradients: `ACCOUNT_GRADIENTS` (12 แบบ)

## Dashboard layout

- `WIDGET_LAYOUT` ใน `src/pages/Dashboard.tsx` กำหนด span:
  - hero/quick/stats/charts/waterfall/budget = 12
  - creditDue/liabilityDue/safeToSpend/forecast/calendar/recent/cards = 6
- ใช้ `lg:grid-flow-row-dense` เพื่อเติมช่องว่าง
- `orderedWidgetKeys` บังคับให้ `recent` อยู่หลัง `calendar` เพื่อจับคู่กัน (ผู้ใช้ขอ)
- Widget order เก็บใน preferences; migration อยู่ใน `store.tsx` (`mergeWidgetOrder`, `pairRecentWithCalendar`)

## แนวทาง UI

- ใช้ `ios-card`, `FormRow`, `EntityAvatar`, `CategoryAvatar`, `Progress`, `Switch`, `Sheet`, `Dialog` ที่มีอยู่
- หน้าต่างฟอร์ม: flex column, body scroll, footer fixed
- Mobile: bottom sheet/full width, safe area, FAB `bottom-24` (ซ่อนใน `/settings`)
- ตัวเลขการเงินใช้ tabular-nums (body ตั้งไว้แล้ว)

## Release / Deploy checklist

1. แก้ `APP_VERSION` ใน `src/lib/version.ts`
2. แก้ `version` ใน `package.json` + `package-lock.json`
3. เพิ่ม entry ใน `CHANGELOG.md` และ `src/lib/changelog.ts` (ถ้าเป็น user-facing)
4. `npx tsc -b` + `npm test` + `npm run build`
5. ตรวจ UI ที่ 390 / 768 / 1280px (ถ้าเป็น UI)
6. `npm run zip:pages`
7. commit + push
8. ให้ผู้ใช้อัปโหลด `myfinance-react-pages.zip` ขึ้น Cloudflare Pages
9. ถ้าแก้ `Code.gs` → redeploy Apps Script (ต้องขออนุญาตก่อน)
10. ถ้าแก้ `cloudflare/worker.js` → อัปเดต Worker ผ่าน dashboard

## Test / QA

- Unit tests: `src/lib/*.test.ts` (ปัจจุบัน 53 tests)
- Commands: `npm test`, `npx tsc -b`, `npm run build`
- Browser checks: ใช้ browser tool กับ `http://localhost:5173`
- ตรวจ responsive: 390px, 768px, 1280–1440px
- ตรวจธีมอย่างน้อย iOS, Ocean, Luxury, Aurora, Neon
- ระวัง: dev server อาจต้อง reload หลังแก้ CSS/config; ถ้า HMR ค้างให้รีสตาร์ท Vite

## ไฟล์สำคัญ

```
src/App.tsx                         routes + providers
src/pages/Dashboard.tsx             dashboard grid/widgets
src/pages/Transactions.tsx          list + row actions
src/pages/CreditCards.tsx           bill payment
src/pages/Investments.tsx           portfolio
src/pages/Liabilities.tsx           loans + repayment auto split
src/pages/LiabilityPayoff.tsx       payoff simulator
src/pages/CashFlowForecast.tsx      forecast page
src/pages/YearlyComparison.tsx      year in review
src/pages/Settings.tsx              preferences/avatar/changelog
src/components/layout/Sidebar.tsx   sidebar design/groups
src/components/layout/Header.tsx    command palette/notifications/theme
src/components/layout/BottomNav.tsx mobile nav + FAB
src/components/search/CommandPalette.tsx
src/components/masters/MasterDialog.tsx  colors/gradients
src/lib/store.tsx                   data/sync/preferences
src/lib/backend.ts                  server mapping/CRUD
src/lib/analytics.ts                reports calculations
src/lib/liabilityMath.ts            interest/amortization
src/lib/forecast.ts                 forecast
src/lib/themes.ts                   theme list/groups
src/index.css                       design tokens/themes
```

## ข้อควรระวังเฉพาะโปรเจกต์

- `Code.gs` escape HTML ก่อนบันทึก master → React decode ด้วย `unescapeHtml()` ใน `backend.ts`
- IDs ของ liability ใน transaction คือ `liability_<id>`
- งบดุลย้อนหลังต้องเช็ก `liability.startDate` (แก้แล้ว)
- `monthlyTotals()` ยึดวันที่ 1 ของเดือน (แก้ bug วันที่ 31 ล้นเดือนแล้ว)
- Google Sheets เป็น source of truth; IndexedDB เป็น cache
- Asset price history ต้องดึง `getAssetValues` แยกและรีเฟรช (มี TTL/refresh แล้ว)
- `public/sw.js` cache-first; build script inject version
- Cloudflare Worker แก้ผ่าน dashboard ไม่มี wrangler ในเครื่อง

## ถ้าต้องทำงานต่อ — ลำดับที่แนะนำ

1. Push notifications (Worker/KV/Cron/VAPID) — ต้องขอผู้ใช้ก่อน
2. Offline write outbox
3. Backup/Restore + snapshot
4. Recurring transactions + forecast ต่อยอด
5. Accessibility audit เต็มรูปแบบ

## Prompt สั้น ๆ สำหรับ AI session ใหม่

> อ่าน `C:\myfinance-react\HANDOFF.md` และ `CHANGELOG.md` ก่อนทำงาน
> โปรเจกต์ MyWealth React PWA เวอร์ชัน 2.6.0 — ดู commit ล่าสุดจาก `git log -1`
> ห้ามแก้ `Code.gs` โดยไม่ถาม, UI ภาษาไทย, deploy manual ด้วย zip
> ตรวจ `npx tsc -b`, `npm test`, `npm run build` ก่อน commit ทุกครั้ง
