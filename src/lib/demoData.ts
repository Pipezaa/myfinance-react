/**
 * Demo dataset used when the app runs without the Apps Script backend.
 *
 * Everything here is generated from a fixed seed so the demo looks identical on
 * every device and every reload — numbers, notes and bill amounts included.
 * It covers ~12 months of activity so every report, chart, forecast, budget and
 * map has something meaningful to show.
 */
import { addMonths, currentMonthKey, toISODate } from './format'
import type {
  Account,
  AppState,
  Asset,
  AssetValue,
  Budget,
  Category,
  InvestmentTx,
  Liability,
  LiabilityPayment,
  Payee,
  Preferences,
  Tag,
  Transaction,
} from './types'

const SEED = 20261227
const MONTHS = 12

/** Small deterministic PRNG (mulberry32) — no dependency, no Math.random. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (value: number) => String(value).padStart(2, '0')

/** Places used by the map report demo. */
const PLACES = [
  { name: 'สยามพารากอน', latitude: 13.7466, longitude: 100.5347 },
  { name: 'เซ็นทรัลลาดพร้าว', latitude: 13.8162, longitude: 100.5608 },
  { name: 'อโศก', latitude: 13.7373, longitude: 100.56 },
  { name: 'ตลาดนัดจตุจักร', latitude: 13.7999, longitude: 100.5502 },
  { name: 'สีลม', latitude: 13.7246, longitude: 100.529 },
  { name: 'บางนา', latitude: 13.6684, longitude: 100.6045 },
  { name: 'รังสิต', latitude: 13.9648, longitude: 100.6053 },
  { name: 'ทองหล่อ', latitude: 13.7326, longitude: 100.583 },
]

export const DEMO_DISPLAY_NAME = 'คุณตัวอย่าง'

