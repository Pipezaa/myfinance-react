export interface ChangelogEntry {
  version: string
  date: string
  items: string[]
}

/** Short, user-facing history shown in Settings (full file: CHANGELOG.md). */
export const CHANGELOG_HIGHLIGHTS: ChangelogEntry[] = [
  {
    version: '2.6.0',
    date: '28 ธ.ค. 2026',
    items: [
      'เก็บรายละเอียดแบบ HTML (note_html) + ข้อความล้วนคู่กัน',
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
