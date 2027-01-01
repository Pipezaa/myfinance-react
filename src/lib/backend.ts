import { callServer, rpc, type ApiResponse } from './api'
import { currentMonthKey, todayISO } from './format'
import {
  ACCOUNT_GRADIENTS,
  DEFAULT_CATEGORY_COLORS,
  DEFAULT_CATEGORY_ICONS,
  type Account,
  type AccountType,
  type AppState,
  type Asset,
  type AssetValue,
  type BackgroundImage,
  type Budget,
  type Category,
  type InvestmentTx,
  type Liability,
  type LiabilityPayment,
  type NewLoanInput,
  type LiabilityType,
  type Payee,
  type Preferences,
  type Status,
  type Tag,
  type Transaction,
  type TransactionSplit,
  type TxType,
} from './types'

export interface TransactionInputForServer extends Omit<Transaction, 'id' | 'serverRowIds'> {
  installmentMonths?: number
  updateAllInstallments?: boolean
}

/* -------------------------------------------------------------------------- */
/* helpers                                                                    */
/* -------------------------------------------------------------------------- */

const pad = (value: number) => String(value).padStart(2, '0')
/** Apps Script project timezone is Asia/Bangkok (UTC+7, no DST). */
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000

function bangkokParts(date: Date): { date: string; time: string } {
  // Shift UTC epoch by +7h and read UTC components => Bangkok wall-clock parts
  const shifted = new Date(date.getTime() + BANGKOK_OFFSET_MS)
  return {
    date: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  }
}

function bangkokDateTime(date: Date): string {
  const parts = bangkokParts(date)
  return `${parts.date}T${parts.time}`
}

function hasExplicitTimezone(text: string): boolean {
  return /(?:z|[+-]\d{2}:?\d{2})$/i.test(text) || /\b(?:GMT|UTC)\b/i.test(text)
}

