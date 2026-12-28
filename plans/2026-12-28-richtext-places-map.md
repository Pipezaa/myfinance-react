# แผนงาน 3 เรื่อง — note_html · place_name · แผนที่รายจ่าย

วันที่: 2026-12-28 · **สถานะ: ทำเสร็จแล้วใน 2.6.0** (`Code.gs` commit `8ffbf50` ใน DEV repo)

สิ่งที่ทำจริงต่างจากแผนเล็กน้อย:
- `sanitizeNoteHtml` เป็น allowlist walker ด้วย `DOMParser` (ไม่เพิ่ม dependency) และ `RichNoteView` เลือก HTML ก่อน แล้ว fallback markdown
- ตัวเลือกสถานที่เรียงตามระยะจากประวัติ → โปรด → 10 ค่าเริ่มต้น, ถ้าไม่มีใน 300 ม. เรียก `reverseGeocodePlace` (Google Geocoder) ให้อัตโนมัติ
- แผนที่: ค้นหาแบบ token AND + เก็บ filter ใน URL + `?tx=` deep link + การ์ดกลุ่มมีชื่อสถานที่/ยอดรวม/ปุ่ม "ดูเฉพาะสถานที่นี้"
- ยังไม่ทำ (รอบถัดไป): หน้าจัดการสถานที่โปรดใน Settings (ตอนนี้ใช้ปุ่ม ★ ในฟอร์ม), "ใกล้ฉัน" radius filter, สถิติ Top สถานที่

---

## 0. ภาพรวมการเปลี่ยนข้อมูล (ชีต)

เพิ่ม 2 คอลัมน์ใน `Transactions` (ไม่แตะคอลัมน์เดิม, legacy อ่านต่อได้):

| คอลัมน์ใหม่ | เก็บอะไร | ใครใช้ |
|---|---|---|
| `note_html` | HTML ที่ sanitize แล้ว (จาก markdown-lite หรือ editor ใหม่) | React app (แสดงผล) |
| `place_name` | ชื่อสถานที่ที่ผู้ใช้เลือก/ยืนยัน เช่น "โลตัส รามอินทรา" | ทุกหน้า (React), CSV, ค้นหา |

คอลัมน์เดิม `description` = ข้อความล้วน (คงไว้เป็น source of truth สำหรับ legacy/search/CSV)
คอลัมน์เดิม `latitude` / `longitude` = พิกัด (คงไว้)

**ฝั่ง GAS** ใช้ helper ที่มีอยู่แล้ว `ensureColumn(sheetName, columnName)` (`Code.gs:1294`) — idempotent, เพิ่มหัวคอลัมน์ให้เองถ้ายังไม่มี:

```js
// ใน saveTransaction ก่อนอ่าน headers (ประมาณบรรทัด 995)
ensureColumn(TRANSACTIONS_SHEET, 'split_parent_id')   // ของเดิม
ensureColumn(TRANSACTIONS_SHEET, 'note_html')         // ใหม่
ensureColumn(TRANSACTIONS_SHEET, 'place_name')        // ใหม่
```
ไม่ต้องแก้ logic เขียนแถว เพราะทุกจุด map ด้วย `headers` (`saveRowToSheet:1279`, update path `:1241`)

---

## 1. `note_html` — เก็บรายละเอียดแบบ HTML

### 1.1 ไคลเอนต์
- `src/lib/types.ts` → `Transaction.noteHtml?: string`
- `src/lib/backend.ts`
  - อ่าน: `noteHtml: row.note_html ? unescapeHtml(...) : undefined` (ทั้ง split row `:605` และ row ปกติ `:640`)
  - เขียน: `payload.note_html = input.noteHtml ?? ''` (คู่กับ `payload.description = plainNote(input.note)`)
- `src/lib/richNote.ts`
  - `richNoteToHtml(note): string` — แปลง markdown-lite → HTML (`<p>`, `<strong>`, `<em>`, `<ul><li>`)
  - `sanitizeNoteHtml(html): string` — allowlist walker ด้วย `DOMParser` (ไม่มี dependency): อนุญาต `p, br, strong, b, em, i, u, s, ul, ol, li, a[href^="http"]`; ตัด attribute อื่นทั้งหมด, ตัด `script/style/img/iframe`
