# แผนปรับปรุงรายงาน Telegram (Code.gs)

วันที่: 2026-12-28 · เอกสารอ้างอิงโค้ด: `Code.gs` (DEV repo)

> **สถานะ: แผน A + B ทำเสร็จแล้ว** (2.7.0)
> - A: `tgBuildTxMessage()` + ปุ่ม inline + ยอดคงเหลือ/งบ/เดือน/สถานที่/rich note, `tgSend` retry 429 + truncate + ปิด link preview
> - B: `tgChartImage()` (Charts service) ฝัง donut + bar ใน PDF, KPI “เงินใช้ได้จริง”, caption ใหม่ (`tgBuildDailyCaption`)
> - ยังไม่ทำ: ปุ่ม undo (callback_query → deleteTransaction), หลาย chat, throttle รวมหลายรายการ

## 1. สิ่งที่มีอยู่ตอนนี้

| ฟังก์ชัน | ทำงานเมื่อ | รูปแบบ |
|---|---|---|
| `tgNotifyTransaction(action, tx, extra)` (L6459) | ทุกครั้งที่ save/update/delete รายการ | ข้อความ HTML + **Payment Voucher PDF** (`generatePaymentVoucherPdfBlob`) |
| `sendDailyTelegramReport()` (L5758) | Time trigger (เช้า) | **PDF รายงานสิ้นวัน** (`generateEndDayPdfBlob`) + caption, fallback เป็นข้อความ |
| `tgBuildDailyReport()` (L5732) | fallback ของรายงาน | ข้อความ HTML หลายบรรทัด |
| `tgCalcBase()` / `tgBuildDailyReportData()` | คำนวณยอดวันนี้/บัญชี/งบ/บัตร | — |
| `tgSend(text, parseMode, extra)` (L5562) | ส่งข้อความ | รองรับ `reply_markup` แล้ว |
| `tgSendDocument(name, blob, caption)` (L5849) | ส่งไฟล์ | multipart |

จุดที่ยังอ่อน:
- ข้อความแจ้งบันทึกมีแค่ข้อมูลรายการ **ไม่มีผลกระทบ** (ยอดคงเหลือหลังทำรายการ, งบเหลือ, ยอดเดือนนี้)
- ไม่มีปุ่มกดต่อ (open app / undo / ดูรายการ)
- PDF รายงานเป็นตารางตัวเลขล้วน **ไม่มีกราฟ**
- ไม่มี retry เมื่อ Telegram ตอบ 429, ไม่มี throttle เมื่อบันทึกหลายรายการติดกัน
- ไม่แสดง `place_name` (สถานที่) และไม่แสดง `note_html` (บันทึกแบบจัดรูปแบบ)

## 2. ข้อจำกัดของ Telegram (ตัวกำหนดดีไซน์)

- `parse_mode: HTML` รองรับแค่ `<b> <i> <u> <s> <a> <code> <pre> <blockquote> <tg-spoiler>` — **ไม่มี CSS, ไม่มีตาราง**
- ข้อความ 1 ฟอง ≤ **4096 ตัวอักษร**, caption ของไฟล์/รูป ≤ **1024**
- ปุ่ม inline ต้องมี handler ฝั่ง `doPost` (callback_query) ถ้าจะให้กดแล้วทำงาน
- ส่งรูป = `sendPhoto` (ยังไม่มีในโค้ด), ส่งกราฟต้องสร้าง PNG เอง

## 3. แผน A — ข้อความแจ้งเมื่อบันทึก (ทุกครั้งที่ save)

### 3.1 เนื้อหาใหม่ (mockup)
```
🆕 บันทึกรายจ่าย  −฿185.00
🏷️ อาหาร · 🏪 ร้านอาหารตามสั่ง
🏦 เงินสดในกระเป๋า  →  เหลือ ฿3,215.00

📊 งบ “อาหาร”: ฿4,495 / ฿12,000 (37%) · เหลือ ฿7,505
📅 เดือนนี้: รายจ่าย ฿46,046 · รายรับ ฿85,500 · สุทธิ +฿39,454
📍 สีลม · 28 ธ.ค. 12:33

[เปิดในแอป]  [รายการวันนี้]  [↩️ ยกเลิก]
```

