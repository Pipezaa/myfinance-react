import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { addMonths, currentMonthKey, formatMoney, toISODate } from './format'
import { backend, fetchAssetValues, fetchState } from './backend'
import { idbGet, idbSet } from './idb'
import { PageSkeleton } from '@/components/common/Skeleton'
import {
  CATEGORY_COLORS,
  DEFAULT_CATEGORY_COLORS,
  DEFAULT_CATEGORY_ICONS,
  type Account,
  type AppState,
  type Asset,
  type AssetValue,
  type Budget,
  type Category,
  type InvestmentTx,
  type Liability,
  type NewLoanInput,
  type Payee,
  type Preferences,
  type Tag,
  type Transaction,
} from './types'

const STORAGE_KEY = 'myfin.react.state.v7'
const PREFS_KEY = 'myfin.react.prefs.v1'
const LIVE_CACHE_KEY = 'myfin:live-state:v4'
/** One-time full sync so cached transactions gain the server `timestamp` field. */
const RECORDED_AT_SYNC_KEY = 'myfin:recorded-at-sync'
/** Price history (assetValues) is fetched per asset, so track when it was last pulled. */
const ASSET_VALUES_SYNC_KEY = 'myfin:asset-values-sync'
const ASSET_VALUES_TTL_MS = 6 * 60 * 60 * 1000

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function datetime(date: Date, hour = 12, minute = 0): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function seed(): AppState {
  const now = new Date()
  const day = (offset: number, hour = 12) => {
    const value = new Date(now)
    value.setDate(value.getDate() + offset)
    return datetime(value, hour)
  }
  const prevMonthDate = addMonths(now, -1)
  const prev = (dayOfMonth: number) =>
    datetime(new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), dayOfMonth), 11)
  const lastYear = (month: number, dayOfMonth: number) =>
    datetime(new Date(now.getFullYear() - 1, month, dayOfMonth), 11)

  const accounts: Account[] = [
    { id: 'acc-cash', name: 'เงินสด', type: 'cash', status: 'Active', initialBalance: 25000, gradient: 'from-blue-600 to-blue-800' },
    { id: 'acc-bank', name: 'บัญชีเงินฝาก', type: 'bank', status: 'Active', initialBalance: 78000, gradient: 'from-emerald-600 to-emerald-800' },
    { id: 'acc-savings', name: 'บัญชีออมทรัพย์', type: 'savings', status: 'Active', initialBalance: 152000, gradient: 'from-purple-600 to-purple-800' },
    { id: 'acc-card', name: 'บัตรเครดิต กรุงไทย', type: 'credit', status: 'Active', initialBalance: 0, creditLimit: 100000, cutoffDay: 20, dueDay: 25, gradient: 'from-sky-600 to-indigo-800' },
    { id: 'acc-card2', name: 'บัตรเครดิต ไทยพาณิชย์', type: 'credit', status: 'Active', initialBalance: 0, creditLimit: 200000, cutoffDay: 25, dueDay: 28, gradient: 'from-fuchsia-600 to-purple-800' },
    { id: 'acc-invest', name: 'บัญชีหลักทรัพย์', type: 'investment', status: 'Active', initialBalance: 30000, gradient: 'from-cyan-500 to-blue-700' },
  ]

  const expenseCats: Array<[string, string, string, string]> = [
    ['อาหาร', '🍜', '#007aff', 'ค่าอาหารและเครื่องดื่ม'],
    ['ขนส่ง', '🚌', '#34c759', 'เดินทางและคมนาคม'],
    ['ช้อปปิ้ง', '🛍️', '#af52de', 'สินค้าและของใช้'],
    ['บันเทิง', '🎬', '#ff9f0a', 'ภาพยนตร์และสตรีมมิ่ง'],
    ['ที่อยู่อาศัย', '🏠', '#5856d6', 'ค่าเช่าและค่าส่วนกลาง'],
    ['ค่าสาธารณูปโภค', '💡', '#5ac8fa', 'น้ำ ไฟ อินเทอร์เน็ต'],
    ['สุขภาพ', '💊', '#ff2d55', 'ยาและการรักษา'],
    ['ดอกเบี้ยจ่าย', '💸', '#ff3b30', 'ดอกเบี้ยจ่ายจากเงินกู้/บัตร'],
    ['การศึกษา', '📚', '#ffcc00', 'คอร์สและหนังสือ'],
    ['อื่นๆ', '📦', '#8e8e93', 'รายจ่ายเบ็ดเตล็ด'],
  ]
  const incomeCats: Array<[string, string, string, string]> = [
    ['เงินเดือน', '💼', '#34c759', 'รายได้ประจำ'],
    ['โบนัส', '🎁', '#30d158', 'โบนัสและรางวัล'],
    ['ดอกเบี้ย', '🏦', '#5ac8fa', 'ดอกเบี้ยรับ'],
    ['เงินปันผล', '📈', '#5856d6', 'เงินปันผลจากการลงทุน'],
    ['รายได้อื่นๆ', '💰', '#8e8e93', 'รายได้เสริม'],
  ]

  const categories: Category[] = [
    ...expenseCats.map(([name, icon, color, notes]) => ({
      id: `cat-${name}`,
      name,
      type: 'expense' as const,
      status: 'Active' as const,
      icon,
      color,
      notes,
    })),
    ...incomeCats.map(([name, icon, color, notes]) => ({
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
    { id: 'pay-supermarket', name: 'ซูเปอร์มาร์เก็ต', status: 'Active' },
    { id: 'pay-restaurant', name: 'ร้านอาหาร', status: 'Active' },
    { id: 'pay-transit', name: 'BTS / MRT', status: 'Active' },
    { id: 'pay-netflix', name: 'Netflix', status: 'Active' },
    { id: 'pay-electric', name: 'การไฟฟ้า', status: 'Active' },
    { id: 'pay-landlord', name: 'เจ้าของที่พัก', status: 'Active' },
    { id: 'pay-online', name: 'ร้านค้าออนไลน์', status: 'Active' },
  ]

  const tags: Tag[] = [
    { id: 'tag-essential', name: 'จำเป็น', status: 'Active' },
    { id: 'tag-luxury', name: 'ฟุ่มเฟือย', status: 'Active' },
    { id: 'tag-family', name: 'ครอบครัว', status: 'Active' },
    { id: 'tag-work', name: 'งาน', status: 'Active' },
  ]

  const transactions: Transaction[] = [
    { id: uid('tx'), date: day(0, 12), type: 'expense', accountId: 'acc-cash', categoryId: 'cat-อาหาร', payeeId: 'pay-restaurant', tagIds: ['tag-essential'], amount: 150, note: 'อาหารกลางวัน', isPaid: true },
    { id: uid('tx'), date: day(0, 8), type: 'expense', accountId: 'acc-bank', categoryId: 'cat-ขนส่ง', payeeId: 'pay-transit', tagIds: ['tag-essential'], amount: 45, note: 'BTS ไปทำงาน', isPaid: true },
    { id: uid('tx'), date: day(-1, 9), type: 'income', accountId: 'acc-bank', categoryId: 'cat-เงินเดือน', payeeId: 'pay-salary', amount: 45000, note: 'เงินเดือนธันวาคม', isPaid: true },
    { id: uid('tx'), date: day(-2, 19), type: 'expense', accountId: 'acc-card', categoryId: 'cat-ช้อปปิ้ง', payeeId: 'pay-online', tagIds: ['tag-luxury'], amount: 1250, note: 'ซื้อของออนไลน์', isPaid: false },
    { id: uid('tx'), date: day(-3, 10), type: 'expense', accountId: 'acc-bank', categoryId: 'cat-ที่อยู่อาศัย', payeeId: 'pay-landlord', tagIds: ['tag-essential'], amount: 8500, note: 'ค่าเช่าห้อง', isPaid: true },
    { id: uid('tx'), date: day(-4, 15), type: 'expense', accountId: 'acc-bank', categoryId: 'cat-ค่าสาธารณูปโภค', payeeId: 'pay-electric', tagIds: ['tag-essential'], amount: 2300, note: 'ค่าไฟฟ้า', isPaid: true },
    { id: uid('tx'), date: day(-5, 11), type: 'income', accountId: 'acc-savings', categoryId: 'cat-ดอกเบี้ย', amount: 1250, note: 'ดอกเบี้ยออมทรัพย์', isPaid: true },
    { id: uid('tx'), date: day(-6, 20), type: 'expense', accountId: 'acc-card', categoryId: 'cat-บันเทิง', payeeId: 'pay-netflix', tagIds: ['tag-luxury'], amount: 419, note: 'Netflix รายเดือน', isPaid: false },
    { id: uid('tx'), date: day(-8, 18), type: 'expense', accountId: 'acc-cash', categoryId: 'cat-อาหาร', payeeId: 'pay-supermarket', tagIds: ['tag-family'], amount: 890, note: 'มื้อเย็นกับครอบครัว', isPaid: true },
    { id: uid('tx'), date: day(-10, 13), type: 'transfer', accountId: 'acc-bank', toAccountId: 'acc-savings', amount: 5000, note: 'โอนเข้าบัญชีออม', isPaid: true },
    { id: uid('tx'), date: day(-12, 9), type: 'income', accountId: 'acc-bank', categoryId: 'cat-โบนัส', payeeId: 'pay-salary', amount: 5000, note: 'โบนัสโปรเจกต์', isPaid: true },
    { id: uid('tx'), date: prev(20), type: 'expense', accountId: 'acc-card2', categoryId: 'cat-ช้อปปิ้ง', payeeId: 'pay-online', tagIds: ['tag-luxury'], amount: 3200, note: 'เสื้อผ้า', isPaid: true },
    { id: uid('tx'), date: prev(15), type: 'income', accountId: 'acc-bank', categoryId: 'cat-เงินเดือน', payeeId: 'pay-salary', amount: 45000, note: 'เงินเดือนพฤศจิกายน', isPaid: true },
    { id: uid('tx'), date: prev(10), type: 'expense', accountId: 'acc-bank', categoryId: 'cat-สุขภาพ', payeeId: 'pay-supermarket', tagIds: ['tag-essential'], amount: 1800, note: 'ตรวจสุขภาพ', isPaid: true },
    { id: uid('tx'), date: prev(6), type: 'expense', accountId: 'acc-cash', categoryId: 'cat-อาหาร', payeeId: 'pay-restaurant', amount: 640, note: 'อาหารเย็น', isPaid: true },
    { id: uid('tx'), date: lastYear(11, 12), type: 'income', accountId: 'acc-bank', categoryId: 'cat-เงินเดือน', payeeId: 'pay-salary', amount: 42000, note: 'เงินเดือนธันวาคมปีก่อน', isPaid: true },
    { id: uid('tx'), date: lastYear(11, 15), type: 'expense', accountId: 'acc-bank', categoryId: 'cat-ที่อยู่อาศัย', payeeId: 'pay-landlord', amount: 8200, note: 'ค่าเช่าปีก่อน', isPaid: true },
    { id: uid('tx'), date: lastYear(10, 20), type: 'expense', accountId: 'acc-cash', categoryId: 'cat-อาหาร', payeeId: 'pay-supermarket', amount: 4200, note: 'อาหารทั้งเดือนปีก่อน', isPaid: true },
  ]

  // Installment example: 3-month phone purchase
  const parentId = 'inst-phone'
  const base = new Date(now.getFullYear(), now.getMonth() - 2, 15, 10, 0)
  for (let index = 0; index < 3; index += 1) {
    transactions.push({
      id: uid('tx'),
      date: datetime(addMonths(base, index), 10),
      type: 'expense',
      accountId: 'acc-card',
      categoryId: 'cat-ช้อปปิ้ง',
      payeeId: 'pay-online',
      amount: 4000,
      note: `โทรศัพท์ใหม่ (${index + 1}/3)`,
      isPaid: index < 2,
      installmentParentId: parentId,
      installmentNo: index + 1,
      installmentTotal: 3,
    })
  }

  // Sample card payment so payment history is visible
  transactions.push({
    id: uid('tx'),
    date: day(-15, 10),
    type: 'transfer',
    accountId: 'acc-bank',
    toAccountId: 'acc-card',
    amount: 5000,
    note: 'ชำระบัตรเครดิต กรุงไทย',
    isPaid: true,
  })

  const investmentTransactions: InvestmentTx[] = [
    { id: uid('inv'), date: day(-60, 10), assetId: 'asset-set50', cashAccountId: 'acc-invest', type: 'Buy', units: 10, price: 5000, fees: 50, amount: 50050, note: 'ซื้อ SET50' },
    { id: uid('inv'), date: day(-45, 10), assetId: 'asset-fund', cashAccountId: 'acc-savings', type: 'Buy', units: 2000, price: 10, fees: 20, amount: 20020, note: 'ซื้อกองทุนผสม' },
    { id: uid('inv'), date: day(-40, 10), assetId: 'asset-bond', cashAccountId: 'acc-savings', type: 'Buy', units: 50, price: 1000, fees: 0, amount: 50000, note: 'ซื้อพันธบัตร' },
    { id: uid('inv'), date: day(-30, 10), assetId: 'asset-gold', cashAccountId: 'acc-bank', type: 'Buy', units: 2, price: 15000, fees: 100, amount: 30100, note: 'ซื้อทองคำ' },
    { id: uid('inv'), date: day(-25, 10), assetId: 'asset-reit', cashAccountId: 'acc-bank', type: 'Buy', units: 4000, price: 10, fees: 40, amount: 40040, note: 'ซื้อ REITs' },
    { id: uid('inv'), date: day(-20, 10), assetId: 'asset-btc', cashAccountId: 'acc-bank', type: 'Buy', units: 0.01, price: 1000000, fees: 30, amount: 10030, note: 'ซื้อ BTC' },
    { id: uid('inv'), date: day(-5, 10), assetId: 'asset-set50', cashAccountId: 'acc-invest', type: 'Dividend', units: 0, price: 0, fees: 0, amount: 800, note: 'เงินปันผล SET50' },
  ]

  // assetValues.store price PER UNIT (matching the original app's semantics)
  const pricePoint = (assetId: string, monthOffset: number, value: number) => ({
    id: uid('val'),
    assetId,
    date: toISODate(addMonths(now, monthOffset)),
    value,
  })
  const assetValues: AssetValue[] = [
    pricePoint('asset-set50', -2, 4850),
    pricePoint('asset-set50', -1, 5200),
    pricePoint('asset-set50', 0, 5500),
    pricePoint('asset-fund', -2, 9.2),
    pricePoint('asset-fund', -1, 9.8),
    pricePoint('asset-fund', 0, 10.5),
    pricePoint('asset-bond', -2, 1000),
    pricePoint('asset-bond', -1, 1005),
    pricePoint('asset-bond', 0, 1010),
    pricePoint('asset-gold', -2, 14800),
    pricePoint('asset-gold', -1, 15500),
    pricePoint('asset-gold', 0, 16800),
    pricePoint('asset-reit', -2, 10.3),
    pricePoint('asset-reit', -1, 9.8),
    pricePoint('asset-reit', 0, 9.55),
    pricePoint('asset-btc', -2, 980000),
    pricePoint('asset-btc', -1, 1100000),
    pricePoint('asset-btc', 0, 1240000),
  ]

  const liaPay = (daysAgo: number, principal: number, interest: number, accountId: string) => ({
    id: uid('liapay'),
    date: day(-daysAgo, 10),
    amount: principal + interest,
    principal,
    interest,
    accountId,
  })

  const liabilities: Liability[] = [
    {
      id: 'lia-home', name: 'สินเชื่อที่อยู่อาศัย', type: 'mortgage', status: 'Active',
      principal: 3000000, remaining: 2450000, rate: 4.5, monthly: 15500, dueDay: 1,
      notes: 'ธนาคารกสิกรไทย',
      payments: [liaPay(38, 3450, 9200, 'acc-bank'), liaPay(8, 3600, 9080, 'acc-bank')],
    },
    {
      id: 'lia-car', name: 'สินเชื่อรถยนต์', type: 'auto', status: 'Active',
      principal: 500000, remaining: 280000, rate: 3.9, monthly: 8500, dueDay: 15,
      payments: [liaPay(40, 5950, 940, 'acc-bank'), liaPay(10, 6000, 910, 'acc-bank')],
    },
    {
      id: 'lia-study', name: 'กู้ยืมการศึกษา', type: 'education', status: 'Active',
      principal: 200000, remaining: 85000, rate: 1.5, monthly: 2000, dueDay: 10,
      payments: [liaPay(12, 1500, 106, 'acc-savings')],
    },
    {
      id: 'lia-personal', name: 'สินเชื่อส่วนบุคคล', type: 'personal', status: 'Inactive',
      principal: 150000, remaining: 0, rate: 12, monthly: 0, dueDay: 5,
      notes: 'ปิดบัญชีแล้ว', payments: [],
    },
  ]

  const budgets: Budget[] = [
    { id: 'bud-food', categoryId: 'cat-อาหาร', amount: 8000, period: currentMonthKey(now) },
    { id: 'bud-transport', categoryId: 'cat-ขนส่ง', amount: 3000, period: currentMonthKey(now) },
    { id: 'bud-shopping', categoryId: 'cat-ช้อปปิ้ง', amount: 5000, period: currentMonthKey(now) },
    { id: 'bud-fun', categoryId: 'cat-บันเทิง', amount: 2000, period: currentMonthKey(now) },
    { id: 'bud-utility', categoryId: 'cat-ค่าสาธารณูปโภค', amount: 3000, period: currentMonthKey(now) },
    { id: 'bud-food-prev', categoryId: 'cat-อาหาร', amount: 7600, period: currentMonthKey(prevMonthDate) },
    { id: 'bud-transport-prev', categoryId: 'cat-ขนส่ง', amount: 2800, period: currentMonthKey(prevMonthDate) },
    { id: 'bud-shopping-prev', categoryId: 'cat-ช้อปปิ้ง', amount: 4500, period: currentMonthKey(prevMonthDate) },
    { id: 'bud-fun-prev', categoryId: 'cat-บันเทิง', amount: 1800, period: currentMonthKey(prevMonthDate) },
    { id: 'bud-utility-prev', categoryId: 'cat-ค่าสาธารณูปโภค', amount: 3200, period: currentMonthKey(prevMonthDate) },
  ]

  const preferences: Preferences = {
    displayName: 'ผู้ใช้ MyWealth',
    email: 'user@mywealth.app',
    phone: '081-234-5678',
    currency: 'THB',
    dateFormat: 'DD/MM/YYYY',
    language: 'th',
    savingsGoal: 30,
    notifications: { cardDue: true, budget: true, weekly: false, goal: true, marketing: false },
    widgets: {
      hero: true,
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

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>
      const base = seed()
      return {
        accounts: parsed.accounts ?? base.accounts,
        categories: parsed.categories ?? base.categories,
        assets: parsed.assets ?? base.assets,
        payees: parsed.payees ?? base.payees,
        tags: parsed.tags ?? base.tags,
        liabilities: parsed.liabilities ?? base.liabilities,
        budgets: parsed.budgets ?? base.budgets,
        transactions: parsed.transactions ?? base.transactions,
        investmentTransactions: parsed.investmentTransactions ?? base.investmentTransactions,
        assetValues: parsed.assetValues ?? base.assetValues,
        preferences: (() => {
          const merged = { ...base.preferences, ...(parsed.preferences ?? {}) }
          return {
            ...merged,
            widgets: { ...base.preferences.widgets, ...(merged.widgets ?? {}) },
            widgetOrder: mergeWidgetOrder(base.preferences.widgetOrder, merged.widgetOrder),
          }
        })(),
      }
    }
  } catch {
    /* ignore corrupt storage */
  }
  return seed()
}

function emptyPreferences(): Preferences {
  return {
    displayName: 'ผู้ใช้ MyWealth',
    email: 'user@mywealth.app',
    phone: '081-234-5678',
    currency: 'THB',
    dateFormat: 'DD/MM/YYYY',
    language: 'th',
    savingsGoal: 30,
    notifications: { cardDue: true, budget: true, weekly: false, goal: true, marketing: false },
    widgets: {
      hero: true,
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
}

/** Insert widgets introduced after the stored order at their recommended position. */
function mergeWidgetOrder(defaultOrder: string[], storedOrder: string[] | undefined): string[] {
  const order = Array.isArray(storedOrder) ? [...storedOrder] : []
  defaultOrder.forEach((key, index) => {
    if (order.includes(key)) return
    let insertAt = order.length
    for (let i = index - 1; i >= 0; i -= 1) {
      const previous = order.indexOf(defaultOrder[i])
      if (previous >= 0) {
        insertAt = previous + 1
        break
      }
    }
    order.splice(insertAt, 0, key)
  })
  return order
}

const RECENT_PAIR_KEY = 'myfin:widget-recent-pair-v2'

/** One-time layout tweak: put "รายการล่าสุด" next to the calendar card. */
function pairRecentWithCalendar(order: string[]): string[] {
  const next = [...order]
  const calendar = next.indexOf('calendar')
  const recent = next.indexOf('recent')
  if (calendar < 0 || recent < 0 || recent === calendar + 1) return next
  next.splice(recent, 1)
  next.splice(calendar + 1, 0, 'recent')
  return next
}

function loadStoredPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Preferences>
      const defaults = emptyPreferences()
      let widgetOrder = mergeWidgetOrder(defaults.widgetOrder, parsed.widgetOrder)
      try {
        if (localStorage.getItem(RECENT_PAIR_KEY) !== '1') {
          widgetOrder = pairRecentWithCalendar(widgetOrder)
          // Persist the one-time pair so the customize sheet and the dashboard
          // agree on the same row-major order.
          localStorage.setItem(
            PREFS_KEY,
            JSON.stringify({
              ...defaults,
              ...parsed,
              widgets: { ...defaults.widgets, ...(parsed.widgets ?? {}) },
              widgetOrder,
            })
          )
          localStorage.setItem(RECENT_PAIR_KEY, '1')
        }
      } catch {
        /* ignore */
      }
      return {
        ...defaults,
        ...parsed,
        widgets: { ...defaults.widgets, ...(parsed.widgets ?? {}) },
        widgetOrder,
      }
    }
  } catch {
    /* ignore */
  }
  return emptyPreferences()
}

function emptyState(): AppState {
  return {
    accounts: [],
    categories: [],
    assets: [],
    payees: [],
    tags: [],
    liabilities: [],
    budgets: [],
    transactions: [],
    investmentTransactions: [],
    assetValues: [],
    preferences: loadStoredPrefs(),
  }
}

export type MasterKind = 'account' | 'category' | 'asset' | 'payee' | 'tag' | 'liability' | 'budget'

export interface TransactionInput extends Omit<Transaction, 'id'> {
  installmentMonths?: number
  updateAllInstallments?: boolean
}

export type SyncState = 'idle' | 'saving' | 'syncing' | 'offline' | 'error'

export interface DataContextValue extends AppState {
  /** True when connected to the Apps Script backend, false for demo data */
  isLive: boolean
  syncState: SyncState
  isOnline: boolean
  pendingWrites: number
  lastSyncedAt: number | null
  syncError: string
  retrySync: () => void
  addTransaction: (input: TransactionInput) => void
  updateTransaction: (id: string, input: TransactionInput) => void
  deleteTransaction: (id: string) => void
  deleteInstallmentSeries: (parentId: string) => void

  saveAccount: (input: Account) => void
  deleteAccount: (id: string) => void
  saveCategory: (input: Category) => void
  deleteCategory: (id: string) => void
  saveAsset: (input: Asset) => void
  deleteAsset: (id: string) => void
  savePayee: (input: Payee) => void
  deletePayee: (id: string) => void
  /** Quick-create an active master inline from a transaction form */
  quickCreatePayee: (name: string) => Promise<Payee | null>
  saveTag: (input: Tag) => void
  deleteTag: (id: string) => void
  quickCreateTag: (name: string) => Promise<Tag | null>
  quickCreateCategory: (name: string, type: 'income' | 'expense') => Promise<Category | null>
  saveLiability: (input: Liability) => void
  deleteLiability: (id: string) => void
  saveBudget: (input: Budget) => void
  deleteBudget: (id: string) => void
  autoPlanBudgets: () => void

  addInvestmentTx: (input: Omit<InvestmentTx, 'id'>) => void
  deleteInvestmentTx: (id: string) => void
  addAssetValue: (input: Omit<AssetValue, 'id'>) => void
  /** Pull the latest price history for one asset (used when opening the price dialog). */
  refreshAssetValues: (assetId: string) => Promise<void>

  payCreditCard: (cardAccountId: string, fromAccountId: string, transactionIds: string[], date?: string, images?: string[]) => void
  payLiability: (
    liabilityId: string,
    accountId: string,
    input: { principal: number; interest: number; date?: string; payeeId?: string; note?: string; images?: string[] }
  ) => void
  /** Create a new liability + the transfer that deposits the loan into an account. */
  recordNewLoan: (input: NewLoanInput) => void

  updatePreferences: (patch: Partial<Preferences>) => void
  toggleNotification: (key: string) => void
  toggleWidget: (key: string) => void
  moveWidget: (key: string, direction: 'up' | 'down') => void
  /** Move a widget onto another widget's position (drag & drop). */
  moveWidgetTo: (key: string, overKey: string) => void
  resetData: () => void
}

const DataContext = createContext<DataContextValue | null>(null)

type DataMode = 'demo' | 'live'

/** Show a friendly error and return true when a server write must be blocked (offline). */
function writeBlockedOffline(live: boolean): boolean {
  if (!live) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    toast.error('ออฟไลน์อยู่ — ยังบันทึกข้อมูลไม่ได้', {
      description: 'เชื่อมต่ออินเทอร์เน็ตแล้วลองบันทึกอีกครั้ง',
    })
    return true
  }
  return false
}