- `src/components/common/RichNoteEditor.tsx`
  - คง editor เดิม (markdown-lite) แต่ตอน `onChange` ส่งขึ้นไปทั้ง `plain` และ `html` (คำนวณใน `TransactionDialog`)
  - `RichNoteView` รับ prop `html?: string` → ถ้ามี ใช้ `dangerouslySetInnerHTML` กับผล `sanitizeNoteHtml` เท่านั้น; ถ้าไม่มี fallback markdown เดิม
- `TransactionDialog` เก็บ state `noteHtml` คู่กับ `note`; ตอน submit ส่งทั้งคู่ (แก้ `store.addTransaction/updateTransaction` ให้ส่งผ่าน)
- จุดแสดงผลที่ควรใช้ HTML: `TransactionDetailDialog` (หลัก), `CreditCardDetailDialog`, `Drilldown` row detail — ที่เหลือ (list/toast/CSV) ใช้ `plainNote` ตามเดิม

### 1.2 ความปลอดภัย
- sanitize **ตอนรับเข้า** (จากชีต) เสมอ ไม่ว่าใครเขียน
- ไม่เก็บ `on*` / `style` / `class` ใด ๆ
- legacy app ยังอ่าน `description` (ไม่มีแท็ก) → ไม่มีความเสี่ยงเดิมกลับมา

### 1.3 เทสต์
- `richNote.test.ts`: `richNoteToHtml` (bold/italic/bullet/ผสม), `sanitizeNoteHtml` (ตัด script/onerror/javascript:, เก็บ strong/ul/li)
- `backend.test.ts`: map `note_html` → `noteHtml`

---

## 2. `place_name` — ชื่อสถานที่ + dropdown ใกล้ที่สุด

### 2.1 ข้อมูล
- `Transaction.placeName?: string`
- `Preferences.favoritePlaces?: Array<{ id: string; name: string; latitude?: number; longitude?: number }>` (สูงสุด 10, แก้ใน Settings)

### 2.2 แหล่งรายชื่อสำหรับ dropdown (เรียงตามระยะทาง)
1. **สถานที่ที่เคยใช้** — dedupe จากธุรกรรมเก่า (`placeName` + พิกัด) → ใกล้สุดก่อน
2. **รายการโปรดของผู้ใช้** — จาก `preferences.favoritePlaces`
3. **ค่าเริ่มต้น 10 รายการ** (ไม่มีพิกัด ใช้เป็น label ได้): บ้าน, ที่ทำงาน, ห้าง/เซ็นทรัล, โลตัส/Big C, BTS/MRT, โรงพยาบาล, โรงเรียน/มหาวิทยาลัย, ฟิตเนส, คาเฟ่, ร้านอาหาร
- ถ้าไม่พบอะไรในรัศมี 300 ม. → แสดง "อื่น ๆ (พิมพ์เอง)" เป็นค่าเริ่มต้น
- แสดงระยะทางในตัวเลือก เช่น `โลตัส รามอินทรา · 120 ม.`

### 2.3 UI (`TransactionDialog` ส่วน "ตำแหน่งที่ตั้ง")
- คงปุ่ม GPS + แผนที่ตัวอย่าง (`LocationMap`)
- เพิ่ม combobox "สถานที่" (ค้นหาได้) ใต้แผนที่
  - เมื่อพิกัดเปลี่ยน (GPS หรือปักหมุด) → คำนวณ nearest แล้ว **ตั้งค่าเริ่มต้นให้อัตโนมัติ**
  - ถ้าผู้ใช้แก้ชื่อเอง → ใช้ค่านั้น (trim, จำกัด 120 ตัวอักษร)
- ปุ่ม "ใช้ตำแหน่งนี้เป็นสถานที่โปรด" (เพิ่มเข้า favoritePlaces)
- ต้องขอสิทธิ์ geolocation เฉพาะตอนกดปุ่ม (พฤติกรรมเดิม)

### 2.4 การแสดงผล
- `Transactions` (การ์ดมือถือ + ตาราง desktop): บรรทัดรองแสดง `📍 place_name`
- `TransactionDetailDialog`: header สถานที่ + พิกัด + ลิงก์เปิด Google Maps
- Dashboard "รายการล่าสุด", ปฏิทิน, search palette: ใส่ place ใน haystack/label
- Map report: ใช้ `place_name` เป็นชื่อกลุ่ม/หัวข้อ (แทน description)
- CSV: เพิ่มคอลัมน์ `place`

### 2.5 GAS
- `getMapTransactions` (`Code.gs:5392`) เพิ่ม `place_name` ใน object ที่ส่งกลับ (บรรทัด ~5431)
- ไม่ต้องแก้ logic อื่น

