export type TxType = 'income' | 'expense' | 'transfer'
export type Status = 'Active' | 'Inactive'
export type AccountType = 'cash' | 'bank' | 'savings' | 'credit' | 'investment' | 'receivable' | 'other'
export type CategoryType = 'income' | 'expense'
export type InvestmentTxType = 'Buy' | 'Sell' | 'Dividend'
export type LiabilityType = 'credit-card' | 'mortgage' | 'auto' | 'education' | 'personal'

export interface Account {
  id: string
  name: string
  type: AccountType
  status: Status
  initialBalance: number
  notes?: string
  image?: string
  creditLimit?: number
  cutoffDay?: number
  dueDay?: number
  gradient?: string
}

export interface Category {
  id: string
  name: string
  type: CategoryType
  status: Status
  image?: string
  color?: string
  icon?: string
  notes?: string
}

export interface Asset {
  id: string
  name: string
  type: string
  symbol?: string
  status: Status
  image?: string
  notes?: string
}

export interface Payee {
  id: string
  name: string
  status: Status
  image?: string
}

export interface Tag {
  id: string
  name: string
  status: Status
  image?: string
}

export interface LiabilityPayment {
  id: string
  date: string
  amount: number
  principal?: number
  interest?: number
  accountId: string
  note?: string
}

/** Payload for Code.gs `recordNewLoan` (creates the liability + receipt transfer). */
export interface NewLoanInput {
  name: string
  type: LiabilityType
  principal: number
  rate: number
  /** datetime-local: date and time the money was received. */
  startDate: string
  depositAccountId: string
  images?: string[]
}

export interface Liability {
  id: string
  name: string
  type: LiabilityType
  status: Status
  principal: number
  remaining: number
  rate: number
  monthly: number
  dueDay: number
  notes?: string
  image?: string
  startDate?: string
  payments: LiabilityPayment[]
}

export interface Budget {
  id: string
  categoryId: string
  amount: number
  /** Budget month key (YYYY-MM). Older local data may still contain 'monthly'. */
  period: string
}

export interface TransactionSplit {
  categoryId: string
  amount: number
}

export interface Transaction {
  id: string
  date: string // ISO yyyy-mm-ddThh:mm
  type: TxType
  accountId: string
  toAccountId?: string
  categoryId?: string
  payeeId?: string
  tagIds?: string[]
  amount: number
  note: string
  /** First attachment URL (kept for backward compatibility) */
  image?: string
  /** All attachment URLs / data URLs */
  images?: string[]
  isPaid: boolean
  /** When the row was written to the sheet (server `timestamp` column). */
  recordedAt?: string
  installmentParentId?: string
  installmentNo?: number
  installmentTotal?: number
  splits?: TransactionSplit[]
  /** Server row ids when a split transaction was collapsed from several sheet rows */
  serverRowIds?: string[]
  /** Server split_parent_id (used to group split/loan-repayment sibling rows) */
  splitParentId?: string
  /** For credit card bill payment transfers: linked paid transactions carry payment_tx_id */
  paymentTxId?: string
  /** GPS coordinates (optional, used by the Map Report) */
  latitude?: number
  longitude?: number
  /** Human-readable place for those coordinates ("โลตัส รามอินทรา") */
  placeName?: string
  /** Rich-text detail as sanitized HTML; `note` stays the plain-text version */
  noteHtml?: string
}

export interface FavoritePlace {
  id: string
  name: string
  latitude?: number
  longitude?: number
}

export interface InvestmentTx {
  id: string
  date: string
  assetId: string
  cashAccountId: string
  type: InvestmentTxType
  units: number
  price: number
  fees: number
  amount: number
  note?: string
  /** Rich-text note (HTML) for this investment entry. */
  noteHtml?: string
  image?: string
  images?: string[]
  /** Transaction created by the server for this investment cash-flow (trade or dividend income) */
  linkedTxId?: string
  /** Realized gain/loss stored on Sell rows */
  realizedGainLoss?: number
}

export interface AssetValue {
  id: string
  assetId: string
  date: string
  value: number
}

export interface BackgroundImage {
  url: string
  name?: string
  uploadedAt?: string
}

export interface Preferences {
  displayName: string
  /** Optional profile photo (data URL), stored locally with the other preferences. */
  avatar?: string
  email: string
  phone: string
  currency: 'THB' | 'USD' | 'EUR'
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'
  language: 'th' | 'en'
  savingsGoal: number
  notifications: Record<string, boolean>
  widgets: Record<string, boolean>
  widgetOrder: string[]
  /** Custom background uploaded through Apps Script saveSettings (Drive URL). */
  customBackgroundUrl?: string
  /** Every custom background URL ever uploaded (newest first), synced from UserProperties. */
  customBackgroundUrls?: BackgroundImage[]
  /** Places pinned by the user for the location picker (max 10 kept). */
  favoritePlaces?: FavoritePlace[]
}