### 3.2 ต้องเพิ่มอะไร
1. **ยอดคงเหลือหลังรายการ** — ใช้ `accountBalanceAfter(tx)` (replay จาก `tgCalcBase` ที่มีอยู่ หรือคำนวณเฉพาะบัญชีนั้น)
2. **สถานะงบของหมวด** — `getBudgetStatus(period)` แล้วเลือกหมวดของ tx → `spent/budget/percent`
3. **สรุปเดือน** — `incomeMonth`, `expenseMonth` (เพิ่มใน `tgCalcBase`)
4. **สถานที่ + เวลา** — `tx.place_name`, `tx.date` (มี column ใหม่แล้ว)
5. **บันทึกแบบ rich text** — `tx.note_html` → แปลงเป็นข้อความล้วนด้วย `tgHtmlToText()` (strip tags + `<br>`→newline) ใส่ใน `<blockquote>`
6. **ปุ่ม inline** — `tgSend(..., 'HTML', { reply_markup: { inline_keyboard: [...] } })`
   - เปิดแอป: `url: https://myfinance-react.pages.dev/transactions?tx=<id>`
   - รายการวันนี้: `url: .../transactions`
   - ยกเลิก: `callback_data: 'undo:<id>'` → handler เรียก `deleteTransaction(id)` (ต้องเช็คสิทธิ์ chat_id)
7. **เตือนงบ** — ถ้า percent ≥ 80 เปลี่ยนหัวข้อเป็น `⚠️` / ≥100 เป็น `⛔`

### 3.3 งานเทคนิค
- `tgNotifyTransaction` แยกเป็น `tgBuildTxMessage(tx, extra)` (สร้างข้อความ) + `tgBuildTxKeyboard(tx)` เพื่อทดสอบง่าย
- `escapeHtml()` ทุกค่าที่มาจากผู้ใช้ (มีอยู่แล้ว) — ระวัง `note_html`
- ตัดข้อความที่ > 3800 ตัวอักษร (เหลือที่ให้ tag)

## 4. แผน B — รายงานสรุป (PDF + ข้อความ)

### 4.1 เพิ่มกราฟใน PDF (ทำได้โดยไม่พึ่งบริการนอก)
ใช้ **Apps Script Charts service** สร้าง PNG แล้วฝังเป็น base64 ใน HTML ก่อนแปลงเป็น PDF:
```js
const chart = Charts.newPieChart()
  .setDataTable(Charts.DataTableBuilder.new()
      .addColumn(Charts.ColumnType.STRING, 'หมวด')
      .addColumn(Charts.ColumnType.NUMBER, 'บาท')
      .addRows(topCategories.map(c => [c.name, c.amount])).build())
  .setOption('pieHole', 0.55)
  .setDimensions(560, 320)
  .build();
const png64 = Utilities.base64Encode(chart.getBlob().getBytes());
// <img src="data:image/png;base64,...">
```
- Donut “รายจ่ายตามหมวดวันนี้”
- Bar “รายจ่าย 7 วันล่าสุด”
- ต้นทุน: 0 (ไม่ต้องเรียก API ภายนอก), เวลาสร้าง ~1–2 วินาที

### 4.2 โครง PDF ใหม่
```
┌ Header: โลโก้ + “รายงานการเงิน” + วันที่ (พ.ศ.)
├ KPI 4 ช่อง: รายรับวันนี้ / รายจ่ายวันนี้ / สุทธิ / เงินใช้ได้จริง
├ Donut: รายจ่ายตามหมวด (พร้อมตาราง 5 อันดับ + แถบ %)
├ ตารางบัญชี: ชื่อ / ประเภท / คงเหลือ (ตัวเลขชิดขวา)
├ บัตรเครดิต: ใช้ไป/วงเงิน + แถบ прогресс + ครบกำหนด
├ งบประมาณ: ใช้ไป/ตั้งไว้ + แถบ (เตือน ≥80%)
├ ค้างชำระ 30 วัน
└ Footer: สร้างเมื่อ … · MyFinance
```
- เพิ่ม **“เงินใช้ได้จริง (safe to spend)”** = เงินสด/บัญชี − บัตรที่ครบกำหนด 30 วัน − หนี้ถึงกำหนด (สูตรเดียวกับแอป)
- ตัวเลขใช้ `tabular-nums` (PDF รองรับ `font-variant-numeric` ถ้าใช้ฟอนต์ที่มี)