function normalizeDateTime(value: unknown): string {
  if (!value) return ''
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    return bangkokDateTime(value)
  }
  const text = String(value).trim()
  if (!text) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${text}T12:00`

  // Server sends Google Sheets Date objects JSON-serialized as UTC ISO strings (…Z).
  // Convert those instants to Asia/Bangkok wall time (matches Code.gs timezone +07:00).
  if (hasExplicitTimezone(text)) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) return bangkokDateTime(date)
  }

  // Local/naive datetime coming from the form (YYYY-MM-DDTHH:mm[:ss]) — keep wall-clock as-is
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text)) {
    return `${text.slice(0, 10)}T${text.slice(11, 16)}`
  }

  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return ''
  return bangkokDateTime(date)
}

/** Normalize the sheet `timestamp` column into an ISO instant for sorting. */
function normalizeTimestamp(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function normalizeDateOnly(value: unknown): string {
  if (!value) return ''
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    return bangkokParts(value).date
  }
  const text = String(value).trim()
  if (!text) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  if (hasExplicitTimezone(text)) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) return bangkokParts(date).date
  }
  if (/^\d{4}-\d{2}-\d{2}[T ]/.test(text)) return text.slice(0, 10)
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return ''
  return bangkokParts(date).date
}

function parseCoordinate(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function parseBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  const text = String(value ?? '').toLowerCase()
  return text === 'true' || text === 'yes' || text === '1'
}

function parseList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean)
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function cleanPeriod(value: unknown): string {
  return String(value ?? '').replace(/'/g, '').trim()
}

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function dataUrlToFile(dataUrl: string, name: string): { base64: string; type: string; name: string } | null {
  const match = /^data:([^;]+);base64,(.*)$/.exec(dataUrl)
  if (!match) return null
  // Code.gs `uploadFileToDrive` decodes `base64Data.split(',')[1]`, so it needs the
  // FULL data URL (legacy app sends `FileReader.result`). Sending bare base64 makes
  // the Drive upload fail silently while the transaction still saves.
  return { base64: dataUrl, type: match[1], name }
}

/** Build the JSON string expected by Code.gs `fileData` from data-URL attachments. */
function attachmentFilesJson(images?: string[]): string {
  const files = (images ?? [])
    .map((image, index) => dataUrlToFile(image, `attachment-${index + 1}.jpg`))
    .filter((file): file is { base64: string; type: string; name: string } => Boolean(file))
  return files.length > 0 ? JSON.stringify(files) : ''
}

/* -------------------------------------------------------------------------- */
/* enums                                                                      */
/* -------------------------------------------------------------------------- */

const ACCOUNT_TYPE_FROM_SERVER: Record<string, AccountType> = {
  'credit card': 'credit',
  bank: 'bank',
  cash: 'cash',
  'investment clearing': 'investment',
  investment: 'investment',
  savings: 'savings',
  'account receivable': 'receivable',
}

const ACCOUNT_TYPE_TO_SERVER: Record<AccountType, string> = {
  credit: 'Credit Card',
  cash: 'Cash',
  bank: 'Bank',
  savings: 'Bank',
  investment: 'Investment Clearing',
  receivable: 'Account Receivable',
  other: 'Other',
}

const ASSET_TYPE_FROM_SERVER: Record<string, string> = {
  stock: 'หุ้น',
  fund: 'กองทุน',
  crypto: 'คริปโต',
  other: 'อื่นๆ',
}

const ASSET_TYPE_TO_SERVER: Record<string, string> = {
  หุ้น: 'Stock',
  กองทุน: 'Fund',
  คริปโต: 'Crypto',
  อื่นๆ: 'Other',
}

const LIABILITY_TYPE_MAP: Record<string, LiabilityType> = {
  'credit-card': 'credit-card',
  'credit card': 'credit-card',
  credit: 'credit-card',
  mortgage: 'mortgage',
  'home loan': 'mortgage',
  home: 'mortgage',
  auto: 'auto',
  car: 'auto',
  'car loan': 'auto',
  education: 'education',
  study: 'education',
  personal: 'personal',
  'personal loan': 'personal',
}

function mapLiabilityType(value: unknown): LiabilityType {
  const key = String(value ?? '').toLowerCase().trim()
  return LIABILITY_TYPE_MAP[key] ?? 'personal'
}

/* -------------------------------------------------------------------------- */
/* server -> app state                                                        */
/* -------------------------------------------------------------------------- */

export type RawRecord = Record<string, unknown>

/**
 * `Code.gs` runs `escapeHtml()` over master strings before saving (so the sheet can
 * hold `SCBRMS&amp;P500`); undo it when reading back for display.
 */
const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&#39;': "'",
  '&nbsp;': ' ',
}

export function unescapeHtml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|nbsp|#0*39);/gi, (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity)
}


/** Parse the server `custom_background_urls` JSON string (or an already-parsed array). */
export function parseBackgroundUrls(value: unknown): BackgroundImage[] {
  let list: unknown = value
  if (typeof value === 'string') {
    if (!value.trim()) return []
    try {
      list = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .map((item) => {
      if (typeof item === 'string') return { url: item }
      if (item && typeof item === 'object' && typeof (item as { url?: unknown }).url === 'string') {
        return item as BackgroundImage
      }
      return null
    })
    .filter((item): item is BackgroundImage => Boolean(item && item.url))
}

export function mapServerState(data: RawRecord, preferences: Preferences): AppState {
  const rawAccounts = (data.accounts as RawRecord[]) ?? []
  const rawCategories = (data.categories as RawRecord[]) ?? []
  const rawAssets = (data.assets as RawRecord[]) ?? []
  const rawPayees = (data.payees as RawRecord[]) ?? []
  const rawTags = (data.tags as RawRecord[]) ?? []
  const rawLiabilities = (data.liabilities as RawRecord[]) ?? []
  const rawBudgets = (data.budgets as RawRecord[]) ?? []
  const rawSettings = (data.settings as RawRecord | undefined) ?? {}
  const rawTransactions = (data.transactions as RawRecord[]) ?? []
  const rawInvestTx = (data.investmentTransactions as RawRecord[]) ?? []

  const accounts: Account[] = rawAccounts.map((row, index) => {
    const typeKey = String(row.type ?? '').toLowerCase().trim()
    const type = ACCOUNT_TYPE_FROM_SERVER[typeKey] ?? 'other'
    const status: Status = String(row.status ?? '').toLowerCase() === 'inactive' ? 'Inactive' : 'Active'
    return {
      id: String(row.id ?? ''),
      name: unescapeHtml(String(row.name ?? '')),
      type,
      status,
      initialBalance: num(row.initial_balance),
      notes: row.notes ? unescapeHtml(String(row.notes)) : undefined,
      image: row.image_url ? String(row.image_url) : undefined,
      creditLimit: type === 'credit' ? num(row.credit_limit) : undefined,
      cutoffDay: type === 'credit' && row.cutoff_date ? num(row.cutoff_date) : undefined,
      dueDay: type === 'credit' && row.due_date_day ? num(row.due_date_day) : undefined,
      gradient: ACCOUNT_GRADIENTS.includes(String(row.gradient ?? ''))
        ? String(row.gradient)
        : ACCOUNT_GRADIENTS[index % ACCOUNT_GRADIENTS.length],
    }
  })

  const categories: Category[] = rawCategories.map((row, index) => {
    const name = unescapeHtml(String(row.name ?? ''))
    const color = row.color
      ? String(row.color)
      : DEFAULT_CATEGORY_COLORS[name] ?? ['#007aff', '#34c759', '#af52de', '#ff9f0a', '#ff3b30', '#5ac8fa', '#5856d6', '#ffcc00', '#ff2d55'][index % 9]
    return {
      id: String(row.id ?? ''),
      name,
      type: String(row.type ?? '').toLowerCase() === 'income' ? 'income' : 'expense',
      status: String(row.status ?? '').toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
      image: row.image_url ? String(row.image_url) : undefined,
      color,
      icon: row.icon ? String(row.icon) : DEFAULT_CATEGORY_ICONS[name] ?? '📦',
      notes: row.notes ? unescapeHtml(String(row.notes)) : undefined,
    }
  })

  const assets: Asset[] = rawAssets.map((row) => {
    const rawType = String(row.type ?? '').trim()
    const mapped = ASSET_TYPE_FROM_SERVER[rawType.toLowerCase()]
    return {
      id: String(row.id ?? ''),
      name: unescapeHtml(String(row.name ?? '')),
      type: mapped ?? (rawType || 'อื่นๆ'),
      symbol: row.symbol ? String(row.symbol) : undefined,
      status: String(row.status ?? '').toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
      image: row.image_url ? String(row.image_url) : undefined,
      notes: row.notes ? unescapeHtml(String(row.notes)) : undefined,
    }
  })

  const payees: Payee[] = rawPayees.map((row) => ({
    id: String(row.id ?? ''),
    name: unescapeHtml(String(row.name ?? '')),
    status: String(row.status ?? '').toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
    image: row.image_url ? String(row.image_url) : undefined,
  }))

  const tags: Tag[] = rawTags.map((row) => ({
    id: String(row.id ?? ''),
    name: unescapeHtml(String(row.name ?? '')),
    status: String(row.status ?? '').toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
    image: row.image_url ? String(row.image_url) : undefined,
  }))

  const liabPayments = deriveLiabilityPayments(rawTransactions, rawLiabilities)
  const liabilities: Liability[] = rawLiabilities.map((row) => {
    const principal = num(row.principal_amount)
    const id = String(row.id ?? '')
    return {
      id,
      name: unescapeHtml(String(row.name ?? '')),
      type: mapLiabilityType(row.type),
      status: String(row.status ?? '').toLowerCase() === 'inactive' ? 'Inactive' : 'Active',
      principal,
      remaining: row.current_balance !== undefined && row.current_balance !== '' ? num(row.current_balance) : principal,
      rate: num(row.interest_rate),
      monthly: num(row.monthly_payment),
      dueDay: num(row.due_day, 1) || 1,
      notes: row.notes ? unescapeHtml(String(row.notes)) : undefined,
      image: row.image_url ? String(row.image_url) : undefined,
      startDate: row.start_date ? normalizeDateOnly(row.start_date) : undefined,
      payments: (liabPayments.get(id) ?? []).sort((a, b) => b.date.localeCompare(a.date)),
    }
  })

  const budgets: Budget[] = rawBudgets.map((row) => {
    const rawPeriod = cleanPeriod(row.period)
    return {
      id: String(row.id ?? ''),
      categoryId: String(row.category_id ?? row.categoryId ?? ''),
      amount: num(row.amount ?? row.budget_amount ?? row.budgetAmount),
      period: /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : currentMonthKey(),
    }
  })

  const transactions = mapServerTransactions(rawTransactions)

  const investmentTransactions: InvestmentTx[] = rawInvestTx.map((row) => {
    const typeRaw = String(row.type ?? '').toLowerCase()
    const type: InvestmentTx['type'] = typeRaw === 'sell' ? 'Sell' : typeRaw === 'dividend' ? 'Dividend' : 'Buy'
    const units = num(row.units)
    const price = num(row.price_per_unit)
    const fees = num(row.fees)
    const fallbackAmount =
      type === 'Dividend' ? num(row.amount) : units * price + (type === 'Buy' ? fees : -fees)
    const images = parseList(row.attachment_url)
    return {
      id: String(row.id ?? ''),
      // Investments use datetime-local (same as the legacy app), so keep the time.
      date: normalizeDateTime(row.date),
      assetId: String(row.asset_id ?? ''),
      cashAccountId: String(row.cash_account_id ?? ''),
      type,
      units,
      price,
      fees,
      amount: row.total_amount !== undefined && row.total_amount !== '' ? num(row.total_amount) : fallbackAmount,
      note: row.description ? unescapeHtml(String(row.description)) : undefined,
      noteHtml: row.note_html ? String(row.note_html) : undefined,
      image: images[0],
      images: images.length > 0 ? images : undefined,
      linkedTxId: row.linked_tx_id ? String(row.linked_tx_id) : undefined,
      realizedGainLoss: row.realized_gain_loss !== undefined && row.realized_gain_loss !== '' ? num(row.realized_gain_loss) : undefined,
    }
  })

  const assetValuesRaw = (data.assetValues as RawRecord[] | undefined) ?? []
  // asset values are usually embedded per-asset as latest_value only; history comes via getAssetValues on demand.
  const assetValues = assetValuesRaw.map((row) => ({
    id: String(row.id ?? ''),
    assetId: String(row.asset_id ?? ''),
    date: normalizeDateOnly(row.date),
    value: num(row.value),
  }))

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
    preferences: {
      ...preferences,
      customBackgroundUrl: rawSettings.custom_background_url
        ? String(rawSettings.custom_background_url)
        : undefined,
      customBackgroundUrls: parseBackgroundUrls(rawSettings.custom_background_urls),
    },
  }
}

function isSplitParentGroup(rows: RawRecord[]): boolean {
  if (rows.length < 2) return false
  if (!rows.every((row) => String(row.type ?? '').toLowerCase() === 'expense')) return false
  if (rows.some((row) => String(row.account_to ?? '').startsWith('liability_'))) return false
  return rows.every((row) => Boolean(row.category))
}

/**
 * Loan repayments (recordLoanRepayment) are stored as paired rows sharing
 * split_parent_id: an Expense (interest) + a Transfer whose account_to is
 * `liability_<id>`. Derive the liability payment history from those rows.
 */
function deriveLiabilityPayments(
  rows: RawRecord[],
  rawLiabilities: RawRecord[]
): Map<string, LiabilityPayment[]> {
  const result = new Map<string, LiabilityPayment[]>()
  const byParent = new Map<string, RawRecord[]>()
  rows.forEach((row) => {
    const parent = row.split_parent_id ? String(row.split_parent_id) : ''
    if (!parent) return
    const list = byParent.get(parent) ?? []
    list.push(row)
    byParent.set(parent, list)
  })

  const groups: RawRecord[][] = [...byParent.values()]
  rows.forEach((row) => {
    if (row.split_parent_id) return
    const type = String(row.type ?? '').toLowerCase()
    const isPrincipal = type === 'transfer' && String(row.account_to ?? '').startsWith('liability_')
    const isInterest =
      type === 'expense' && String(row.description ?? '').includes('ดอกเบี้ยเงินกู้:')
    if (isPrincipal || isInterest) groups.push([row])
  })

  groups.forEach((group) => {
    const principalRow = group.find(
      (row) =>
        String(row.type ?? '').toLowerCase() === 'transfer' &&
        String(row.account_to ?? '').startsWith('liability_')
    )
    const interestRows = group.filter(
      (row) => row !== principalRow && String(row.type ?? '').toLowerCase() === 'expense'
    )
    const interest = interestRows.reduce((sum, row) => sum + num(row.amount), 0)
    const principal = principalRow ? num(principalRow.amount) : 0

    let liabilityId = principalRow
      ? String(principalRow.account_to).slice('liability_'.length)
      : ''
    if (!liabilityId && interestRows.length > 0) {
      const description = String(interestRows[0].description ?? '')
      const liabilityName = description.split('ดอกเบี้ยเงินกู้:')[1]?.trim() ?? ''
      const liability = rawLiabilities.find(
        (row) => String(row.name ?? '').trim() === liabilityName
      )
      if (liability?.id) liabilityId = String(liability.id)
    }
    if (!liabilityId || (principal <= 0 && interest <= 0)) return

    const primary = principalRow ?? interestRows[0]
    const payment: LiabilityPayment = {
      id: String(primary.id ?? liabilityId),
      date: normalizeDateTime(primary.date),
      amount: principal + interest,
      principal,
      interest,
      accountId: String(primary.account_from ?? ''),
    }
    const list = result.get(liabilityId) ?? []
    list.push(payment)
    result.set(liabilityId, list)
  })

  return result
}

/**
 * Re-derive liability payment history from the *merged* transaction list.
 * Delta sync only downloads changed rows, so deriving history from a single
 * response would drop older payments. This runs after every merge.
 */
function deriveLiabilityPaymentsFromTransactions(
  transactions: Transaction[],
  liabilities: Liability[]
): Map<string, LiabilityPayment[]> {
  const result = new Map<string, LiabilityPayment[]>()
  const byParent = new Map<string, Transaction[]>()
  transactions.forEach((tx) => {
    if (!tx.splitParentId) return
    const list = byParent.get(tx.splitParentId) ?? []
    list.push(tx)
    byParent.set(tx.splitParentId, list)
  })

  const groups: Transaction[][] = [...byParent.values()]
  transactions.forEach((tx) => {
    if (tx.splitParentId) return
    const isPrincipal = tx.type === 'transfer' && Boolean(tx.toAccountId?.startsWith('liability_'))
    const isInterest = tx.type === 'expense' && tx.note.includes('ดอกเบี้ยเงินกู้:')
    if (isPrincipal || isInterest) groups.push([tx])
  })

  groups.forEach((group) => {
    const principalTx = group.find(
      (tx) => tx.type === 'transfer' && Boolean(tx.toAccountId?.startsWith('liability_'))
    )
    const interestTxs = group.filter(
      (tx) => tx !== principalTx && tx.type === 'expense' && tx.note.includes('ดอกเบี้ยเงินกู้:')
    )
    const principal = principalTx?.amount ?? 0
    const interest = interestTxs.reduce((sum, tx) => sum + tx.amount, 0)

    let liabilityId = principalTx?.toAccountId?.slice('liability_'.length) ?? ''
    if (!liabilityId && interestTxs.length > 0) {
      const name = interestTxs[0].note.split('ดอกเบี้ยเงินกู้:')[1]?.trim() ?? ''
      const liability = liabilities.find((item) => item.name.trim() === name)
      if (liability) liabilityId = liability.id
    }
    if (!liabilityId || (principal <= 0 && interest <= 0)) return

    const primary = principalTx ?? interestTxs[0]
    const payment: LiabilityPayment = {
      id: primary.id,
      date: primary.date,
      amount: principal + interest,
      principal,
      interest,
      accountId: primary.accountId,
    }
    const list = result.get(liabilityId) ?? []
    list.push(payment)
    result.set(liabilityId, list)
  })

  result.forEach((list) => list.sort((a, b) => b.date.localeCompare(a.date)))
  return result
}

export function mapServerTransactions(rows: RawRecord[]): Transaction[] {
  const bySplitParent = new Map<string, RawRecord[]>()
  rows.forEach((row) => {
    const parent = row.split_parent_id ? String(row.split_parent_id) : ''
    if (!parent) return
    const list = bySplitParent.get(parent) ?? []
    list.push(row)
    bySplitParent.set(parent, list)
  })

  const splitParents = new Set<string>()
  bySplitParent.forEach((items, parentId) => {
    if (isSplitParentGroup(items)) splitParents.add(parentId)
  })

  const result: Transaction[] = []
  const consumedSplitGroups = new Set<string>()

  rows.forEach((row) => {
    const splitParent = row.split_parent_id ? String(row.split_parent_id) : ''
    if (splitParent && splitParents.has(splitParent)) {
      if (consumedSplitGroups.has(splitParent)) return
      consumedSplitGroups.add(splitParent)
      const items = bySplitParent.get(splitParent) ?? []
      const first = items[0]
      const splits: TransactionSplit[] = items.map((item) => ({
        categoryId: String(item.category ?? ''),
        amount: num(item.amount),
      }))
      const images = parseList(first.attachment_url)
      const paidParent = items.find((item) => item.payment_tx_id)?.payment_tx_id
      const splitLatitude = parseCoordinate(first.latitude)
      const splitLongitude = parseCoordinate(first.longitude)
      // Use the newest timestamp in the group: editing any split row rewrites it.
      const recordedAt = items
        .map((item) => normalizeTimestamp(item.timestamp))
        .filter((value): value is string => Boolean(value))
        .sort()
        .pop()
      result.push({
        id: String(first.id ?? splitParent),
        serverRowIds: items.map((item) => String(item.id ?? '')),
        date: normalizeDateTime(first.date),
        type: 'expense',
        accountId: String(first.account_from ?? first.account_to ?? ''),
        amount: splits.reduce((sum, split) => sum + split.amount, 0),
        splits,
        note: unescapeHtml(String(first.description ?? '')),
        payeeId: first.payee_id ? String(first.payee_id) : undefined,
        tagIds: parseList(first.tags),
        isPaid: items.some((item) => parseBool(item.is_paid)),
        paymentTxId: paidParent ? String(paidParent) : undefined,
        image: images[0],
        images: images.length > 0 ? images : undefined,
        splitParentId: splitParent,
        latitude: splitLatitude,
        longitude: splitLongitude,
        placeName: first.place_name ? unescapeHtml(String(first.place_name)) : undefined,
        noteHtml: first.note_html ? String(first.note_html) : undefined,
        recordedAt,
      })
      return
    }

    const typeRaw = String(row.type ?? '').toLowerCase()
    const type: TxType = typeRaw === 'income' ? 'income' : typeRaw === 'transfer' ? 'transfer' : 'expense'
    const accountFrom = String(row.account_from ?? '')
    const accountTo = String(row.account_to ?? '')
    const accountId = type === 'income' ? accountTo || accountFrom : accountFrom || accountTo
    const toAccountId =
      type === 'transfer' && accountTo ? accountTo : undefined
    const images = parseList(row.attachment_url)

    result.push({
      id: String(row.id ?? ''),
      date: normalizeDateTime(row.date),
      type,
      accountId,
      toAccountId,
      categoryId: row.category ? String(row.category) : undefined,
      payeeId: row.payee_id ? String(row.payee_id) : undefined,
      tagIds: parseList(row.tags),
      amount: num(row.amount),
      note: unescapeHtml(String(row.description ?? '')),
      image: images[0],
      images: images.length > 0 ? images : undefined,
      isPaid: parseBool(row.is_paid),
      installmentParentId: row.installment_parent_id ? String(row.installment_parent_id) : undefined,
      installmentNo: row.installment_current_month ? num(row.installment_current_month) : undefined,
      installmentTotal: row.installment_total_months ? num(row.installment_total_months) : undefined,
      splitParentId: row.split_parent_id ? String(row.split_parent_id) : undefined,
      paymentTxId: row.payment_tx_id ? String(row.payment_tx_id) : undefined,
      latitude: parseCoordinate(row.latitude),
      longitude: parseCoordinate(row.longitude),
      placeName: row.place_name ? unescapeHtml(String(row.place_name)) : undefined,
      noteHtml: row.note_html ? String(row.note_html) : undefined,
      recordedAt: normalizeTimestamp(row.timestamp),
    })
  })

  return result.sort((a, b) => b.date.localeCompare(a.date))
}

export interface FetchStateOptions {
  /** Cached state used as the base when doing a delta sync. */
  previous?: AppState
  /** Timestamp (ISO) used by the server to return only changed transactions. */
  lastSyncTime?: string | null
  /** Force a complete transaction download (used after creating new rows). */
  fullSync?: boolean
  /** Reuse cached asset price history instead of fetching every asset. */
  previousAssetValues?: AssetValue[]
  /** Force a fresh price-history fetch even when cached values exist. */
  forceAssetValues?: boolean
  /** Locally-created ids that are replaced by the server rows in this sync. */
  optimisticIds?: string[]
  /**
   * Receives the server clock (`serverTime`) from the response. The caller stores
   * it as the delta-sync cursor so a skewed device clock cannot skip rows.
   */
  onServerTime?: (iso: string) => void
}

export function mergeDeltaTransactions(
  base: Transaction[],
  delta: Transaction[],
  deletedIds: Set<string>
): Transaction[] {
  const byId = new Map<string, Transaction>()

  base.forEach((tx) => {
    if (deletedIds.has(tx.id)) return
    if (tx.serverRowIds?.some((rowId) => deletedIds.has(rowId))) return
    byId.set(tx.id, tx)
  })

  delta.forEach((tx) => {
    // A split group can be rebuilt with a new first-row id; drop the old group.
    if (tx.splitParentId) {
      for (const [id, existing] of byId) {
        if (existing.splitParentId === tx.splitParentId && id !== tx.id) byId.delete(id)
      }
    }
    byId.set(tx.id, tx)
  })

  return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date))
}

export async function fetchState(
  preferences: Preferences,
  options: FetchStateOptions = {}
): Promise<AppState> {
  const useDelta = Boolean(options.previous && options.lastSyncTime && !options.fullSync)
  const args = useDelta ? { lastSyncTime: options.lastSyncTime } : { fullSync: true }

  let res: ApiResponse
  try {
    res = await rpc('getInitialData', [args], 6)
  } catch (err) {
    if (!useDelta) throw err
    // A failed delta sync must never leave the app without data: retry a full sync.
    res = await rpc('getInitialData', [{ fullSync: true }], 6)
  }
  if (!res || res.success === false || !res.data) {
    throw new Error(res?.message || 'โหลดข้อมูลจากเซิร์ฟเวอร์ไม่สำเร็จ')
  }

  const raw = res.data as RawRecord
  const serverTime = typeof (res as { serverTime?: unknown }).serverTime === 'string'
    ? String((res as { serverTime?: string }).serverTime)
    : ''
  if (serverTime) options.onServerTime?.(serverTime)
  const mapped = mapServerState(raw, preferences)
  const rawAssets = (raw.assets as RawRecord[]) ?? []

  const transactions = useDelta
    ? mergeDeltaTransactions(
        (options.previous?.transactions ?? []).filter(
          (tx) => !options.optimisticIds?.includes(tx.id)
        ),
        mapped.transactions,
        new Set((res.deletedTransactionIds as string[] | undefined) ?? [])
      )
    : mapped.transactions

  // Payment history is derived data: recompute it from the merged transactions so
  // delta sync never drops older repayments.
  const liabilityPayments = deriveLiabilityPaymentsFromTransactions(
    transactions,
    mapped.liabilities
  )
  const liabilities = mapped.liabilities.map((item) => ({
    ...item,
    payments: liabilityPayments.get(item.id) ?? [],
  }))

  const state: AppState = { ...mapped, transactions, liabilities }

  const histories = await Promise.all(
    state.assets.map(async (asset) => {
      const existing = (options.previousAssetValues ?? []).filter((item) => item.assetId === asset.id)
      // Reuse cached history unless the caller asked for fresh values (keeps write
      // refreshes cheap), but keep it as a fallback when the fetch fails.
      if (!options.forceAssetValues && existing.length > 0) return existing
      try {
        const values = await fetchAssetValues(asset.id)
        if (values.length > 0) return values
      } catch {
        /* ignore per-asset history errors */
      }
      if (existing.length > 0) return existing
      const rawAsset = rawAssets.find((item) => String(item.id ?? '') === asset.id)
      const latest = rawAsset?.latest_value
      if (latest !== undefined && latest !== null && latest !== '' && Number.isFinite(Number(latest))) {
        return [{ id: `latest-${asset.id}`, assetId: asset.id, date: todayISO(), value: Number(latest) }]
      }
      return []
    })
  )

  return { ...state, assetValues: histories.flat() }
}

/** Fetch price/value history for one asset (stored in a separate sheet, not returned by getInitialData) */
export async function fetchAssetValues(assetId: string) {
  const res = await callServer('getAssetValues', [assetId])
  if (!res || res.success === false) return []
  const rows = (res.data as RawRecord[]) ?? []
  return rows.map((row) => ({
    id: String(row.id ?? ''),
    assetId: String(row.asset_id ?? assetId),
    date: normalizeDateOnly(row.date),
    value: num(row.value),
  }))
}

/* -------------------------------------------------------------------------- */
/* app state -> server writes                                                 */
/* -------------------------------------------------------------------------- */

function imagePayload(image: string | undefined, forTransaction: boolean): RawRecord {
  if (!image) return {}
  if (image.startsWith('data:')) {
    const file = dataUrlToFile(image, forTransaction ? 'attachment.jpg' : 'image.jpg')
    if (!file) return {}
    return { fileData: JSON.stringify(forTransaction ? [file] : file) }
  }
  return forTransaction ? { attachment_url: image } : { image_url: image }
}

function transactionAttachmentPayload(
  images: string[],
  options: { isEdit?: boolean; existingImages?: string[] } = {}
): RawRecord {
  const payload: RawRecord = {}
  const dataImages = images.filter((item) => item.startsWith('data:'))
  const urls = images.filter((item) => !item.startsWith('data:'))

  if (dataImages.length > 0) {
    const files = dataImages
      .map((img, index) => dataUrlToFile(img, `attachment-${index + 1}.jpg`))
      .filter((file): file is { base64: string; type: string; name: string } => Boolean(file))
    if (files.length > 0) payload.fileData = JSON.stringify(files)
  }

  if (urls.length > 0) {
    payload.attachment_url = urls.join(',')
  } else if (options.isEdit) {
    // clear/allow server to append new uploads to an empty existing value
    payload.attachment_url = ''
  }

  if (options.isEdit && options.existingImages && options.existingImages.length > 0) {
    const removed = options.existingImages.filter((url) => !url.startsWith('data:') && !images.includes(url))
    if (removed.length > 0) payload.attachmentsToDelete = removed.join(',')
  }

  return payload
}

export function buildTxPayload(
  input: TransactionInputForServer,
  options: {
    isEdit?: boolean
    existingId?: string
    existingInstallmentTotal?: number
    existingImages?: string[]
  } = {}
): RawRecord {
  const type = input.type === 'income' ? 'Income' : input.type === 'transfer' ? 'Transfer' : 'Expense'
  const usingSplit = Boolean(input.splits && input.splits.length > 0) && type === 'Expense'

  const payload: RawRecord = {
    type,
    date: input.date,
    amount: input.amount,
    description: input.note || '',
    // is_paid is owned by the credit-card bill flow (blank = unpaid, true = paid).
    // Never overwrite it from the generic transaction form; the server preserves
    // the existing cell value on edit and leaves it blank on create.
    payee_id: input.payeeId || '',
    tags: { existing: input.tagIds ?? [], new: [] },
  }

  if (type === 'Income') payload.account_to = input.accountId
  else if (type === 'Expense') payload.account_from = input.accountId
  else {
    payload.account_from = input.accountId
    payload.account_to = input.toAccountId || ''
  }

  // Location (GPS) — send blank strings when cleared so editing can clear the sheet cells
  payload.latitude =
    input.latitude !== undefined && input.latitude !== null && Number.isFinite(Number(input.latitude))
      ? Number(input.latitude)
      : ''
  payload.longitude =
    input.longitude !== undefined && input.longitude !== null && Number.isFinite(Number(input.longitude))
      ? Number(input.longitude)
      : ''
  // Human-readable place for the coordinates + rich-text detail (plain `description` stays canonical).
  payload.place_name = input.placeName || ''
  payload.note_html = input.noteHtml || ''

  if (usingSplit) {
    payload.category = null
    payload.is_split = true
    payload.splits = (input.splits ?? []).map((split) => ({ category: split.categoryId, amount: split.amount }))
  } else if (type !== 'Transfer') {
    payload.category = input.categoryId || ''
  }

  const images =
    input.images && input.images.length > 0
      ? input.images
      : input.image
        ? [input.image]
        : []
  Object.assign(payload, transactionAttachmentPayload(images, options))

  if (!options.isEdit && input.installmentMonths && input.installmentMonths > 1 && type === 'Expense') {
    payload.is_installment = true
    payload.installment_months = input.installmentMonths
  }

  if (options.isEdit) {
    payload.id = options.existingId
    if (options.existingInstallmentTotal && options.existingInstallmentTotal > 1) {
      payload.installment_months = input.installmentMonths ?? options.existingInstallmentTotal
      payload.update_all_installments = Boolean(input.updateAllInstallments)
    }
  }

  return payload
}

function sheetForKind(kind: 'account' | 'category' | 'asset' | 'payee' | 'tag' | 'liability'): string {
  switch (kind) {
    case 'account':
      return 'Accounts'
    case 'category':
      return 'Categories'
    case 'asset':
      return 'Assets'
    case 'payee':
      return 'Payees'
    case 'tag':
      return 'Tags'
    case 'liability':
      return 'Liabilities'
  }
}

export function buildMasterPayload(kind: 'account' | 'category' | 'asset' | 'payee' | 'tag' | 'liability', entity: unknown, isEdit: boolean): RawRecord {
  const record = entity as Record<string, unknown>
  const payload: RawRecord = {
    name: record.name,
    status: record.status ?? 'Active',
    ...(isEdit ? { id: record.id } : {}),
  }

  if (kind === 'account') {
    payload.type = ACCOUNT_TYPE_TO_SERVER[(record.type as AccountType) ?? 'other'] ?? 'Other'
    payload.initial_balance = num(record.initialBalance)
    payload.notes = record.notes ?? ''
    payload.gradient = record.gradient ?? ''
    if (record.type === 'credit') {
      payload.credit_limit = num(record.creditLimit)
      payload.cutoff_date = record.cutoffDay ?? ''
      payload.due_date_day = record.dueDay ?? ''
    }
    Object.assign(payload, imagePayload(record.image as string | undefined, false))
  } else if (kind === 'category') {
    payload.type = record.type === 'income' ? 'Income' : 'Expense'
    payload.notes = record.notes ?? ''
    payload.icon = record.icon ?? ''
    payload.color = record.color ?? ''
    Object.assign(payload, imagePayload(record.image as string | undefined, false))
  } else if (kind === 'asset') {
    const assetType = String(record.type ?? 'อื่นๆ')
    payload.type = ASSET_TYPE_TO_SERVER[assetType] ?? assetType
    payload.symbol = record.symbol ?? ''
    payload.notes = record.notes ?? ''
    Object.assign(payload, imagePayload(record.image as string | undefined, false))
  } else if (kind === 'payee' || kind === 'tag') {
    Object.assign(payload, imagePayload(record.image as string | undefined, false))
  } else if (kind === 'liability') {
    payload.type = record.type ?? 'personal'
    payload.principal_amount = num(record.principal)
    payload.current_balance = record.remaining !== undefined ? num(record.remaining) : num(record.principal)
    payload.interest_rate = num(record.rate)
    payload.monthly_payment = num(record.monthly)
    payload.due_day = record.dueDay ?? 1
    payload.notes = record.notes ?? ''
    if (!isEdit) payload.start_date = todayISO()
    Object.assign(payload, imagePayload(record.image as string | undefined, false))
  }

  return payload
}

function normalizeResult(res: ApiResponse | undefined): ApiResponse {
  if (!res) return { success: false, message: 'ไม่มีการตอบกลับจากเซิร์ฟเวอร์' }
  return res
}

/**
 * Visual metadata (category emoji/color, account card gradient) lives in optional
 * sheet columns. Code.gs' generic saveMaster already persists any column that
 * exists, and exposes top-level ensureColumn via rpcAny, so we add the columns
 * automatically the first time a master is saved — no Code.gs changes required.
 */
let visualColumnsPromise: Promise<void> | null = null
async function ensureVisualColumns(): Promise<void> {
  if (!visualColumnsPromise) {
    visualColumnsPromise = (async () => {
      try {
        await callServer('ensureColumn', ['Categories', 'color'], 2)
        await callServer('ensureColumn', ['Categories', 'icon'], 2)
        await callServer('ensureColumn', ['Accounts', 'gradient'], 2)
      } catch {
        visualColumnsPromise = null
      }
    })()
  }
  await visualColumnsPromise
}

/**
 * Older Liabilities sheets only have the core loan columns. `monthly_payment` and
 * `due_day` are optional columns used by the React UI; add them through the existing
 * `ensureColumn` RPC so the generic saveMaster persists them (Code.gs stays untouched).
 */
let liabilityColumnsPromise: Promise<void> | null = null
async function ensureLiabilityColumns(): Promise<void> {
  if (!liabilityColumnsPromise) {
    liabilityColumnsPromise = (async () => {
      try {
        await callServer('ensureColumn', ['Liabilities', 'monthly_payment'], 2)
        await callServer('ensureColumn', ['Liabilities', 'due_day'], 2)
      } catch {
        liabilityColumnsPromise = null
      }
    })()
  }
  await liabilityColumnsPromise
}

export const backend = {
  /** Create a new transaction (supports split & installment creation on the server) */
  async submitTransaction(input: TransactionInputForServer, existing?: Transaction): Promise<ApiResponse> {
    if (!existing) {
      return normalizeResult(await callServer('saveTransaction', [buildTxPayload(input)]))
    }

    const existingRowIds = existing.serverRowIds?.length ? existing.serverRowIds : [existing.id]
    const wantsSplit = Boolean(input.splits && input.splits.length > 0)
    const wasSplit = Boolean(existing.splits && existing.splits.length > 0)

    const existingImages = existing.images ?? (existing.image ? [existing.image] : [])

    // Split <-> non-split conversions: remove old row(s) and create fresh
    if (wantsSplit || wasSplit) {
      for (const rowId of existingRowIds) {
        await callServer('deleteTransaction', [rowId], 4)
      }
      return normalizeResult(await callServer('saveTransaction', [buildTxPayload(input)]))
    }

    return normalizeResult(
      await callServer('saveTransaction', [
        buildTxPayload(input, {
          isEdit: true,
          existingId: existing.id,
          existingInstallmentTotal: existing.installmentTotal,
          existingImages,
        }),
      ])
    )
  },

  async deleteTransaction(id: string, deleteAllInstallments = false): Promise<ApiResponse> {
    return normalizeResult(await callServer('deleteTransaction', [id, deleteAllInstallments], 4))
  },

  async deleteTransactions(ids: string[]): Promise<ApiResponse> {
    let last: ApiResponse = { success: true }
    for (const id of ids) {
      last = normalizeResult(await callServer('deleteTransaction', [id], 4))
      if (last.success === false) return last
    }
    return last
  },

  async saveMaster(
    kind: 'account' | 'category' | 'asset' | 'payee' | 'tag' | 'liability',
    entity: Account | Category | Asset | Payee | Tag | Liability,
    isEdit: boolean
  ): Promise<ApiResponse> {
    if (kind === 'account' || kind === 'category') {
      await ensureVisualColumns()
    }
    if (kind === 'liability') {
      await ensureLiabilityColumns()
    }
    const payload = buildMasterPayload(kind, entity, isEdit)
    return normalizeResult(await callServer('saveMaster', [payload, sheetForKind(kind)]))
  },

  async deleteMaster(kind: 'account' | 'category' | 'asset' | 'payee' | 'tag' | 'liability', id: string): Promise<ApiResponse> {
    return normalizeResult(await callServer('deleteMaster', [id, sheetForKind(kind)], 4))
  },

  async saveBudget(budget: Budget, isEdit: boolean): Promise<ApiResponse> {
    return normalizeResult(
      await callServer('saveBudget', [
        {
          ...(isEdit ? { id: budget.id } : {}),
          category_id: budget.categoryId,
          amount: budget.amount,
          period: /^\d{4}-\d{2}$/.test(budget.period) ? budget.period : currentMonthKey(),
        },
      ])
    )
  },

  async deleteBudget(id: string): Promise<ApiResponse> {
    return normalizeResult(await callServer('deleteBudget', [id], 4))
  },

  async payCreditCard(
    cardAccountId: string,
    fromAccountId: string,
    amount: number,
    transactionIdsToPay: string[],
    date?: string,
    images?: string[],
    note?: string,
    noteHtml?: string
  ): Promise<ApiResponse> {
    return normalizeResult(
      await callServer('payCreditCardBill', [
        {
          accountId: cardAccountId,
          paymentAccountId: fromAccountId,
          amount,
          transactionIdsToPay,
          date: date || new Date().toISOString(),
          note: note || '',
          note_html: noteHtml || '',
          fileData: attachmentFilesJson(images),
        },
      ])
    )
  },

  async payLiability(
    liabilityId: string,
    accountId: string,
    input: {
      principal: number
      interest: number
      date?: string
      payeeId?: string
      note?: string
      noteHtml?: string
      images?: string[]
    },
    hasInterestCategory: boolean
  ): Promise<ApiResponse> {
    if (input.interest > 0 && !hasInterestCategory) {
      await callServer('saveMaster', [{ name: 'ดอกเบี้ยจ่าย', type: 'Expense', status: 'Active' }, 'Categories'])
    }
    return normalizeResult(
      await callServer('recordLoanRepayment', [
        {
          liabilityId,
          paymentAccountId: accountId,
          payee_id: input.payeeId || '',
          date: input.date || new Date().toISOString(),
          principal: input.principal,
          interest: input.interest,
          note: input.note || '',
          note_html: input.noteHtml || '',
          fileData: attachmentFilesJson(input.images),
        },
      ])
    )
  },

  /** Create a new liability and its "money received" transfer in one call (Code.gs recordNewLoan). */
  async recordNewLoan(input: NewLoanInput): Promise<ApiResponse> {
    const payload: RawRecord = {
      name: input.name,
      type: input.type,
      principal_amount: input.principal,
      interest_rate: input.rate,
      start_date: input.startDate,
      deposit_account_id: input.depositAccountId,
    }
    const fileData = attachmentFilesJson(input.images)
    if (fileData) payload.fileData = fileData
    return normalizeResult(await callServer('recordNewLoan', [payload], 4))
  },

  async saveInvestmentTx(input: Omit<InvestmentTx, 'id'>): Promise<ApiResponse> {
    const images = input.images && input.images.length > 0 ? input.images : input.image ? [input.image] : []
    const attachmentPayload = transactionAttachmentPayload(images, {})
    if (input.type === 'Dividend') {
      return normalizeResult(
        await callServer('saveInvestmentDividend', [
          {
            asset_id: input.assetId,
            date: input.date,
            amount: input.amount,
            cash_account_id: input.cashAccountId,
            ...attachmentPayload,
          },
        ])
      )
    }
    return normalizeResult(
      await callServer('saveInvestmentTransaction', [
        {
          asset_id: input.assetId,
          type: input.type,
          date: input.date,
          units: input.units,
          price_per_unit: input.price,
          fees: input.fees,
          cash_account_id: input.cashAccountId,
          note: input.note || '',
          note_html: input.noteHtml || '',
          ...attachmentPayload,
        },
      ])
    )
  },

  async saveAssetValue(assetId: string, date: string, value: number): Promise<ApiResponse> {
    return normalizeResult(await callServer('saveAssetValue', [{ asset_id: assetId, date, value }]))
  },

  async setServerTheme(themeId: string): Promise<ApiResponse> {
    return normalizeResult(await callServer('saveSettings', [{ selected_theme_id: themeId }], 2))
  },

  /** Upload a background image to Drive and store its URL in Apps Script UserProperties. */
  async saveCustomBackground(
    file: { base64: string; type: string; name: string },
    themeId: string
  ): Promise<ApiResponse> {
    return normalizeResult(
      await callServer(
        'saveSettings',
        [{ custom_background_file: file, selected_theme_id: themeId }],
        3
      )
    )
  },

  /** Clear the active server-side custom background (keeps history + selected predefined theme). */
  async clearCustomBackground(themeId: string): Promise<ApiResponse> {
    return normalizeResult(await callServer('saveSettings', [{ selected_theme_id: themeId }], 3))
  },

  /** Switch the active background to one already stored in the history list. */
  async selectCustomBackground(url: string, themeId: string): Promise<ApiResponse> {
    return normalizeResult(
      await callServer(
        'saveSettings',
        [{ custom_background_select: url, selected_theme_id: themeId }],
        3
      )
    )
  },

  /** Remove one background from the history list (and trash its Drive file). */
  async deleteCustomBackground(url: string, themeId: string): Promise<ApiResponse> {
    return normalizeResult(
      await callServer(
        'saveSettings',
        [{ custom_background_delete: url, selected_theme_id: themeId }],
        3
      )
    )
  },

  async clearServerCache(): Promise<ApiResponse> {
    return normalizeResult(await callServer('clearServerCache', []))
  },
}

export type { Status }