---

## 3. แผนที่รายจ่าย — ปรับ UX

### 3.1 ค้นหา
- เปลี่ยนจาก substring ของ string ต่อกัน → **token AND** (ทุกคำต้องเจอ) ในฟิลด์: place, description(plain), payee, category, account, วันที่ (YYYY-MM-DD), จำนวนเงิน
- เพิ่ม:
  - ชิป "ใกล้ฉัน" (geolocation + radius 1/3/5 กม.)
  - ช่วงเงิน (min/max)
  - ปุ่มล้างตัวกรอง + แสดงจำนวนผลลัพธ์
- เก็บ state ลง URL (`?q=&place=&type=&from=&to=&near=`) → refresh/แชร์กลับมาได้

### 3.2 การแสดงผล
- **แผนที่**: คง cluster ตามพิกัด 3 ตำแหน่ง; เพิ่ม label จำนวนบนหมุด (มีแล้ว) + hover แสดงชื่อสถานที่; ปุ่ม "Fit ทั้งหมด" / "ตำแหน่งฉัน"
- **การ์ดกลุ่ม** (เมื่อคลิกหมุด): เปลี่ยนเป็น bottom sheet บนมือถือ (สูงสุด 70dvh, ลากปิดได้) แสดง:
  - ชื่อสถานที่ + จำนวนรายการ + ยอดรวม
  - รายการย่อย: เวลา, payee/หมวด, จำนวนเงิน → แตะเปิด `TransactionDetailDialog`
  - ปุ่ม "ดูเฉพาะสถานที่นี้" (ตั้ง filter place)
- **แท็บรายการ**: จัดกลุ่มตามวัน, แสดงระยะทางจากตำแหน่งผู้ใช้ (ถ้าอนุญาต), คอลัมน์ place เป็นหลัก
- **แท็บสถิติ** (ใหม่/ปรับ): Top 5 สถานที่ตามยอดใช้จ่าย, Top 5 หมวด, ยอดตามวัน (sparkline)

### 3.3 รายละเอียด/ลิงก์
- เปิดรายการด้วย `?tx=<id>` → เปิด `TransactionDetailDialog` ตรง ๆ (ใช้แชร์ลิงก์ได้)
- ปุ่มใน detail: "เปิดในแผนที่" (Google Maps), "ดูรายการอื่นที่สถานที่นี้"

---

## 4. ลำดับงาน & เวลา

| ลำดับ | งาน | ไฟล์หลัก | เวลา |
|---|---|---|---|
| 1 | GAS: `ensureColumn` 2 คอลัมน์ + `getMapTransactions` ส่ง place | `Code.gs` | 30 นาที |
| 2 | types/backend/mapping + tests | `types.ts`, `backend.ts`, tests | 2 ชม. |
| 3 | `richNoteToHtml` + `sanitizeNoteHtml` + editor ส่ง HTML | `richNote.ts`, `RichNoteEditor.tsx` | 3 ชม. |
| 4 | place picker + preferences + display 8 จุด | `TransactionDialog`, `Settings`, หน้าอื่น | 4–5 ชม. |
| 5 | Map report: search/URL/bottom sheet/สถิติ/ลิงก์ tx | `MapReport.tsx` | 5–6 ชม. |
| 6 | ทดสอบ + version/CHANGELOG + zip | — | 1 ชม. |

## 5. ความเสี่ยง / ข้อควรระวัง

- **ต้อง deploy GAS ก่อน** client ใหม่ (ถ้า client ส่ง `note_html`/`place_name` แต่ชีตยังไม่มีหัวคอลัมน์ → `saveRowToSheet` จะทิ้งค่า; `ensureColumn` แก้ให้อัตโนมัติเมื่อเรียก save ครั้งแรก)
- legacy app จะเห็น 2 คอลัมน์ใหม่เป็นค่าว่าง — ไม่กระทบ
- MySQL/CSV export: เพิ่มคอลัมน์ place ในหัว CSV (ต้องอัปเดต test ถ้ามี)
- Google Maps quota: การ reverse-geocode (ถ้าเปิด) คิดเงิน — ค่าเริ่มต้น **ไม่เรียก** ใช้ nearest จากประวัติก่อน
- ผู้ใช้ที่ไม่อนุญาต geolocation: dropdown ยังทำงานด้วยรายการโปรด/ค่าเริ่มต้น (ไม่มีระยะทาง)