### 4.3 ข้อความ fallback (≤1024 สำหรับ caption)
```
📊 สรุป 28 ธ.ค. 69
รับ +฿1,250 · จ่าย −฿3,480 · สุทธิ −฿2,230
เงินใช้ได้ ฿12,450 · บัตรคงค้าง ฿8,900
งบเดือนนี้ 37% (อาหาร 82% ⚠️)
ดูรายละเอียดในไฟล์แนบ 👇
```
แล้วส่ง PDF เป็น document (แบบเดิม) — ถ้า PDF พังค่อยส่งข้อความเต็ม

## 5. แผน C — ความเสถียร/คุณภาพ

| เรื่อง | ทำอะไร |
|---|---|
| 429 rate limit | อ่าน `retry_after` จาก response แล้ว `Utilities.sleep` แล้ว retry 1 ครั้ง (`tgSend`, `tgSendDocument`) |
| ข้อความรัว | ใช้ `CacheService` รวมการแจ้งเตือนภายใน 3 วินาที: “บันทึก 3 รายการ รวม ฿1,250” |
| ยาวเกิน | ฟังก์ชัน `tgTruncate(text, 3800)` ตัดที่บรรทัดสุดท้าย |
| รูปแบบเงิน | `formatCurrency` เดิม + ตัวย่อ K/M สำหรับที่แคบ |
| หลายคนรับ | `TG_CHAT_IDS` (คั่นด้วย comma) ส่งวนลูป — ยังใช้ `TG_CHAT_ID` เดิมเป็นค่าเริ่มต้น |
| ปุ่มกด | `doPost` → `callback_query` → `answerCallbackQuery` + ทำงาน (undo/เปิดแอป) |
| Log | `Logger.log` + `CacheService` เก็บ error ล่าสุดไว้ดูผ่าน `tgDebug()` |

## 6. ลำดับงาน & เวลา

| ลำดับ | งาน | เวลา |
|---|---|---|
| 1 | `tgCalcBase` เพิ่มยอดเดือน + `tgBalanceAfter` + `tgBudgetOfCategory` | 45 นาที |
| 2 | `tgBuildTxMessage` + ปุ่ม inline + `place_name`/`note_html` | 1.5 ชม. |
| 3 | retry 429 + throttle 3 วิ + truncate | 45 นาที |
| 4 | Charts (donut + bar) ฝังใน PDF | 2 ชม. |
| 5 | จัดหน้า PDF ใหม่ (KPI/แถบ/ตาราง) | 2 ชม. |
| 6 | fallback caption ใหม่ + ทดสอบกับข้อมูลจริง | 1 ชม. |
| 7 | (ถ้าต้องการ) undo ผ่านปุ่ม + หลาย chat | 1.5 ชม. |

## 7. ความเสี่ยง

- `Charts` service มีโควตาต่อวัน (เพียงพอสำหรับ 1–2 ครั้ง/วัน)
- PDF จาก HTML ต้องฝังฟอนต์ (มี `tgEnsureSarabunFont()` แล้ว) — ระวังขนาด base64 โต
- ปุ่ม undo ต้องผูกสิทธิ์กับ chat_id และต้องเช็คว่ารายการยังมีอยู่
- ข้อความ HTML: ถ้าลืม `escapeHtml` ชื่อหมวด/ผู้รับ จะทำให้ทั้งข้อความส่งไม่ผ่าน (Telegram ตอบ 400)
