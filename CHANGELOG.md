# Changelog

ประวัติการแก้ไขของ MyWealth (React PWA) — ใช้รูปแบบเดียวกับ [Keep a Changelog](https://keepachangelog.com/th/1.1.0/)

## วิธีอัปเดตเวอร์ชัน

1. แก้ `APP_VERSION` ใน `src/lib/version.ts`
2. แก้ `version` ใน `package.json` ให้ตรงกัน
3. เพิ่มรายการใหม่ในไฟล์นี้ (วันที่ + Added / Changed / Fixed)
4. แสดงเวอร์ชันใน Sidebar และ Settings อ่านจาก `APP_VERSION` อัตโนมัติ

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