export interface AppState {
  accounts: Account[]
  categories: Category[]
  assets: Asset[]
  payees: Payee[]
  tags: Tag[]
  liabilities: Liability[]
  budgets: Budget[]
  transactions: Transaction[]
  investmentTransactions: InvestmentTx[]
  assetValues: AssetValue[]
  preferences: Preferences
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'เงินสด',
  bank: 'บัญชีธนาคาร',
  savings: 'เงินออม',
  credit: 'บัตรเครดิต',
  investment: 'บัญชีลงทุน',
  receivable: 'ลูกหนี้',
  other: 'อื่นๆ',
}

export const LIABILITY_TYPE_LABELS: Record<LiabilityType, string> = {
  'credit-card': 'บัตรเครดิต',
  mortgage: 'ที่อยู่อาศัย',
  auto: 'รถยนต์',
  education: 'การศึกษา',
  personal: 'สินเชื่อส่วนบุคคล',
}

export const ASSET_TYPES = ['หุ้น', 'กองทุน', 'พันธบัตร', 'ทองคำ', 'อสังหาริมทรัพย์', 'คริปโต', 'อื่นๆ']

export const ACCOUNT_GRADIENTS = [
  'from-blue-600 to-blue-800',
  'from-purple-600 to-purple-800',
  'from-emerald-600 to-emerald-800',
  'from-orange-500 to-red-700',
  'from-slate-600 to-slate-800',
  'from-cyan-500 to-blue-700',
  'from-teal-500 to-emerald-700',
  'from-fuchsia-500 to-purple-700',
  'from-rose-500 to-red-700',
  'from-amber-400 to-orange-600',
  'from-indigo-500 to-blue-800',
  'from-slate-500 to-zinc-800',
]

export const CATEGORY_COLORS = [
  '#007aff', '#34c759', '#ff9f0a', '#af52de', '#ff3b30',
  '#5ac8fa', '#5856d6', '#ffcc00', '#ff2d55', '#8e8e93',
  '#00c7be', '#30b0c7', '#32ade6', '#64d2ff', '#bf5af2',
  '#5e5ce6', '#ac8e68', '#ff6482', '#ffd60a', '#63e6be',
]

export const DEFAULT_CATEGORY_ICONS: Record<string, string> = {
  อาหาร: '🍜', ขนส่ง: '🚌', ช้อปปิ้ง: '🛍️', บันเทิง: '🎬', ที่อยู่อาศัย: '🏠',
  ค่าสาธารณูปโภค: '💡', สุขภาพ: '💊', การศึกษา: '📚', อื่นๆ: '📦',
  เงินเดือน: '💼', โบนัส: '🎁', ดอกเบี้ย: '🏦', เงินปันผล: '📈', รายได้อื่นๆ: '💰',
}

export const DEFAULT_CATEGORY_COLORS: Record<string, string> = {
  อาหาร: '#007aff', ขนส่ง: '#34c759', ช้อปปิ้ง: '#af52de', บันเทิง: '#ff9f0a',
  ที่อยู่อาศัย: '#5856d6', ค่าสาธารณูปโภค: '#5ac8fa', สุขภาพ: '#ff2d55',
  การศึกษา: '#ffcc00', อื่นๆ: '#8e8e93', เงินเดือน: '#34c759', โบนัส: '#30d158',
  ดอกเบี้ย: '#5ac8fa', เงินปันผล: '#5856d6', รายได้อื่นๆ: '#8e8e93',
}

export function categoryColor(category?: Category | null): string {
  if (!category) return '#8e8e93'
  return category.color || DEFAULT_CATEGORY_COLORS[category.name] || '#8e8e93'
}

export function categoryIcon(category?: Category | null): string {
  if (!category) return '📦'
  if (category.image) return '🖼️'
  return category.icon || DEFAULT_CATEGORY_ICONS[category.name] || '📦'
}

export function displayCategoryIcon(category?: Category | null): string {
  // Images are rendered separately by <CategoryAvatar/>; this is the emoji fallback.
  return category?.icon || DEFAULT_CATEGORY_ICONS[category?.name ?? ''] || '📦'
}

// ---------------------------------------------------------------------------
// Split-category aware display helpers
// ---------------------------------------------------------------------------

export interface TxCategorySource {
  categoryId?: string
  splits?: TransactionSplit[]
}

/** Category shown as the leading avatar/label for a transaction (first split when split). */
export function primaryCategoryForTx(
  tx: TxCategorySource,
  categories: Category[]
): Category | undefined {
  if (tx.splits && tx.splits.length > 0) {
    return categories.find((item) => item.id === tx.splits![0].categoryId)
  }
  return categories.find((item) => item.id === tx.categoryId)
}

/** Human label for a transaction category, accounting for splits. */
export function categoryLabelForTx(tx: TxCategorySource, categories: Category[]): string {
  if (tx.splits && tx.splits.length > 0) {
    const names = tx.splits
      .map((split) => categories.find((item) => item.id === split.categoryId)?.name)
      .filter(Boolean) as string[]
    if (names.length === 0) return 'แยกหมวดหมู่'
    if (names.length === 1) return names[0]
    return `แยก ${tx.splits.length} หมวด`
  }
  return categories.find((item) => item.id === tx.categoryId)?.name ?? 'โอนเงิน'
}
