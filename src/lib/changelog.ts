export interface ChangelogEntry {
  version: string
  date: string
  items: string[]
}

/** Short, user-facing history shown in Settings (full file: CHANGELOG.md). */
export const CHANGELOG_HIGHLIGHTS: ChangelogEntry[] = [
  {
    version: '2.9.2',
    date: '31 ธ.ค. 2026',
    items: [
      'รูปแนบเดียวในรายละเอียดรายการแสดงเป็นกรอบรูปเต็มความกว้าง พื้นหลังภาพเบลอ + badge 1 รูป + hint แตะดูเต็มจอ (ไม่ครอปรูป)',
    ],
  },
  {
    version: '2.9.1',
    date: '31 ธ.ค. 2026',
    items: [
      'รายละเอียดรายการ: รูปแนบหลายรูปแสดงเป็น Photo Deck (กองรูปซ้อน ปัด/ลูกศร/dots) แตะเพื่อเปิด Lightbox',
      'Lightbox เต็มจอแบบ swipe-stack: รูปตามนิ้ว รูปข้าง ๆ โผล่ด้านหลัง สไลด์เข้า-ออกตามทิศ + dots',
      'หน้าหนี้สินใช้ Card Stack แบบเดียวกับบัตรเครดิต (สลับดูแบบรายการได้) + mini stack ใน widget หนี้ถึงกำหนด',
      'แก้พื้นหลัง Lightbox ในธีม Clay/Neumorph ที่โดนสีการ์ดทับจนกลายเป็นสีขาว',
    ],
  },
  {
    version: '2.9.0',
    date: '31 ธ.ค. 2026',
    items: [
      'Card Stack หน้า บัตรเครดิต (ปัด/ลูกศร/dots + สลับเป็นตาราง) + mini stack ใน widget บัตรครบกำหนด และ shared-element ไป dialog',
      'ปัดแถวรายการบนมือถือเพื่อ แก้ไข/ลบ, ลาก handle ปิด bottom sheet, checkbox/switch/ปุ่ม/ขีดล่างมี tactile motion',
      'CountUp ยอดสำคัญทุกหน้า, Progress/Ring วาดเมื่อเลื่อนถึง, กราฟมี donut center pop / bar stagger',
      'แก้เงากราฟไม่แสดงบนมือถือ (ย้าย filter ไปที่ svg root) + เงา/glow ตามธีม',
      'Investments: KPI card แสดงยอดรวมตามตัวกรองประเภทสินทรัพย์แล้ว',
      'Validation shake + ข้อความ error เลื่อนเข้า, แถวที่เพิ่งเพิ่ม/แก้ flash, ธีมมี ambient motion (orb ลอย, Luxury shimmer, Matrix/Neon pulse)',
    ],
  },
  {
    version: '2.8.11',
    date: '30 ธ.ค. 2026',
    items: [
      'การ์ดหลัก (hero) มีรายละเอียดตามธีมทุกจุด: ชิปเงินสด/ลงทุน/บัตร, ช่องรายรับ-รายจ่าย-ออม, ปุ่มเพิ่มรายการ/ดูรายการ, badge กระเป๋า และวงกลมตกแต่ง',
      'Neumorph นูน/บุ๋ม, Clay เป็นเม็ดดินปุย, Matrix/Luxury/Neon มีขอบเรืองแสง, Minimal แบนคมชัด, ธีมอื่น tints ตามสีธีม',
    ],
  },
  {
    version: '2.8.10',
    date: '30 ธ.ค. 2026',
    items: [
      'เงาภายในกราฟตามธีม: โดนัท/แท่ง/เส้น/area/waterfall มี drop-shadow หรือ glow เฉพาะธีม (Neumorph นูนคู่, Clay ปุย, Matrix/Neon เรืองแสง ฯลฯ)',
      'สีกราฟที่ hardcode เป็นสี iOS เปลี่ยนมาใช้ตัวแปรธีมทั้งหมด',
    ],
  },
  {
    version: '2.8.9',
    date: '30 ธ.ค. 2026',
    items: [
      'Clay: card สี/hero ใช้ color-mix ทำขอบไฮไลต์ เงาใน และเงาลอยจากสี accent แทนวงขาวฟุ้ง (โหมดสว่าง/มืด)',
      'Clay: ปุ่ม/กระเบื้องสีสดใช้เงาในโทนดำกลาง ไม่ปนม่วง',
    ],
  },
  {
    version: '2.8.8',
    date: '30 ธ.ค. 2026',
    items: [
      'Neumorph light mode: เงา dialog/popover เป็นเงามืดคมชัดแบบ layered แทนเงาคู่ฟุ้ง ๆ (โหมดมืดคงเดิม)',
    ],
  },
  {
    version: '2.8.7',
    date: '30 ธ.ค. 2026',
    items: [
      'ไล่เก็บทุกธีมที่เหลือ: เงาการ์ดแบบ layered + เส้นไฮไลต์ขอบบน, text-shadow แยก hero/หัวข้อ, สี accent purple/indigo ตามธีม',
      'Minimal เปลี่ยนการ์ดจากเงาจมเป็นเรียบคมชัด, Timber เพิ่มเงาลอยนอกเหนือลายแกะสลัก, Luxury/Matrix/Neon/Cosmic เก็บรายละเอียดเงาตามโทน',
      'โหมดมืด: แก้สี accent ที่มืดเกินไป (Minimal/Forest/Sand/Sakura/Sky/iOS), ปุ่มสีสดใช้ตัวอักษรเข้ม, แท็บ active สว่างกว่าราง',
      'UI กลาง: Sidebar/BottomNav ใช้เงาตามธีม, ฉากหลัง dialog เป็น frost เบาลง',
    ],
  },
  {
    version: '2.8.6',
    date: '29 ธ.ค. 2026',
    items: [
      'แก้ “Failed to fetch dynamically imported module” หลังอัปเดต: โหลดหน้าใหม่ให้อัตโนมัติ 1 ครั้งเมื่อเจอ chunk เก่า',
      'Service Worker ลองโหลดไฟล์ asset ซ้ำอีกครั้ง (กัน 404 ชั่วคราวตอน deploy)',
      'หน้าแจ้งข้อผิดพลาดของ chunk เป็น “มีเวอร์ชันใหม่ของแอป” + ปุ่มโหลดเวอร์ชันใหม่ และล้าง SW/cache ได้ครบ',
    ],
  },
  {
    version: '2.8.5',
    date: '29 ธ.ค. 2026',
    items: [
      'Clay: ปรับทั้งธีมให้เป็นชุดเดียวกัน — การ์ด/ป๊อปอัปมี sheen ปุย, ชิป/กระเบื้อง/ปุ่มเป็นเม็ดดินนูน, ช่องกรอก/รางแท็บเป็นร่องกด',
      'Sidebar/Header/BottomNav เป็นพื้นการ์ดปุย ไร้ gradient/เส้นขอบ พร้อม active pill และ FAB แบบ Clay',
      'ปุ่มทุกสี (รวม outline/secondary) เป็น Clay pad กดยุบ, สวิตช์/checkbox/การ์ดเลือกฟอนต์เข้าชุด',
      'Toast/Dialog footer ใช้พื้นการ์ดเดียวกัน + แก้สี chip โหมดมืด (gray-900) ของ Clay',
    ],
  },
  {
    version: '2.8.4',
    date: '29 ธ.ค. 2026',
    items: [
      'Neumorph: ปรับทุกพื้นผิวให้เป็นชุดเดียวกัน — การ์ด, dialog, popover, dropdown, tooltip, แท็บ, ปุ่ม, ช่องกรอก, สวิตช์, checkbox',
      'Sidebar/Header/BottomNav โปร่งใสไร้เส้นขอบ ใช้ร่องเงาและ pill กด/นูนตามธีม',
      'การ์ดใน Settings/Map/Yearly ใช้การ์ดชุดเดียวกับหน้าอื่น + แก้สี chip โหมดมืด (gray-900)',
      'Toast ตามโหมดมืด/สว่างของแอปทุกธีม + เมนู “เพิ่มเติม” บนมือถือมีระยะขอบแล้ว',
    ],
  },
  {
    version: '2.8.3',
    date: '29 ธ.ค. 2026',
    items: [
      'ปุ่มเลือกแบบอักษรตอบสนองทันที + toast ยืนยัน',
      'ประวัติอัปเดตแสดงเลขเวอร์ชันถูกต้องตามแอป',
    ],
  },
  {
    version: '2.8.2',
    date: '29 ธ.ค. 2026',
    items: [
      'แยก “แบบอักษร” ออกจากธีม (ตามธีม / Sarabun / Prompt / Mali / Sriracha / Source Code Pro)',
      'Header, Sidebar และ BottomNav เปลี่ยนสี/เส้นขอบตามธีม (รวมโหมดมืด)',
      'แก้การ์ด hover ในโหมดมืดของ Neumorph/Clay ที่กลายเป็นสีขาว',
    ],
  },
  {
    version: '2.8.0',
    date: '29 ธ.ค. 2026',
    items: [
      'ธีมใหม่: Neumorph (soft UI) และ Clay (3D ปุย) พร้อมโหมดมืด',
      'สกินเต็ม: ช่องกรอกกดลง ชิปในกำลัง ปุ่มนูน และ hover lift',
    ],
  },
  {
    version: '2.7.4',
    date: '29 ธ.ค. 2026',
    items: ['ลด padding บนมือถือ: main px-3/pt-3, การ์ด p-4, ระยะการ์ดแคบลง'],
  },
  {
    version: '2.7.3',
    date: '29 ธ.ค. 2026',
    items: [
      'แก้ช่อง “อื่น ๆ” ของสถานที่พิมพ์ได้ตัวเดียว',
      'Telegram: ยอดงบ/เดือนคำนวณจริง (ไม่เป็น 0)',
    ],
  },
  {
    version: '2.7.0',
    date: '28 ธ.ค. 2026',
    items: [
      'Telegram: ข้อความแนบยอดคงเหลือ/งบ/เดือน + ปุ่มเปิดแอป และ PDF มีกราฟ donut/bar',
      'คอลัมน์ใหม่ note_html + place_name และ rich text ครอบการลงทุน/ชำระบัตร/ชำระหนี้',
      'สถานที่: เรียงตามระยะ, โหลด Places library on-demand, cache 24 ชม.',
      'ซิงค์ใช้เวลาจากเซิร์ฟเวอร์ — รายการใหม่ไม่หายเพราะนาฬิกาเครื่องคลาดเคลื่อน',
      'ปุ่มชำระบัตรเครดิตกดติดเสมอ + ลิงก์ /transactions?tx=…',
    ],
  },
  {
    version: '2.6.0',
    date: '28 ธ.ค. 2026',
    items: [
      'ช่องบันทึกเป็น rich text เต็ม: หนา/เอียง/ขีดเส้นใต้/ลิสต์/ลิงก์ + สี แบบอักษร และขนาด',
      'เลือกสถานที่ (place_name) ใกล้สุดให้อัตโนมัติ + บันทึกเป็นโปรด',
      'แผนที่รายจ่าย: ค้นหาหลายคำ, เก็บตัวกรองใน URL, การ์ดสถานที่ + ลิงก์ ?tx=',
    ],
  },
  {
    version: '2.5.1',
    date: '27 ธ.ค. 2026',
    items: [
      'ช่อง “บันทึก” ในการ์ดรายการเป็น rich text (หนา/เอียง/ลิสต์ + พรีวิว)',
      'เก็บเป็นข้อความล้วนในชีตเดิม — ค้นหา/CSV/แอปเดิมยังใช้ได้',
    ],
  },
  {
    version: '2.5.0',
    date: '27 ธ.ค. 2026',
    items: [
      'ลำดับวิดเจ็ตตรงกับ grid 2 คอลัมน์',
      'ค้นหา master แล้วเปิดรายการนั้นจริง',
      'ปรับมือถือ: zoom, safe area, 16px inputs, overscroll',
      'theme-color เปลี่ยนตามธีม',
      'command palette เปิด/ปิดทันที, ปิด sheet ลื่นขึ้น',
      'ปุ่ม/รายการค้นหากดแล้วมี feedback, กราฟเคารพ reduced motion',
      'ลากสลับวิดเจ็ตบนเดสก์ท็อปมีอนิเมชันนุ่มขึ้น',
      'แถบเมนูล่างดีไซน์ใหม่: icon ล้วน + ปุ่มเพิ่มรายการลอยกลาง',
      'ข้อมูลตัวอย่าง 12 เดือน + ป้าย “ตัวอย่าง” กดรีเซ็ตได้',
      'ปุ่มชำระบัตรเครดิตกดติดเสมอ, เลือกบัญชีจ่ายที่มียอดพอ',
    ],
  },
  {
    version: '2.4.0',
    date: '26 ธ.ค. 2026',
    items: [
      'ธีมใหม่ Aurora, Sand, Neon',
      'Sidebar ดีไซน์ใหม่ทั้งเดสก์ท็อปและมือถือ',
      'สีหมวดหมู่ 20 สี + สีกำหนดเอง',
      'รายการล่าสุดจับคู่กับปฏิทิน',
    ],
  },
  {
    version: '2.3.0',
    date: '26 ธ.ค. 2026',
    items: [
      'จัดกลุ่มเมนูและเปลี่ยนชื่อหน้าเป็นไทย',
      'Dashboard เป็น responsive grid',
      'ตัวเลือกปีแบบ dropdown + Settings ใหม่',
      'ค้นหาทั้งแอปใน BottomNav และ Notification จัดกลุ่ม',
    ],
  },
  {
    version: '2.2.0',
    date: '25 ธ.ค. 2026',
    items: [
      'ค้นหาทั้งแอปด้วย Ctrl/⌘ K',
      'ชำระหนี้แตกเงินต้น/ดอกเบี้ยรายวันอัตโนมัติ',
      'หน้าจำลองการโปะหนี้',
      'พยากรณ์กระแสเงินสด 30/60/90 วัน',
    ],
  },
  {
    version: '2.1.0',
    date: '25 ธ.ค. 2026',
    items: [
      'รูปโปรไฟล์เก็บในเครื่อง',
      'การ์ดบัตรครบกำหนด/หนี้ถึงกำหนด/เงินใช้ได้จริง/Waterfall',
      'แก้ Year in Review และงบดุลย้อนหลัง',
      'ปรับ shadow/blur/text-shadow รายธีม',
    ],
  },
  {
    version: '2.0.0',
    date: '18 ธ.ค. 2026',
    items: ['React PWA + GAS backend', 'ธีมภาพ 13 ธีม', 'IndexedDB cache + delta sync'],
  },
]