/**
 * Blocks context-level write methods while offline. Without a backend idempotency key,
 * replaying queued offline writes could duplicate transactions, so we stop them early
 * instead of silently saving a local-only change that disappears on the next sync.
 */
function guardOnlineWrite<T extends (...args: never[]) => unknown>(fn: T, live: boolean): T {
  return ((...args: Parameters<T>) => {
    if (writeBlockedOffline(live)) return undefined
    return fn(...args)
  }) as T
}

export function DataProvider({
  children,
  mode = 'demo',
}: {
  children: ReactNode
  mode?: DataMode
}) {
  const live = mode === 'live'
  const [state, setState] = useState<AppState>(() => (live ? emptyState() : load()))
  const stateRef = useRef(state)
  stateRef.current = state

  const [backendStatus, setBackendStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    live ? 'loading' : 'ready'
  )
  /** A silent refresh after cached data is shown (first open / after writes). */
  const [backgroundSyncing, setBackgroundSyncing] = useState(false)
  const [backendError, setBackendError] = useState('')
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )
  const [pendingWrites, setPendingWrites] = useState(0)
  const pendingWritesRef = useRef(0)
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve())
  const [syncError, setSyncError] = useState('')
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem('myfin:last-sync')
      const value = raw ? Number(raw) : NaN
      return Number.isFinite(value) ? value : null
    } catch {
      return null
    }
  })

  const refreshFromServer = useCallback(
    async (
      silent = false,
      options: { fullSync?: boolean; freshAssets?: boolean; optimisticIds?: string[] } = {}
    ): Promise<AppState | null> => {
      const { fullSync = false, freshAssets = false, optimisticIds } = options
      if (!silent) setBackendStatus('loading')
      else setBackgroundSyncing(true)
      try {
        let lastSyncTime: string | null = null
        try {
          const raw = localStorage.getItem('myfin:last-sync')
          const value = raw ? Number(raw) : NaN
          if (Number.isFinite(value)) {
            // 2-minute safety margin: duplicate rows are merged by id, missed rows are not.
            lastSyncTime = new Date(value - 120_000).toISOString()
          }
        } catch {
          /* ignore */
        }
        const previous = stateRef.current
        // Price history lives in its own sheet and is fetched per asset. Without this
        // check it would stay frozen at whatever the IndexedDB cache held.
        let historyIsFresh = false
        try {
          const raw = localStorage.getItem(ASSET_VALUES_SYNC_KEY)
          const at = raw ? Number(raw) : NaN
          historyIsFresh = Number.isFinite(at) && Date.now() - at < ASSET_VALUES_TTL_MS
        } catch {
          /* ignore */
        }
        const reuseHistory =
          !freshAssets && historyIsFresh && previous.assetValues.length > 0
        const mapped = await fetchState(loadStoredPrefs(), {
          previous,
          lastSyncTime,
          fullSync: fullSync || !lastSyncTime,
          optimisticIds,
          previousAssetValues: previous.assetValues,
          forceAssetValues: !reuseHistory,
        })
        if (!reuseHistory) {
          try {
            localStorage.setItem(ASSET_VALUES_SYNC_KEY, String(Date.now()))
          } catch {
            /* ignore */
          }
        }
        stateRef.current = mapped
        setState(mapped)
        setBackendStatus('ready')
        setBackendError('')
        setSyncError('')
        const syncedAt = Date.now()
        setLastSyncedAt(syncedAt)
        try {
          localStorage.setItem('myfin:last-sync', String(syncedAt))
        } catch {
          /* best effort */
        }
        void idbSet(LIVE_CACHE_KEY, mapped)
        return mapped
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        const hasCachedData =
          stateRef.current.accounts.length > 0 ||
          stateRef.current.categories.length > 0 ||
          stateRef.current.transactions.length > 0
        if (!silent || !hasCachedData) {
          setBackendStatus('error')
          setBackendError(message)
        }
        return null
      } finally {
        if (silent) setBackgroundSyncing(false)
      }
    },
    []
  )

  useEffect(() => {
    if (!live) return
    let cancelled = false
    const boot = async () => {
      let hadCache = false
      try {
        const cached = await idbGet<AppState>(LIVE_CACHE_KEY)
        if (cancelled) return
        if (
          cached &&
          (Array.isArray(cached.accounts) || Array.isArray(cached.categories) || Array.isArray(cached.transactions))
        ) {
          hadCache = true
          const merged: AppState = {
            ...emptyState(),
            ...cached,
            preferences: loadStoredPrefs(),
          }
          stateRef.current = merged
          setState(merged)
          setBackendStatus('ready')
        }
      } catch {
        /* ignore cache errors */
      }
      if (cancelled) return
      // Background refresh: delta-sync when a cache exists; full sync on first run.
      // One-time migration: cached rows were saved before `recordedAt` existed.
      let needsRecordedAtSync = false
      try {
        needsRecordedAtSync = localStorage.getItem(RECORDED_AT_SYNC_KEY) !== '1'
      } catch {
        /* ignore */
      }
      const refreshed = await refreshFromServer(hadCache, {
        freshAssets: !hadCache,
        fullSync: !hadCache || needsRecordedAtSync,
      })
      if (refreshed && needsRecordedAtSync) {
        try {
          localStorage.setItem(RECORDED_AT_SYNC_KEY, '1')
        } catch {
          /* ignore */
        }
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [live, refreshFromServer])

  const runBackend = useCallback(
    async (
      fn: () => Promise<{ success?: boolean; message?: string } | void>,
      options: { fullSync?: boolean; optimisticIds?: string[] } = {}
    ) => {
      if (!live) return
      pendingWritesRef.current += 1
      setPendingWrites(pendingWritesRef.current)

      const execute = async () => {
        let failedMessage = ''
        try {
          const res = await fn()
          if (res && res.success === false) {
            failedMessage = res.message || 'บันทึกข้อมูลไม่สำเร็จ'
            toast.error(failedMessage)
          }
        } catch (err) {
          failedMessage = err instanceof Error ? err.message : String(err)
          toast.error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ', { description: failedMessage })
        }

        // Always re-read the server state: on success this picks up new ids/fields,
        // on failure it reverts the optimistic local change instead of leaving phantom data.
        if (failedMessage) setSyncError(failedMessage)
        const refreshed = await refreshFromServer(true, {
          fullSync: options.fullSync ?? false,
          optimisticIds: options.optimisticIds,
        })
        if (!refreshed) {
          setSyncError((previous) => previous || 'อัปเดตข้อมูลล่าสุดไม่สำเร็จ')
        }

        pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1)
        setPendingWrites(pendingWritesRef.current)
      }

      // Serialize writes + their refresh so two quick saves cannot overwrite each other.
      const task = writeQueueRef.current.then(execute, execute)
      writeQueueRef.current = task.catch(() => {})
      await task
    },
    [live, refreshFromServer]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOnline = () => {
      setIsOnline(true)
      toast.success('กลับมาออนไลน์แล้ว')
      if (live) void refreshFromServer(true)
    }
    const handleOffline = () => {
      setIsOnline(false)
      toast.warning('ออฟไลน์อยู่ — ยังบันทึกข้อมูลไม่ได้')
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [live, refreshFromServer])

  useEffect(() => {
    if (!live || pendingWrites === 0) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [live, pendingWrites])

  const retrySync = useCallback(() => {
    if (!live) return
    setSyncError('')
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      toast.error('ยังออฟไลน์อยู่', { description: 'เชื่อมต่ออินเทอร์เน็ตก่อนลองซิงค์อีกครั้ง' })
      return
    }
    void refreshFromServer(true, { fullSync: true, freshAssets: true })
  }, [live, refreshFromServer])

  const syncState = useMemo<SyncState>(() => {
    if (!live) return 'idle'
    if (!isOnline) return 'offline'
    if (pendingWrites > 0) return 'saving'
    if (syncError || backendStatus === 'error') return 'error'
    if (backendStatus === 'loading' || backgroundSyncing) return 'syncing'
    return 'idle'
  }, [live, isOnline, pendingWrites, syncError, backendStatus, backgroundSyncing])

  useEffect(() => {
    if (live) {
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(state.preferences))
      } catch {
        /* ignore */
      }
      if (backendStatus !== 'ready') return
      const timer = window.setTimeout(() => {
        void idbSet(LIVE_CACHE_KEY, state)
      }, 350)
      return () => window.clearTimeout(timer)
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* storage full or unavailable */
    }
  }, [state, live, backendStatus])

  const addTransaction = useCallback((input: TransactionInput) => {
    const { installmentMonths, updateAllInstallments: _ignore, ...payload } = input
    const created: Transaction[] = []
    const recordedAt = new Date().toISOString()

    if (payload.type === 'expense' && installmentMonths && installmentMonths > 1) {
      const parentId = uid('inst')
      const per = Math.round((payload.amount / installmentMonths) * 100) / 100
      for (let index = 0; index < installmentMonths; index += 1) {
        const date = new Date(payload.date)
        const next = new Date(date.getFullYear(), date.getMonth() + index, date.getDate(), date.getHours(), date.getMinutes())
        const isLast = index === installmentMonths - 1
        created.push({
          ...payload,
          id: uid('tx'),
          date: datetime(next, next.getHours(), next.getMinutes()),
          amount: isLast ? Math.round((payload.amount - per * (installmentMonths - 1)) * 100) / 100 : per,
          note: `${payload.note || 'ผ่อนชำระ'} (${index + 1}/${installmentMonths})`,
          isPaid: index === 0 ? payload.isPaid : false,
          installmentParentId: parentId,
          installmentNo: index + 1,
          installmentTotal: installmentMonths,
          recordedAt,
        })
      }
    } else {
      created.push({ ...payload, id: uid('tx'), recordedAt })
    }

    setState((prev) => ({ ...prev, transactions: [...created, ...prev.transactions] }))
    toast.success(
      installmentMonths && installmentMonths > 1 ? `แบ่งชำระ ${installmentMonths} งวดแล้ว` : 'บันทึกรายการแล้ว',
      { description: payload.note || undefined }
    )
    if (live) {
      void runBackend(() => backend.submitTransaction(input), {
        optimisticIds: created.map((tx) => tx.id),
      })
    }
  }, [live, runBackend])

  const updateTransaction = useCallback((id: string, input: TransactionInput) => {
    const { installmentMonths: _months, updateAllInstallments, ...patch } = input
    const existing = stateRef.current.transactions.find((tx) => tx.id === id)
    setState((prev) => {
      const target = prev.transactions.find((tx) => tx.id === id)
      if (!target) return prev

      if (updateAllInstallments && target.installmentParentId) {
        const siblings = prev.transactions.filter((tx) => tx.installmentParentId === target.installmentParentId)
        const total = target.installmentTotal ?? siblings.length
        const editedAt = new Date().toISOString()
        return {
          ...prev,
          transactions: prev.transactions.map((tx) => {
            if (tx.installmentParentId !== target.installmentParentId) return tx
            return {
              ...tx,
              accountId: patch.accountId,
              categoryId: patch.categoryId,
              payeeId: patch.payeeId,
              tagIds: patch.tagIds,
              note: `${patch.note.replace(/\s*\(\d+\/\d+\)$/, '')} (${tx.installmentNo}/${total})`,
              recordedAt: editedAt,
            }
          }),
        }
      }

      return {
        ...prev,
        transactions: prev.transactions.map((tx) =>
          tx.id === id ? { ...tx, ...patch, recordedAt: new Date().toISOString() } : tx
        ),
      }
    })
    toast.success('อัปเดตรายการแล้ว')
    if (live && existing) {
      const splitConversion = Boolean(input.splits?.length || existing.splits?.length)
      void runBackend(() => backend.submitTransaction(input, existing), { fullSync: splitConversion })
    }
  }, [live, runBackend])

  const deleteTransaction = useCallback((id: string) => {
    const existing = stateRef.current.transactions.find((tx) => tx.id === id)
    setState((prev) => ({ ...prev, transactions: prev.transactions.filter((tx) => tx.id !== id) }))
    toast.success('ลบรายการแล้ว')
    if (live) {
      void runBackend(() =>
        existing?.serverRowIds && existing.serverRowIds.length > 1
          ? backend.deleteTransactions(existing.serverRowIds)
          : backend.deleteTransaction(existing?.serverRowIds?.[0] ?? id)
      )
    }
  }, [live, runBackend])

  const deleteInstallmentSeries = useCallback((parentId: string) => {
    const member = stateRef.current.transactions.find((tx) => tx.installmentParentId === parentId)
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.installmentParentId !== parentId),
    }))
    toast.success('ลบชุดผ่อนชำระทั้งหมดแล้ว')
    if (live && member) void runBackend(() => backend.deleteTransaction(member.id, true))
  }, [live, runBackend])

  const saveAccount = useCallback((input: Account) => {
    const isEdit = stateRef.current.accounts.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.accounts.some((item) => item.id === input.id)
      return {
        ...prev,
        accounts: exists
          ? prev.accounts.map((item) => (item.id === input.id ? input : item))
          : [...prev.accounts, input],
      }
    })
    toast.success('บันทึกบัญชีแล้ว')
    if (live) void runBackend(() => backend.saveMaster('account', input, isEdit))
  }, [live, runBackend])

  const deleteAccount = useCallback((id: string) => {
    const used = stateRef.current.transactions.some((tx) => tx.accountId === id || tx.toAccountId === id)
    if (used) {
      toast.error('ลบบัญชีไม่ได้', { description: 'มีรายการผูกกับบัญชีนี้อยู่' })
      return
    }
    setState((prev) => ({ ...prev, accounts: prev.accounts.filter((item) => item.id !== id) }))
    toast.success('ลบบัญชีแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('account', id))
  }, [live, runBackend])

  const saveCategory = useCallback((input: Category) => {
    const isEdit = stateRef.current.categories.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.categories.some((item) => item.id === input.id)
      return {
        ...prev,
        categories: exists
          ? prev.categories.map((item) => (item.id === input.id ? input : item))
          : [...prev.categories, input],
      }
    })
    toast.success('บันทึกหมวดหมู่แล้ว')
    if (live) void runBackend(() => backend.saveMaster('category', input, isEdit))
  }, [live, runBackend])

  const deleteCategory = useCallback((id: string) => {
    const used = stateRef.current.transactions.some(
      (tx) => tx.categoryId === id || tx.splits?.some((split) => split.categoryId === id)
    )
    if (used) {
      toast.error('ลบหมวดหมู่ไม่ได้', { description: 'มีรายการใช้งานหมวดนี้อยู่' })
      return
    }
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((item) => item.id !== id),
      budgets: prev.budgets.filter((budget) => budget.categoryId !== id),
    }))
    toast.success('ลบหมวดหมู่แล้ว')
    if (live) void runBackend(() => backend.deleteMaster('category', id))
  }, [live, runBackend])

  const saveAsset = useCallback((input: Asset) => {
    const isEdit = stateRef.current.assets.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.assets.some((item) => item.id === input.id)
      return {
        ...prev,
        assets: exists ? prev.assets.map((item) => (item.id === input.id ? input : item)) : [...prev.assets, input],
      }
    })
    toast.success('บันทึกสินทรัพย์แล้ว')
    if (live) void runBackend(() => backend.saveMaster('asset', input, isEdit))
  }, [live, runBackend])

  const deleteAsset = useCallback((id: string) => {
    const used = stateRef.current.investmentTransactions.some((tx) => tx.assetId === id)
    if (used) {
      toast.error('ลบสินทรัพย์ไม่ได้', { description: 'มีรายการลงทุนของสินทรัพย์นี้' })
      return
    }
    setState((prev) => ({ ...prev, assets: prev.assets.filter((item) => item.id !== id) }))
    toast.success('ลบสินทรัพย์แล้ว')
    if (live) void runBackend(() => backend.deleteMaster('asset', id))
  }, [live, runBackend])

  const savePayee = useCallback((input: Payee) => {
    const isEdit = stateRef.current.payees.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.payees.some((item) => item.id === input.id)
      return {
        ...prev,
        payees: exists ? prev.payees.map((item) => (item.id === input.id ? input : item)) : [...prev.payees, input],
      }
    })
    toast.success('บันทึกผู้รับ/จ่ายแล้ว')
    if (live) void runBackend(() => backend.saveMaster('payee', input, isEdit))
  }, [live, runBackend])

  const deletePayee = useCallback((id: string) => {
    setState((prev) => ({ ...prev, payees: prev.payees.filter((item) => item.id !== id) }))
    toast.success('ลบผู้รับ/จ่ายแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('payee', id))
  }, [live, runBackend])

  const quickCreatePayee = useCallback(async (rawName: string): Promise<Payee | null> => {
    const name = rawName.trim()
    if (!name) return null
    const lower = name.toLowerCase()
    const existing = stateRef.current.payees.find((item) => item.name.trim().toLowerCase() === lower)
    if (existing) {
      if (existing.status === 'Active') return existing
      const reactivated: Payee = { ...existing, status: 'Active' }
      setState((prev) => ({
        ...prev,
        payees: prev.payees.map((item) => (item.id === existing.id ? reactivated : item)),
      }))
      if (live) {
        void runBackend(() => backend.saveMaster('payee', reactivated, true))
      }
      return reactivated
    }
    const entity: Payee = { id: uid('pay'), name, status: 'Active' }
    if (!live) {
      setState((prev) => {
        const next = { ...prev, payees: [...prev.payees, entity] }
        stateRef.current = next
        return next
      })
      return entity
    }
    try {
      const res = await backend.saveMaster('payee', entity, false)
      if (res.success === false) {
        toast.error(res.message || 'เพิ่มผู้รับ/จ่ายไม่สำเร็จ')
        return null
      }
      const saved: Payee = { ...entity, id: typeof res.newId === 'string' ? res.newId : entity.id }
      setState((prev) => {
        if (prev.payees.some((item) => item.id === saved.id)) return prev
        const next = { ...prev, payees: [...prev.payees, saved] }
        stateRef.current = next
        return next
      })
      toast.success(`เพิ่มผู้รับ/จ่าย "${name}" แล้ว`)
      return saved
    } catch (err) {
      toast.error('เพิ่มผู้รับ/จ่ายไม่สำเร็จ', {
        description: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }, [live, runBackend])

  const saveTag = useCallback((input: Tag) => {
    const isEdit = stateRef.current.tags.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.tags.some((item) => item.id === input.id)
      return {
        ...prev,
        tags: exists ? prev.tags.map((item) => (item.id === input.id ? input : item)) : [...prev.tags, input],
      }
    })
    toast.success('บันทึกแท็กแล้ว')
    if (live) void runBackend(() => backend.saveMaster('tag', input, isEdit))
  }, [live, runBackend])

  const deleteTag = useCallback((id: string) => {
    setState((prev) => ({ ...prev, tags: prev.tags.filter((item) => item.id !== id) }))
    toast.success('ลบแท็กแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('tag', id))
  }, [live, runBackend])

  const quickCreateTag = useCallback(async (rawName: string): Promise<Tag | null> => {
    const name = rawName.trim()
    if (!name) return null
    const lower = name.toLowerCase()
    const existing = stateRef.current.tags.find((item) => item.name.trim().toLowerCase() === lower)
    if (existing) {
      if (existing.status === 'Active') return existing
      const reactivated: Tag = { ...existing, status: 'Active' }
      setState((prev) => ({
        ...prev,
        tags: prev.tags.map((item) => (item.id === existing.id ? reactivated : item)),
      }))
      if (live) void runBackend(() => backend.saveMaster('tag', reactivated, true))
      return reactivated
    }
    const entity: Tag = { id: uid('tag'), name, status: 'Active' }
    if (!live) {
      setState((prev) => {
        const next = { ...prev, tags: [...prev.tags, entity] }
        stateRef.current = next
        return next
      })
      return entity
    }
    try {
      const res = await backend.saveMaster('tag', entity, false)
      if (res.success === false) {
        toast.error(res.message || 'เพิ่มแท็กไม่สำเร็จ')
        return null
      }
      const saved: Tag = { ...entity, id: typeof res.newId === 'string' ? res.newId : entity.id }
      setState((prev) => {
        if (prev.tags.some((item) => item.id === saved.id)) return prev
        const next = { ...prev, tags: [...prev.tags, saved] }
        stateRef.current = next
        return next
      })
      toast.success(`เพิ่มแท็ก "${name}" แล้ว`)
      return saved
    } catch (err) {
      toast.error('เพิ่มแท็กไม่สำเร็จ', {
        description: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }, [live, runBackend])

  const quickCreateCategory = useCallback(async (rawName: string, type: 'income' | 'expense'): Promise<Category | null> => {
    const name = rawName.trim()
    if (!name) return null
    const lower = name.toLowerCase()
    const existing = stateRef.current.categories.find(
      (item) => item.name.trim().toLowerCase() === lower && item.type === type
    )
    if (existing) {
      if (existing.status === 'Active') return existing
      const reactivated: Category = { ...existing, status: 'Active' }
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((item) => (item.id === existing.id ? reactivated : item)),
      }))
      if (live) void runBackend(() => backend.saveMaster('category', reactivated, true))
      return reactivated
    }
    const entity: Category = {
      id: uid('cat'),
      name,
      type,
      status: 'Active',
      color: DEFAULT_CATEGORY_COLORS[name] ?? CATEGORY_COLORS[stateRef.current.categories.length % CATEGORY_COLORS.length],
      icon: DEFAULT_CATEGORY_ICONS[name] ?? (type === 'income' ? '💰' : '📦'),
    }
    if (!live) {
      setState((prev) => {
        const next = { ...prev, categories: [...prev.categories, entity] }
        stateRef.current = next
        return next
      })
      return entity
    }
    try {
      const res = await backend.saveMaster('category', entity, false)
      if (res.success === false) {
        toast.error(res.message || 'เพิ่มหมวดหมู่ไม่สำเร็จ')
        return null
      }
      const saved: Category = { ...entity, id: typeof res.newId === 'string' ? res.newId : entity.id }
      setState((prev) => {
        if (prev.categories.some((item) => item.id === saved.id)) return prev
        const next = { ...prev, categories: [...prev.categories, saved] }
        stateRef.current = next
        return next
      })
      toast.success(`เพิ่มหมวดหมู่ "${name}" แล้ว`)
      return saved
    } catch (err) {
      toast.error('เพิ่มหมวดหมู่ไม่สำเร็จ', {
        description: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }, [live, runBackend])

  const saveLiability = useCallback((input: Liability) => {
    const isEdit = stateRef.current.liabilities.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.liabilities.some((item) => item.id === input.id)
      return {
        ...prev,
        liabilities: exists
          ? prev.liabilities.map((item) => (item.id === input.id ? input : item))
          : [...prev.liabilities, input],
      }
    })
    toast.success('บันทึกหนี้สินแล้ว')
    if (live) void runBackend(() => backend.saveMaster('liability', input, isEdit))
  }, [live, runBackend])

  const deleteLiability = useCallback((id: string) => {
    setState((prev) => ({ ...prev, liabilities: prev.liabilities.filter((item) => item.id !== id) }))
    toast.success('ลบหนี้สินแล้ว')
    if (live) void runBackend(() => backend.deleteMaster('liability', id))
  }, [live, runBackend])

  const saveBudget = useCallback((input: Budget) => {
    const isEdit = stateRef.current.budgets.some((item) => item.id === input.id)
    setState((prev) => {
      const exists = prev.budgets.some((item) => item.id === input.id)
      return {
        ...prev,
        budgets: exists ? prev.budgets.map((item) => (item.id === input.id ? input : item)) : [...prev.budgets, input],
      }
    })
    toast.success('บันทึกงบประมาณแล้ว')
    if (live) void runBackend(() => backend.saveBudget(input, isEdit))
  }, [live, runBackend])

  const deleteBudget = useCallback((id: string) => {
    setState((prev) => ({ ...prev, budgets: prev.budgets.filter((item) => item.id !== id) }))
    toast.success('ลบงบประมาณแล้ว')
    if (live) void runBackend(() => backend.deleteBudget(id))
  }, [live, runBackend])

  const autoPlanBudgets = useCallback(() => {
    const prev = stateRef.current
    const beforeIds = new Set(prev.budgets.map((budget) => budget.id))
    const now = new Date()
    const targetPeriod = currentMonthKey(now)
    const months = [0, 1, 2].map((offset) => {
      const date = addMonths(now, -offset)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    })
    const expenseCats = prev.categories.filter((category) => category.type === 'expense' && category.status === 'Active')
    const budgets = prev.budgets.map((budget) => ({ ...budget }))

    expenseCats.forEach((category) => {
      let total = 0
      months.forEach((month) => {
        prev.transactions.forEach((tx) => {
          if (tx.type !== 'expense' || !tx.date.startsWith(month)) return
          if (tx.splits && tx.splits.length > 0) {
            tx.splits.forEach((split) => {
              if (split.categoryId === category.id) total += split.amount
            })
          } else if (tx.categoryId === category.id) {
            total += tx.amount
          }
        })
      })
      const average = total / months.length
      const amount = Math.max(500, Math.round((average * 0.9) / 100) * 100)
      const existing = budgets.find(
        (budget) => budget.categoryId === category.id && budget.period === targetPeriod
      )
      if (existing) {
        existing.amount = amount
      } else {
        budgets.push({ id: uid('bud'), categoryId: category.id, amount, period: targetPeriod })
      }
    })

    setState({ ...prev, budgets })
    toast.success('วางแผนงบประมาณจากค่าใช้จ่าย 3 เดือนล่าสุดแล้ว')
    if (live) {
      void runBackend(async () => {
        for (const budget of budgets) {
          const res = await backend.saveBudget(budget, beforeIds.has(budget.id))
          if (res.success === false) return res
        }
        return { success: true }
      })
    }
  }, [live, runBackend])

  const addInvestmentTx = useCallback((input: Omit<InvestmentTx, 'id'>) => {
    setState((prev) => ({
      ...prev,
      investmentTransactions: [{ ...input, id: uid('inv') }, ...prev.investmentTransactions],
    }))
    const label = input.type === 'Buy' ? 'ซื้อ' : input.type === 'Sell' ? 'ขาย' : 'เงินปันผล'
    toast.success(`บันทึกการ${label}แล้ว`, { description: input.note || undefined })
    if (live) void runBackend(() => backend.saveInvestmentTx(input))
  }, [live, runBackend])

  const deleteInvestmentTx = useCallback((id: string) => {
    if (live) {
      toast.info('ระบบเดิมไม่รองรับการลบรายการลงทุน', {
        description: 'สามารถแก้ไขได้โดยการบันทึกรายการตรงข้าม (ขาย/ซื้อคืน)',
      })
      return
    }
    setState((prev) => ({
      ...prev,
      investmentTransactions: prev.investmentTransactions.filter((tx) => tx.id !== id),
    }))
    toast.success('ลบรายการลงทุนแล้ว')
  }, [live])

  const addAssetValue = useCallback((input: Omit<AssetValue, 'id'>) => {
    setState((prev) => ({
      ...prev,
      assetValues: [...prev.assetValues.filter((item) => !(item.assetId === input.assetId && item.date === input.date)), { ...input, id: uid('val') }],
    }))
    toast.success('อัปเดตราคาสินทรัพย์แล้ว')
    if (live) void runBackend(() => backend.saveAssetValue(input.assetId, input.date, input.value))
  }, [live, runBackend])

  const refreshAssetValues = useCallback(async (assetId: string) => {
    if (!live || !assetId) return
    try {
      const values = await fetchAssetValues(assetId)
      if (values.length === 0) return
      setState((prev) => {
        const next = {
          ...prev,
          assetValues: [...prev.assetValues.filter((item) => item.assetId !== assetId), ...values],
        }
        stateRef.current = next
        return next
      })
    } catch {
      /* keep cached history when the server cannot be reached */
    }
  }, [live])

  const payCreditCard = useCallback((
    cardAccountId: string,
    fromAccountId: string,
    transactionIds: string[],
    date?: string,
    images?: string[]
  ) => {
    if (transactionIds.length === 0) return
    const selectedBefore = stateRef.current.transactions.filter((tx) => transactionIds.includes(tx.id))
    // A split-category transaction was collapsed into one UI row: expand to all sheet row ids
    // so payCreditCardBill marks every split row as paid / linked to the payment.
    const sheetRowIds = selectedBefore.flatMap((tx) =>
      tx.serverRowIds && tx.serverRowIds.length > 0 ? tx.serverRowIds : [tx.id]
    )
    const payTotal = selectedBefore.reduce((sum, tx) => sum + tx.amount, 0)
    const paymentTxId = uid('tx')
    setState((prev) => {
      const card = prev.accounts.find((item) => item.id === cardAccountId)
      const selected = prev.transactions.filter((tx) => transactionIds.includes(tx.id))
      if (!card || selected.length === 0) return prev

      const total = selected.reduce((sum, tx) => sum + tx.amount, 0)
      const payDate = date || datetime(new Date(), 12)

      return {
        ...prev,
        transactions: [
          {
            id: paymentTxId,
            date: payDate,
            type: 'transfer',
            accountId: fromAccountId,
            toAccountId: cardAccountId,
            amount: total,
            note: 'ชำระบิลบัตรเครดิต',
            isPaid: true,
            image: images?.[0],
            images: images && images.length > 0 ? images : undefined,
          },
          ...prev.transactions.map((tx) =>
            transactionIds.includes(tx.id) ? { ...tx, isPaid: true, paymentTxId } : tx
          ),
        ],
      }
    })
    toast.success('บันทึกการชำระบัตรแล้ว', { description: `${transactionIds.length} รายการ` })
    if (live) {
      void runBackend(
        () => backend.payCreditCard(cardAccountId, fromAccountId, payTotal, sheetRowIds, date, images),
        { optimisticIds: [paymentTxId] }
      )
    }
  }, [live, runBackend])

  const payLiability = useCallback((
    liabilityId: string,
    accountId: string,
    input: { principal: number; interest: number; date?: string; payeeId?: string; note?: string; images?: string[] }
  ) => {
    const liabilityBefore = stateRef.current.liabilities.find((item) => item.id === liabilityId)
    const principal = liabilityBefore
      ? Math.max(0, Math.min(input.principal || 0, liabilityBefore.remaining))
      : 0
    const interest = Math.max(0, input.interest || 0)
    const total = principal + interest
    if (!liabilityBefore || total <= 0) return

    const date = input.date || datetime(new Date(), 12)
    const splitParentId = uid('split')
    const principalTxId = principal > 0 ? uid('tx') : null
    const interestTxId = interest > 0 ? uid('tx') : null

    setState((prev) => {
      const liability = prev.liabilities.find((item) => item.id === liabilityId)
      if (!liability) return prev

      const payment = {
        id: principalTxId ?? interestTxId ?? uid('liapay'),
        date,
        amount: total,
        principal,
        interest,
        accountId,
      }

      const created: Transaction[] = []
      const recordedAt = new Date().toISOString()
      if (principalTxId) {
        created.push({
          id: principalTxId,
          date,
          type: 'transfer',
          accountId,
          toAccountId: `liability_${liabilityId}`,
          amount: principal,
          note: `ชำระเงินต้น: ${liability.name}`,
          splitParentId,
          payeeId: input.payeeId || undefined,
          isPaid: true,
          image: input.images?.[0],
          images: input.images && input.images.length > 0 ? input.images : undefined,
          recordedAt,
        })
      }
      if (interestTxId) {
        created.push({
          id: interestTxId,
          date,
          type: 'expense',
          accountId,
          categoryId: 'cat-ดอกเบี้ยจ่าย',
          amount: interest,
          note: `ดอกเบี้ยเงินกู้: ${liability.name}`,
          splitParentId,
          payeeId: input.payeeId || undefined,
          isPaid: true,
          image: input.images?.[0],
          images: input.images && input.images.length > 0 ? input.images : undefined,
          recordedAt,
        })
      }

      return {
        ...prev,
        liabilities: prev.liabilities.map((item) =>
          item.id === liabilityId
            ? { ...item, remaining: Math.max(0, item.remaining - principal), payments: [payment, ...item.payments] }
            : item
        ),
        transactions: [...created, ...prev.transactions],
      }
    })
    toast.success('บันทึกการชำระหนี้แล้ว', {
      description: `เงินต้น ${formatMoney(input.principal || 0, stateRef.current.preferences)} • ดอกเบี้ย ${formatMoney(input.interest || 0, stateRef.current.preferences)}`,
    })
    if (live) {
      const hasInterestCategory = stateRef.current.categories.some(
        (category) => category.name === 'ดอกเบี้ยจ่าย' && category.type === 'expense'
      )
      void runBackend(
        () =>
          backend.payLiability(
            liabilityId,
            accountId,
            {
              principal: input.principal,
              interest: input.interest,
              date: input.date,
              payeeId: input.payeeId,
            },
            hasInterestCategory
          ),
        { optimisticIds: [principalTxId, interestTxId].filter((id): id is string => Boolean(id)) }
      )
    }
  }, [live, runBackend])

  const recordNewLoan = useCallback(
    (input: NewLoanInput) => {
      toast.success('บันทึกเงินกู้ใหม่แล้ว', { description: input.name })
      if (live) void runBackend(() => backend.recordNewLoan(input), { fullSync: true })
    },
    [live, runBackend]
  )

  const updatePreferences = useCallback((patch: Partial<Preferences>) => {
    setState((prev) => ({ ...prev, preferences: { ...prev.preferences, ...patch } }))
    toast.success('บันทึกการตั้งค่าแล้ว')
  }, [])

  const toggleNotification = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        notifications: { ...prev.preferences.notifications, [key]: !prev.preferences.notifications[key] },
      },
    }))
  }, [])

  const toggleWidget = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        widgets: { ...prev.preferences.widgets, [key]: !prev.preferences.widgets[key] },
      },
    }))
  }, [])

  const moveWidget = useCallback((key: string, direction: 'up' | 'down') => {
    setState((prev) => {
      const order = [...prev.preferences.widgetOrder]
      const index = order.indexOf(key)
      if (index < 0) return prev
      const target = direction === 'up' ? index - 1 : index + 1
      if (target < 0 || target >= order.length) return prev
      ;[order[index], order[target]] = [order[target], order[index]]
      return { ...prev, preferences: { ...prev.preferences, widgetOrder: order } }
    })
  }, [])

  const moveWidgetTo = useCallback((key: string, overKey: string) => {
    setState((prev) => {
      const order = [...prev.preferences.widgetOrder]
      const from = order.indexOf(key)
      const to = order.indexOf(overKey)
      if (from < 0 || to < 0 || from === to) return prev
      order.splice(from, 1)
      order.splice(to, 0, key)
      return { ...prev, preferences: { ...prev.preferences, widgetOrder: order } }
    })
  }, [])

  const resetData = useCallback(() => {
    if (live) {
      void refreshFromServer(true, { fullSync: true })
      toast.success('โหลดข้อมูลจากเซิร์ฟเวอร์ใหม่แล้ว')
      return
    }
    setState(seed())
    toast.success('รีเซ็ตข้อมูลตัวอย่างแล้ว')
  }, [live, refreshFromServer])

  const value = useMemo<DataContextValue>(
    () => ({
      ...state,
      isLive: live,
      syncState,
      isOnline,
      pendingWrites,
      lastSyncedAt,
      syncError,
      retrySync,
      addTransaction: guardOnlineWrite(addTransaction, live),
      updateTransaction: guardOnlineWrite(updateTransaction, live),
      deleteTransaction: guardOnlineWrite(deleteTransaction, live),
      deleteInstallmentSeries: guardOnlineWrite(deleteInstallmentSeries, live),
      saveAccount: guardOnlineWrite(saveAccount, live),
      deleteAccount: guardOnlineWrite(deleteAccount, live),
      saveCategory: guardOnlineWrite(saveCategory, live),
      deleteCategory: guardOnlineWrite(deleteCategory, live),
      saveAsset: guardOnlineWrite(saveAsset, live),
      deleteAsset: guardOnlineWrite(deleteAsset, live),
      savePayee: guardOnlineWrite(savePayee, live),
      deletePayee: guardOnlineWrite(deletePayee, live),
      quickCreatePayee: guardOnlineWrite(quickCreatePayee, live),
      saveTag: guardOnlineWrite(saveTag, live),
      deleteTag: guardOnlineWrite(deleteTag, live),
      quickCreateTag: guardOnlineWrite(quickCreateTag, live),
      quickCreateCategory: guardOnlineWrite(quickCreateCategory, live),
      saveLiability: guardOnlineWrite(saveLiability, live),
      deleteLiability: guardOnlineWrite(deleteLiability, live),
      saveBudget: guardOnlineWrite(saveBudget, live),
      deleteBudget: guardOnlineWrite(deleteBudget, live),
      autoPlanBudgets: guardOnlineWrite(autoPlanBudgets, live),
      addInvestmentTx: guardOnlineWrite(addInvestmentTx, live),
      deleteInvestmentTx: guardOnlineWrite(deleteInvestmentTx, live),
      addAssetValue: guardOnlineWrite(addAssetValue, live),
      refreshAssetValues,
      payCreditCard: guardOnlineWrite(payCreditCard, live),
      payLiability: guardOnlineWrite(payLiability, live),
      recordNewLoan: guardOnlineWrite(recordNewLoan, live),
      updatePreferences,
      toggleNotification,
      toggleWidget,
      moveWidget,
      moveWidgetTo,
      resetData,
    }),
    [
      state,
      live,
      syncState,
      isOnline,
      pendingWrites,
      lastSyncedAt,
      syncError,
      retrySync,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      deleteInstallmentSeries,
      saveAccount,
      deleteAccount,
      saveCategory,
      deleteCategory,
      saveAsset,
      deleteAsset,
      savePayee,
      deletePayee,
      quickCreatePayee,
      saveTag,
      deleteTag,
      quickCreateTag,
      quickCreateCategory,
      saveLiability,
      deleteLiability,
      saveBudget,
      deleteBudget,
      autoPlanBudgets,
      addInvestmentTx,
      deleteInvestmentTx,
      addAssetValue,
      refreshAssetValues,
      payCreditCard,
      payLiability,
      recordNewLoan,
      updatePreferences,
      toggleNotification,
      toggleWidget,
      moveWidget,
      moveWidgetTo,
      resetData,
    ]
  )

  if (live && backendStatus === 'loading') {
    return (
      <div className="app-backdrop min-h-dvh px-4 pt-6">
        <div className="mx-auto w-full max-w-7xl">
          <PageSkeleton withHero />
        </div>
      </div>
    )
  }

  if (live && backendStatus === 'error') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-ios-bg-primary px-6 text-center text-ios-label-primary">
        <p className="text-base font-semibold">โหลดข้อมูลไม่สำเร็จ</p>
        <p className="max-w-sm text-sm text-ios-label-secondary">{backendError}</p>
        <button
          type="button"
          onClick={() => void refreshFromServer(false, { fullSync: true })}
          className="rounded-full bg-ios-blue px-5 py-2 text-sm font-semibold text-white"
        >
          ลองอีกครั้ง
        </button>
      </div>
    )
  }

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

export function emptyAccount(): Account {
  return { id: uid('acc'), name: '', type: 'cash', status: 'Active', initialBalance: 0 }
}

export function emptyCategory(type: 'income' | 'expense' = 'expense'): Category {
  return { id: uid('cat'), name: '', type, status: 'Active', color: '#007aff', icon: '📦' }
}

export function emptyAsset(): Asset {
  return { id: uid('asset'), name: '', type: 'หุ้น', status: 'Active' }
}

export function emptyPayee(): Payee {
  return { id: uid('pay'), name: '', status: 'Active' }
}

export function emptyTag(): Tag {
  return { id: uid('tag'), name: '', status: 'Active' }
}

export function emptyLiability(): Liability {
  return {
    id: uid('lia'),
    name: '',
    type: 'personal',
    status: 'Active',
    principal: 0,
    remaining: 0,
    rate: 0,
    monthly: 0,
    dueDay: 1,
    payments: [],
  }
}

export function emptyBudget(): Budget {
  return { id: uid('bud'), categoryId: '', amount: 0, period: currentMonthKey() }
}