export function buildDemoState(now = new Date()): AppState {
  const rand = mulberry32(SEED)
  const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min
  const money = (min: number, max: number, step = 10) => Math.round(int(min, max) / step) * step
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]

  const monthStart = (offset: number) => addMonths(new Date(now.getFullYear(), now.getMonth(), 1), offset)
  /** yyyy-mm-ddThh:mm, clamped so the current month never contains future rows. */
  const stamp = (offset: number, day: number, hour = 12, minute = 0) => {
    const base = monthStart(offset)
    const daysInMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
    const maxDay = offset === 0 ? Math.max(1, now.getDate()) : daysInMonth
    const safeDay = Math.min(day, daysInMonth, maxDay)
    return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(safeDay)}T${pad(hour)}:${pad(minute)}`
  }
  const dayOffset = (days: number, hour = 12) => {
    const value = new Date(now)
    value.setDate(value.getDate() + days)
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(hour)}:00`
  }

  const accounts: Account[] = [
    {
      id: 'acc-cash',
      name: 'เงินสดในกระเป๋า',
      type: 'cash',
      status: 'Active',
      initialBalance: 12500,
      gradient: 'from-blue-600 to-blue-800',
      notes: 'เงินสดใช้จ่ายรายวัน',
    },
    {
      id: 'acc-bank',
      name: 'บัญชีเงินเดือน กสิกรไทย',
      type: 'bank',
      status: 'Active',
      initialBalance: 62400,
      gradient: 'from-emerald-600 to-emerald-800',
      notes: 'รับเงินเดือนและจ่ายบิล',
    },
    {
      id: 'acc-savings',
      name: 'ออมทรัพย์ SCB',
      type: 'savings',
      status: 'Active',
      initialBalance: 186500,
      gradient: 'from-purple-600 to-purple-800',
      notes: 'เงินสำรองฉุกเฉิน',
    },
    {
      id: 'acc-card',
      name: 'บัตรเครดิต TMB',
      type: 'credit',
      status: 'Active',
      initialBalance: 0,
      creditLimit: 100000,
      cutoffDay: 18,
      dueDay: 25,
      gradient: 'from-sky-600 to-indigo-800',
    },
    {
      id: 'acc-card2',
      name: 'บัตรเครดิต SCB',
      type: 'credit',
      status: 'Active',
      initialBalance: 0,
      creditLimit: 150000,
      cutoffDay: 23,
      dueDay: 28,
      gradient: 'from-fuchsia-600 to-purple-800',
    },
    {
      id: 'acc-invest',
      name: 'บัญชีหลักทรัพย์',
      type: 'investment',
      status: 'Active',
      initialBalance: 32000,
      gradient: 'from-cyan-500 to-blue-700',
      notes: 'พอร์ตลงทุนระยะยาว',
    },
  ]

  const expenseCategories: Array<[string, string, string, string]> = [
    ['อาหาร', '🍜', '#007aff', 'ค่าอาหารและเครื่องดื่ม'],
    ['ขนส่ง', '🚌', '#34c759', 'เดินทางและคมนาคม'],
    ['ช้อปปิ้ง', '🛍️', '#af52de', 'สินค้าและของใช้'],
    ['บันเทิง', '🎬', '#ff9f0a', 'ภาพยนตร์และสตรีมมิ่ง'],
    ['ที่อยู่อาศัย', '🏠', '#5856d6', 'ค่าเช่าและค่าส่วนกลาง'],
    ['ค่าสาธารณูปโภค', '💡', '#5ac8fa', 'น้ำ ไฟ อินเทอร์เน็ต'],
    ['สุขภาพ', '💊', '#ff2d55', 'ยาและการรักษา'],
    ['ดอกเบี้ยจ่าย', '💸', '#ff3b30', 'ดอกเบี้ยจ่ายจากเงินกู้/บัตร'],
    ['การศึกษา', '📚', '#ffcc00', 'คอร์สและหนังสือ'],
    ['เดินทาง', '✈️', '#0ea5e9', 'ทริปและตั๋วเครื่องบิน'],
    ['ของใช้ในบ้าน', '🧺', '#14b8a6', 'ของใช้และทำความสะอาด'],
    ['อื่นๆ', '📦', '#8e8e93', 'รายจ่ายเบ็ดเตล็ด'],
  ]
  const incomeCategories: Array<[string, string, string, string]> = [
    ['เงินเดือน', '💼', '#34c759', 'รายได้ประจำ'],
    ['โบนัส', '🎁', '#30d158', 'โบนัสและรางวัล'],
    ['ดอกเบี้ย', '🏦', '#5ac8fa', 'ดอกเบี้ยรับ'],
    ['เงินปันผล', '📈', '#5856d6', 'เงินปันผลจากการลงทุน'],
    ['รายได้อื่นๆ', '💰', '#8e8e93', 'รายได้เสริม'],
  ]

  const categories: Category[] = [
    ...expenseCategories.map(([name, icon, color, notes]) => ({
      id: `cat-${name}`,
      name,
      type: 'expense' as const,
      status: 'Active' as const,
      icon,
      color,
      notes,
    })),
    ...incomeCategories.map(([name, icon, color, notes]) => ({
      id: `cat-${name}`,
      name,
      type: 'income' as const,
      status: 'Active' as const,
      icon,
      color,
      notes,
    })),
  ]

  const assets: Asset[] = [
    { id: 'asset-set50', name: 'หุ้น SET50', type: 'หุ้น', symbol: 'SET:SET50', status: 'Active', notes: 'กองทุนรวมดัชนี SET50' },
    { id: 'asset-fund', name: 'กองทุนรวมผสม', type: 'กองทุน', symbol: 'K-SELECT', status: 'Active' },
    { id: 'asset-bond', name: 'พันธบัตรรัฐบาล', type: 'พันธบัตร', status: 'Active' },
    { id: 'asset-gold', name: 'ทองคำแท่ง', type: 'ทองคำ', symbol: 'XAU', status: 'Active' },
    { id: 'asset-reit', name: 'REITs', type: 'อสังหาริมทรัพย์', symbol: 'SET:FTREIT', status: 'Active' },
    { id: 'asset-btc', name: 'Bitcoin', type: 'คริปโต', symbol: 'BTC', status: 'Active' },
  ]

  const payees: Payee[] = [
    { id: 'pay-salary', name: 'บริษัทที่ทำงาน', status: 'Active' },
    { id: 'pay-landlord', name: 'เจ้าของอพาร์ทเมนต์', status: 'Active' },
    { id: 'pay-electric', name: 'การไฟฟ้านครหลวง', status: 'Active' },
    { id: 'pay-water', name: 'การประปานครหลวง', status: 'Active' },
    { id: 'pay-internet', name: 'AIS Fibre', status: 'Active' },
    { id: 'pay-netflix', name: 'Netflix', status: 'Active' },
    { id: 'pay-spotify', name: 'Spotify', status: 'Active' },
    { id: 'pay-bigc', name: 'Big C', status: 'Active' },
    { id: 'pay-lotus', name: 'โลตัส', status: 'Active' },
    { id: 'pay-grab', name: 'Grab', status: 'Active' },
    { id: 'pay-transit', name: 'BTS / MRT', status: 'Active' },
    { id: 'pay-cafe', name: 'ร้านกาแฟ', status: 'Active' },
    { id: 'pay-restaurant', name: 'ร้านอาหารตามสั่ง', status: 'Active' },
    { id: 'pay-lazada', name: 'Lazada', status: 'Active' },
    { id: 'pay-shopee', name: 'Shopee', status: 'Active' },
    { id: 'pay-hospital', name: 'โรงพยาบาลกรุงเทพ', status: 'Active' },
    { id: 'pay-course', name: 'คอร์สออนไลน์', status: 'Active' },
    { id: 'pay-airline', name: 'สายการบิน', status: 'Active' },
  ]

  const tags: Tag[] = [
    { id: 'tag-essential', name: 'จำเป็น', status: 'Active' },
    { id: 'tag-luxury', name: 'ฟุ่มเฟือย', status: 'Active' },
    { id: 'tag-family', name: 'ครอบครัว', status: 'Active' },
    { id: 'tag-work', name: 'งาน', status: 'Active' },
    { id: 'tag-invest', name: 'ลงทุน', status: 'Active' },
    { id: 'tag-tax', name: 'ลดหย่อนภาษี', status: 'Active' },
  ]

  const transactions: Transaction[] = []
  let txSeq = 0
  const addTx = (tx: Omit<Transaction, 'id'>) => {
    txSeq += 1
    transactions.push({ id: `demo-tx-${String(txSeq).padStart(4, '0')}`, ...tx })
  }

  const currentMonth = monthStart(0).getMonth()
  const salary = 45000

  for (let offset = -(MONTHS - 1); offset <= 0; offset += 1) {
    const month = monthStart(offset).getMonth()
    // The current month is only partly billed — card rows stay unpaid.
    const isCurrent = offset === 0

    addTx({
      date: stamp(offset, 25, 8, 30),
      type: 'income',
      accountId: 'acc-bank',
      categoryId: 'cat-เงินเดือน',
      payeeId: 'pay-salary',
      tagIds: ['tag-work'],
      amount: salary + (month >= 5 && offset > -6 ? 2500 : 0),
      note: `เงินเดือน ${month === currentMonth ? 'เดือนนี้' : ''}`.trim(),
      isPaid: true,
    })

    if (month === 11) {
      addTx({
        date: stamp(offset, 20, 10),
        type: 'income',
        accountId: 'acc-bank',
        categoryId: 'cat-โบนัส',
        payeeId: 'pay-salary',
        amount: 38000,
        note: 'โบนัสประจำปี',
        isPaid: true,
      })
    }

    addTx({
      date: stamp(offset, 1, 9),
      type: 'expense',
      accountId: 'acc-bank',
      categoryId: 'cat-ที่อยู่อาศัย',
      payeeId: 'pay-landlord',
      tagIds: ['tag-essential'],
      amount: 8500,
      note: 'ค่าเช่าอพาร์ทเมนต์',
      isPaid: true,
    })

    addTx({
      date: stamp(offset, 8, 10),
      type: 'expense',
      accountId: 'acc-bank',
      categoryId: 'cat-ค่าสาธารณูปโภค',
      payeeId: 'pay-electric',
      tagIds: ['tag-essential'],
      amount: money(1500, 2400),
      note: 'ค่าไฟฟ้า',
      isPaid: true,
    })
    addTx({
      date: stamp(offset, 9, 10),
      type: 'expense',
      accountId: 'acc-bank',
      categoryId: 'cat-ค่าสาธารณูปโภค',
      payeeId: 'pay-water',
      tagIds: ['tag-essential'],
      amount: money(110, 260, 5),
      note: 'ค่าน้ำประปา',
      isPaid: true,
    })
    addTx({
      date: stamp(offset, 10, 10),
      type: 'expense',
      accountId: 'acc-card',
      categoryId: 'cat-ค่าสาธารณูปโภค',
      payeeId: 'pay-internet',
      tagIds: ['tag-essential'],
      amount: 599,
      note: 'อินเทอร์เน็ตบ้าน',
      isPaid: !isCurrent,
    })

    // Subscriptions
    addTx({
      date: stamp(offset, 12, 20),
      type: 'expense',
      accountId: 'acc-card',
      categoryId: 'cat-บันเทิง',
      payeeId: 'pay-netflix',
      tagIds: ['tag-luxury'],
      amount: 419,
      note: 'Netflix รายเดือน',
      isPaid: !isCurrent,
    })
    addTx({
      date: stamp(offset, 14, 20),
      type: 'expense',
      accountId: 'acc-card',
      categoryId: 'cat-บันเทิง',
      payeeId: 'pay-spotify',
      tagIds: ['tag-luxury'],
      amount: 129,
      note: 'Spotify Premium',
      isPaid: !isCurrent,
    })

    // Groceries
    for (const day of [5, 13, 21]) {
      const place = pick(PLACES)
      addTx({
        date: stamp(offset, day, 18),
        type: 'expense',
        accountId: rand() > 0.5 ? 'acc-cash' : 'acc-bank',
        categoryId: 'cat-อาหาร',
        payeeId: rand() > 0.5 ? 'pay-bigc' : 'pay-lotus',
        tagIds: ['tag-essential', 'tag-family'],
        amount: money(420, 1450),
        note: `ซื้อของเข้าบ้าน • ${place.name}`,
        isPaid: true,
        latitude: place.latitude,
        longitude: place.longitude,
        placeName: place.name,
      })
    }

    // Meals out
    for (let i = 0; i < 5; i += 1) {
      const place = pick(PLACES)
      const onCard = rand() > 0.55
      addTx({
        date: stamp(offset, int(2, 27), int(11, 20)),
        type: 'expense',
        accountId: onCard ? 'acc-card' : 'acc-cash',
        categoryId: 'cat-อาหาร',
        payeeId: rand() > 0.5 ? 'pay-restaurant' : 'pay-cafe',
        amount: money(95, 640, 5),
        note: `มื้ออาหาร • ${place.name}`,
        isPaid: onCard ? !isCurrent : true,
        latitude: onCard ? undefined : place.latitude,
        longitude: onCard ? undefined : place.longitude,
        placeName: onCard ? undefined : place.name,
      })
    }

    // Commute
    for (let i = 0; i < 4; i += 1) {
      addTx({
        date: stamp(offset, int(2, 26), int(7, 9)),
        type: 'expense',
        accountId: 'acc-bank',
        categoryId: 'cat-ขนส่ง',
        payeeId: 'pay-transit',
        tagIds: ['tag-essential', 'tag-work'],
        amount: money(45, 90, 1),
        note: 'BTS ไปทำงาน',
        isPaid: true,
      })
    }
    if (rand() > 0.4) {
      addTx({
        date: stamp(offset, int(6, 24), int(18, 22)),
        type: 'expense',
        accountId: 'acc-cash',
        categoryId: 'cat-ขนส่ง',
        payeeId: 'pay-grab',
        amount: money(90, 320),
        note: 'Grab กลับบ้าน',
        isPaid: true,
      })
    }

    // Shopping
    for (let i = 0; i < 2; i += 1) {
      if (rand() > 0.75) continue
      const place = pick(PLACES)
      addTx({
        date: stamp(offset, int(3, 26), int(12, 21)),
        type: 'expense',
        accountId: 'acc-card2',
        categoryId: 'cat-ช้อปปิ้ง',
        payeeId: rand() > 0.5 ? 'pay-lazada' : 'pay-shopee',
        tagIds: ['tag-luxury'],
        amount: money(320, 3200),
        note: `ช้อปออนไลน์ • ${place.name}`,
        isPaid: !isCurrent,
      })
    }

    // Occasional health / education / trip
    if (offset % 3 === 0) {
      addTx({
        date: stamp(offset, int(6, 20), 11),
        type: 'expense',
        accountId: 'acc-bank',
        categoryId: 'cat-สุขภาพ',
        payeeId: 'pay-hospital',
        tagIds: ['tag-essential'],
        amount: money(900, 2600),
        note: 'ตรวจสุขภาพประจำปี',
        isPaid: true,
      })
    }
    if (offset % 4 === 0) {
      addTx({
        date: stamp(offset, int(4, 18), 20),
        type: 'expense',
        accountId: 'acc-card',
        categoryId: 'cat-การศึกษา',
        payeeId: 'pay-course',
        amount: money(1200, 2800),
        note: 'คอร์สเรียนออนไลน์',
        isPaid: !isCurrent,
      })
    }
    if (offset === -5 || offset === 0) {
      addTx({
        date: stamp(offset, int(8, 16), 9),
        type: 'expense',
        accountId: 'acc-card2',
        categoryId: 'cat-เดินทาง',
        payeeId: 'pay-airline',
        tagIds: ['tag-luxury', 'tag-family'],
        amount: money(3800, 9800),
        note: 'ตั๋วเครื่องบินไปเที่ยว',
        isPaid: !isCurrent,
      })
    }

    // Move money to savings, then pay the card bill.
    addTx({
      date: stamp(offset, 26, 9),
      type: 'transfer',
      accountId: 'acc-bank',
      toAccountId: 'acc-savings',
      amount: 5000,
      note: 'โอนเข้าบัญชีออมทรัพย์',
      isPaid: true,
    })
    addTx({
      date: stamp(offset, 27, 10),
      type: 'transfer',
      accountId: 'acc-bank',
      toAccountId: 'acc-card',
      amount: money(6000, 11000),
      note: 'ชำระบัตรเครดิต TMB',
      isPaid: true,
    })

    // Pay a liability instalment every month.
    if (offset !== -7) {
      addTx({
        date: stamp(offset, 15, 10),
        type: 'expense',
        accountId: 'acc-bank',
        categoryId: 'cat-ดอกเบี้ยจ่าย',
        tagIds: ['tag-essential'],
        amount: 9100,
        note: 'ค่างวดรถยนต์',
        isPaid: true,
      })
    }
  }

  // Installments: a 6-month phone and a 3-month laptop, both still running.
  const addInstallment = (
    parentId: string,
    label: string,
    accountId: string,
    monthly: number,
    total: number,
    startOffset: number
  ) => {
    for (let index = 0; index < total; index += 1) {
      const offset = startOffset + index
      if (offset > 0) break
      txSeq += 1
      transactions.push({
        id: `demo-tx-${String(txSeq).padStart(4, '0')}`,
        date: stamp(offset, 15, 10),
        type: 'expense',
        accountId,
        categoryId: 'cat-ช้อปปิ้ง',
        payeeId: `pay-${index % 2 === 0 ? 'lazada' : 'shopee'}`,
        amount: monthly,
        note: `${label} (${index + 1}/${total})`,
        isPaid: offset < 0,
        installmentParentId: parentId,
        installmentNo: index + 1,
        installmentTotal: total,
      })
    }
  }
  addInstallment('inst-phone', 'โทรศัพท์มือถือ', 'acc-card', 4000, 6, -4)
  addInstallment('inst-laptop', 'โน้ตบุ๊กทำงาน', 'acc-card2', 6500, 3, -1)

  // A couple of very recent rows so the dashboard "ล่าสุด" list looks alive.
  addTx({
    date: dayOffset(-1, 19),
    type: 'expense',
    accountId: 'acc-cash',
    categoryId: 'cat-อาหาร',
    payeeId: 'pay-restaurant',
    tagIds: ['tag-essential'],
    amount: 185,
    note: 'ข้าวเย็น',
    isPaid: true,
  })
  addTx({
    date: dayOffset(0, 8),
    type: 'expense',
    accountId: 'acc-cash',
    categoryId: 'cat-อาหาร',
    payeeId: 'pay-cafe',
    amount: 75,
    note: 'กาแฟเช้า',
    isPaid: true,
  })

  // ── Investments ────────────────────────────────────────────────────────────
  const investmentTransactions: InvestmentTx[] = []
  let invSeq = 0
  const addInv = (tx: Omit<InvestmentTx, 'id'>) => {
    invSeq += 1
    investmentTransactions.push({ id: `demo-inv-${String(invSeq).padStart(3, '0')}`, ...tx })
  }

  const buyPlan: Array<[string, number, number, string]> = [
    ['asset-set50', 10, 5200, 'acc-invest'],
    ['asset-fund', 2000, 10, 'acc-savings'],
    ['asset-gold', 1, 15800, 'acc-bank'],
  ]
  for (let offset = -(MONTHS - 1); offset <= 0; offset += 1) {
    if (offset % 2 !== 0) continue
    const [assetId, units, price, cashAccountId] = buyPlan[Math.abs(offset / 2) % buyPlan.length]
    addInv({
      date: stamp(offset, 5, 10),
      assetId,
      cashAccountId,
      type: 'Buy',
      units,
      price,
      fees: Math.round(units * price * 0.0015),
      amount: Math.round(units * price * 1.0015),
      note: 'ซื้อแบบ DCA ราย 2 เดือน',
    })
  }
  addInv({
    date: stamp(-6, 12, 10),
    assetId: 'asset-bond',
    cashAccountId: 'acc-savings',
    type: 'Buy',
    units: 50,
    price: 1000,
    fees: 0,
    amount: 50000,
    note: 'ซื้อพันธบัตรรัฐบาล',
  })
  addInv({
    date: stamp(-3, 12, 10),
    assetId: 'asset-reit',
    cashAccountId: 'acc-bank',
    type: 'Buy',
    units: 4000,
    price: 10.2,
    fees: 40,
    amount: 40840,
    note: 'ซื้อ REITs',
  })
  addInv({
    date: stamp(-2, 12, 10),
    assetId: 'asset-btc',
    cashAccountId: 'acc-bank',
    type: 'Buy',
    units: 0.012,
    price: 1180000,
    fees: 35,
    amount: 14195,
    note: 'ซื้อ Bitcoin',
  })
  for (const offset of [-9, -6, -3, 0]) {
    addInv({
      date: stamp(offset, 18, 10),
      assetId: 'asset-set50',
      cashAccountId: 'acc-invest',
      type: 'Dividend',
      units: 0,
      price: 0,
      fees: 0,
      amount: money(700, 1400, 10),
      note: 'เงินปันผล SET50',
    })
  }

  // ── Price history (per unit) ───────────────────────────────────────────────
  const assetValues: AssetValue[] = []
  let valSeq = 0
  const priceHistory: Array<[string, number, number]> = [
    ['asset-set50', 4300, 0.019],
    ['asset-fund', 8.9, 0.012],
    ['asset-bond', 998, 0.001],
    ['asset-gold', 14200, 0.024],
    ['asset-reit', 10.6, 0.004],
    ['asset-btc', 780000, 0.055],
  ]
  priceHistory.forEach(([assetId, start, growth]) => {
    for (let index = 0; index < MONTHS; index += 1) {
      const drift = 1 + growth * index + (rand() - 0.5) * 0.05
      const value = assetId === 'asset-btc' ? Math.round(start * drift / 100) * 100 : Math.round(start * drift * 100) / 100
      valSeq += 1
      assetValues.push({
        id: `demo-val-${String(valSeq).padStart(3, '0')}`,
        assetId,
        date: toISODate(monthStart(index - (MONTHS - 1))),
        value,
      })
    }
  })

  // ── Liabilities with repayment history ────────────────────────────────────
  const liabilityPayments = (
    liabilityId: string,
    monthly: number,
    rate: number,
    balance: number,
    dueDay: number,
    accountId: string
  ): LiabilityPayment[] => {
    const payments: LiabilityPayment[] = []
    let remaining = balance
    for (let offset = -(MONTHS - 1); offset <= 0; offset += 1) {
      const interest = Math.round((remaining * (rate / 100)) / 12)
      const principal = Math.max(0, monthly - interest)
      remaining = Math.max(0, remaining - principal)
      payments.push({
        id: `demo-liapay-${liabilityId}-${offset + 100}`,
        date: stamp(offset, dueDay, 10),
        amount: monthly,
        principal,
        interest,
        accountId,
        note: 'ชำระค่างวด',
      })
    }
    return payments
  }

  const liabilities: Liability[] = [
    {
      id: 'lia-home',
      name: 'สินเชื่อที่อยู่อาศัย',
      type: 'mortgage',
      status: 'Active',
      principal: 3200000,
      remaining: 2450000,
      rate: 4.5,
      monthly: 16200,
      dueDay: 1,
      startDate: toISODate(addMonths(now, -48)),
      notes: 'ธนาคารกสิกรไทย • ดอกเบี้ยคงที่',
      payments: liabilityPayments('lia-home', 16200, 4.5, 2840000, 1, 'acc-bank'),
    },
    {
      id: 'lia-car',
      name: 'สินเชื่อรถยนต์',
      type: 'auto',
      status: 'Active',
      principal: 620000,
      remaining: 285000,
      rate: 3.9,
      monthly: 9100,
      dueDay: 15,
      startDate: toISODate(addMonths(now, -26)),
      payments: liabilityPayments('lia-car', 9100, 3.9, 430000, 15, 'acc-bank'),
    },
    {
      id: 'lia-study',
      name: 'กู้ยืมเพื่อการศึกษา',
      type: 'education',
      status: 'Active',
      principal: 180000,
      remaining: 62000,
      rate: 1.5,
      monthly: 3000,
      dueDay: 10,
      startDate: toISODate(addMonths(now, -40)),
      payments: liabilityPayments('lia-study', 3000, 1.5, 95000, 10, 'acc-savings'),
    },
    {
      id: 'lia-personal',
      name: 'สินเชื่อส่วนบุคคล',
      type: 'personal',
      status: 'Inactive',
      principal: 150000,
      remaining: 0,
      rate: 12,
      monthly: 0,
      dueDay: 5,
      notes: 'ปิดบัญชีแล้ว',
      startDate: toISODate(addMonths(now, -60)),
      payments: [],
    },
  ]

  // ── Budgets for this month and the two before ─────────────────────────────
  const budgets: Budget[] = []
  const budgetPlan: Array<[string, number]> = [
    ['cat-อาหาร', 12000],
    ['cat-ขนส่ง', 3000],
    ['cat-ช้อปปิ้ง', 6000],
    ['cat-บันเทิง', 2500],
    ['cat-ค่าสาธารณูปโภค', 3500],
    ['cat-ที่อยู่อาศัย', 9000],
  ]
  for (const offset of [-2, -1, 0]) {
    budgetPlan.forEach(([categoryId, amount], index) => {
      budgets.push({
        id: `demo-budget-${offset + 10}-${index}`,
        categoryId,
        amount,
        period: currentMonthKey(monthStart(offset)),
      })
    })
  }

  const preferences: Preferences = {
    displayName: DEMO_DISPLAY_NAME,
    email: 'demo@mywealth.app',
    phone: '080-000-0000',
    currency: 'THB',
    dateFormat: 'DD/MM/YYYY',
    language: 'th',
    savingsGoal: 25,
    notifications: { cardDue: true, budget: true, weekly: true, goal: true, marketing: false },
    widgets: {
      hero: true,
      bank: true,
      quick: true,
      stats: true,
      budget: true,
      charts: true,
      calendar: true,
      cards: true,
      recent: true,
      creditDue: true,
      liabilityDue: true,
      safeToSpend: true,
      forecast: true,
      waterfall: true,
    },
    widgetOrder: [
      'hero',
      'bank',
      'quick',
      'stats',
      'creditDue',
      'liabilityDue',
      'safeToSpend',
      'forecast',
      'budget',
      'charts',
      'waterfall',
      'calendar',
      'recent',
      'cards',
    ],
  }

  return {
    accounts,
    categories,
    assets,
    payees,
    tags,
    liabilities,
    budgets,
    transactions,
    investmentTransactions,
    assetValues,
    preferences,
  }
}
