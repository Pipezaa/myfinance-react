import { useEffect, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { CachedImage } from '@/components/common/CachedImage'
import { AttachmentThumb, isImageAttachmentUrl } from '@/components/common/AttachmentThumb'
import { PhotoDeck, SinglePhotoCard } from '@/components/common/PhotoDeck'
import { LocationMap } from '@/components/common/LocationMap'
import { useLightbox } from '@/components/common/ImageLightbox'
import { SortableTh } from '@/components/common/SortableHeader'
import { useTableSort } from '@/lib/tableSort'
import { useData } from '@/lib/store'
import { useTxDialog } from './TransactionDialogProvider'
import { useDrilldown, type DrilldownFilter } from '@/components/reports/DrilldownProvider'
import { LiabilityDetailDialog } from '@/components/liabilities/LiabilityDetailDialog'
import { AssetPriceDialog } from '@/components/investments/AssetPriceDialog'
import { formatDate, formatDateTime, formatMoney, formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { RichNoteView } from '@/components/common/RichNoteEditor'
import {
  assetStats,
  investmentPositions,
  liabilityBalanceAsOf,
  liabilityPaymentStats,
} from '@/lib/analytics'
import type {
  Asset,
  InvestmentTx,
  Liability,
  Transaction,
} from '@/lib/types'
import { categoryLabelForTx, primaryCategoryForTx } from '@/lib/types'
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  Layers,
  Pencil,
  Percent,
  Tag,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

interface TransactionDetailDialogProps {
  transaction: Transaction | null
  onClose: () => void
}

const TYPE_LABEL: Record<Transaction['type'], string> = {
  income: 'รายรับ',
  expense: 'รายจ่าย',
  transfer: 'โอนเงิน',
}

type LoanContext = { liability: Liability; kind: 'principal' | 'interest' | 'received' }
type InvestmentContext = {
  kind: 'trade' | 'gainLoss' | 'dividend'
  invTx?: InvestmentTx
  asset?: Asset
  assetName: string
}

export function TransactionDetailDialog({ transaction, onClose }: TransactionDetailDialogProps) {
  const data = useData()
  const {
    categories,
    accounts,
    payees,
    tags,
    liabilities,
    assets,
    investmentTransactions,
    transactions,
    preferences,
    deleteTransaction,
    deleteInstallmentSeries,
  } = data
  const { openEdit, openCopy } = useTxDialog()
  const { openDrilldown } = useDrilldown()
  const { openLightbox } = useLightbox()
  const [confirmDelete, setConfirmDelete] = useState<'single' | 'series' | null>(null)
  const [overrideTx, setOverrideTx] = useState<Transaction | null>(null)
  const [detailLiability, setDetailLiability] = useState<Liability | null>(null)
  const [assetDialog, setAssetDialog] = useState<Asset | null>(null)

  useEffect(() => {
    setOverrideTx(null)
    setConfirmDelete(null)
  }, [transaction?.id])

  if (!transaction) return null
  const tx = overrideTx ?? transaction

  const drill = (filter: DrilldownFilter) => {
    onClose()
    window.setTimeout(() => openDrilldown(filter), 80)
  }

  const hasSplits = Boolean(tx.splits && tx.splits.length > 0)
  const category = primaryCategoryForTx(tx, categories)
  const categoryObj = categories.find((item) => item.id === tx.categoryId)
  const account = accounts.find((item) => item.id === tx.accountId)
  const toAccount = accounts.find((item) => item.id === tx.toAccountId)
  const isCreditCardExpense = tx.type === 'expense' && account?.type === 'credit'
  const payee = payees.find((item) => item.id === tx.payeeId)
  const txTags = tags.filter((tag) => tx.tagIds?.includes(tag.id))
  const siblings = tx.installmentParentId
    ? transactions
        .filter((item) => item.installmentParentId === tx.installmentParentId)
        .sort((a, b) => (a.installmentNo ?? 0) - (b.installmentNo ?? 0))
    : []

  /* ----------------------------- context lookup ---------------------------- */

  const loanContext: LoanContext | null = (() => {
    if (tx.type === 'transfer' && tx.toAccountId?.startsWith('liability_')) {
      const id = tx.toAccountId.slice('liability_'.length)
      const liability = liabilities.find((item) => item.id === id)
      if (liability) return { liability, kind: 'principal' }
    }
    if (tx.type === 'transfer' && tx.accountId?.startsWith('liability_')) {
      const id = tx.accountId.slice('liability_'.length)
      const liability = liabilities.find((item) => item.id === id)
      if (liability) return { liability, kind: 'received' }
    }
    if (tx.type === 'expense' && categoryObj?.name.trim() === 'ดอกเบี้ยจ่าย' && tx.note.includes('ดอกเบี้ยเงินกู้:')) {
      const liabilityName = tx.note.split('ดอกเบี้ยเงินกู้:')[1]?.trim() ?? ''
      const liability = liabilities.find((item) => item.name.trim() === liabilityName)
      if (liability) return { liability, kind: 'interest' }
    }
    return null
  })()

  const investmentContext: InvestmentContext | null = (() => {
    if (tx.type === 'transfer') {
      const invTx = investmentTransactions.find((inv) => inv.linkedTxId === tx.id)
      if (invTx) {
        const asset = assets.find((item) => item.id === invTx.assetId)
        return { kind: 'trade', invTx, asset, assetName: asset?.name ?? 'สินทรัพย์ลงทุน' }
      }
      return null
    }
    if (tx.type === 'income' || tx.type === 'expense') {
      const catName = categoryObj?.name.trim() ?? ''
      if ((catName === 'กำไรจากการลงทุน' || catName === 'ขาดทุนจากการลงทุน') && tx.note.includes('จากการขาย')) {
        const assetName = tx.note.split('จากการขาย ')[1]?.trim() ?? ''
        const asset = assets.find((item) => item.name.trim() === assetName)
        const invTx = investmentTransactions.find(
          (inv) =>
            inv.type === 'Sell' &&
            inv.assetId === asset?.id &&
            Math.abs((inv.realizedGainLoss ?? 0) - tx.amount) < 0.01
        )
        return {
          kind: 'gainLoss',
          invTx,
          asset,
          assetName: assetName || asset?.name || 'สินทรัพย์ลงทุน',
        }
      }
      if (catName === 'เงินปันผล' && tx.note.includes('เงินปันผล:')) {
        const assetName = tx.note.split('เงินปันผล:')[1]?.trim() ?? ''
        const asset = assets.find((item) => item.name.trim() === assetName)
        const invTx = investmentTransactions.find(
          (inv) => inv.type === 'Dividend' && inv.linkedTxId === tx.id
        )
        return {
          kind: 'dividend',
          invTx,
          asset,
          assetName: assetName || asset?.name || 'สินทรัพย์ลงทุน',
        }
      }
    }
    return null
  })()

  const splitSiblings = tx.splitParentId
    ? transactions
        .filter((item) => item.splitParentId === tx.splitParentId)
        .sort((a, b) => a.date.localeCompare(b.date))
    : []
  const isLoanRepaymentGroup = splitSiblings.some((item) => item.type === 'transfer')
  const splitGroupName = isLoanRepaymentGroup ? 'รายการชำระเงินกู้' : 'รายการแยกหมวดหมู่'

  const paymentTx = tx.isPaid && tx.paymentTxId
    ? transactions.find((item) => item.id === tx.paymentTxId)
    : undefined

  // The sheet description may carry a user note after " • ", so match the prefix.
  const isCreditCardPayment =
    tx.type === 'transfer' && plainNote(tx.note).trim().startsWith('ชำระบิลบัตรเครดิต')
  const paidItems = isCreditCardPayment
    ? transactions
        .filter((item) => item.paymentTxId === tx.id)
        .sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount)
    : []
  const paidItemsTotal = paidItems.reduce(
    (sum, item) => sum + (item.type === 'income' ? -item.amount : item.amount),
    0
  )

  const installmentItems = siblings.length > 0 ? siblings : []
  const fullInstallmentTotal =
    installmentItems.length > 0 && tx.installmentParentId
      ? installmentItems.length >= (tx.installmentTotal ?? 0)
        ? installmentItems.reduce((sum, item) => sum + item.amount, 0)
        : tx.amount * (tx.installmentTotal ?? 0)
      : 0

  const isSyntheticAccount = (id?: string) => Boolean(id?.startsWith('liability_'))
  const attachments =
    tx.images && tx.images.length > 0 ? tx.images : tx.image ? [tx.image] : []
  const imageEntries = attachments
    .map((url, index) => ({
      url,
      index,
      caption: `${formatDate(tx.date, preferences)}${tx.note ? ` • ${tx.note}` : ''} • รูปที่ ${index + 1}`,
    }))
    .filter((entry) => isImageAttachmentUrl(entry.url))
  const nonImageEntries = attachments
    .map((url, index) => ({ url, index }))
    .filter((entry) => !isImageAttachmentUrl(entry.url))
  const latitudeNum = tx.latitude !== undefined && tx.latitude !== null ? Number(tx.latitude) : NaN
  const longitudeNum = tx.longitude !== undefined && tx.longitude !== null ? Number(tx.longitude) : NaN
  const hasLocation =
    Number.isFinite(latitudeNum) &&
    Number.isFinite(longitudeNum) &&
    Math.abs(latitudeNum) <= 90 &&
    Math.abs(longitudeNum) <= 180

  return (
    <>
      <Dialog open={Boolean(transaction)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle>รายละเอียดรายการ</DialogTitle>
          </DialogHeader>

          {/* Hero */}
          <div className="flex flex-col items-center gap-1.5 py-1 text-center">
            <div className="flex items-center gap-2 text-xs text-ios-label-tertiary">
              <CalendarRange className="h-3.5 w-3.5" />
              {formatDateTime(tx.date, preferences)}
            </div>
            <div className="flex items-center gap-2">
              <CategoryAvatar category={category} size="md" type={tx.type} />
              <span
                className={
                  tx.type === 'income'
                    ? 'text-3xl font-bold text-ios-green'
                    : tx.type === 'transfer'
                      ? 'text-3xl font-bold text-ios-blue'
                      : 'text-3xl font-bold text-ios-red'
                }
              >
                {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                {formatMoney(tx.amount, preferences)}
              </span>
            </div>
            {tx.installmentParentId && tx.installmentTotal && (
              <p className="flex items-center gap-1 text-xs text-ios-label-tertiary">
                <CalendarRange className="h-3.5 w-3.5" />
                ยอดเต็มทั้งรายการ: <span className="font-semibold text-ios-label-primary">{formatMoney(fullInstallmentTotal, preferences)}</span>
                ({tx.installmentNo}/{tx.installmentTotal} งวด)
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full bg-ios-bg-secondary px-2.5 py-0.5 text-xs text-ios-label-secondary dark:bg-gray-800">
                {TYPE_LABEL[tx.type]} •{' '}
                {hasSplits ? (
                  categoryLabelForTx(tx, categories)
                ) : category && tx.type !== 'transfer' ? (
                  <button
                    type="button"
                    onClick={() =>
                      drill({
                        title: category.name,
                        type: tx.type === 'income' ? 'income' : 'expense',
                        categoryId: category.id,
                      })
                    }
                    className="font-medium text-ios-blue underline-offset-2 hover:underline"
                  >
                    {category.name}
                  </button>
                ) : (
                  'โอนเงิน'
                )}
              </span>
              {isCreditCardExpense && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
                    tx.isPaid ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-orange/10 text-ios-orange'
                  )}
                >
                  {tx.isPaid ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {tx.isPaid ? 'ชำระแล้ว' : 'ค้างชำระ'}
                </span>
              )}
            </div>
            {payee ? (
              <button
                type="button"
                onClick={() => drill({ title: payee.name, payeeId: payee.id })}
                className="flex items-center gap-1.5 text-sm font-medium text-ios-label-primary hover:text-ios-blue"
              >
                <EntityAvatar image={payee.image} fallback="🏪" size="xs" />
                {payee.name}
              </button>
            ) : null}
            {tx.placeName && (
              <a
                href={
                  tx.latitude !== undefined && tx.longitude !== undefined
                    ? `https://www.google.com/maps/search/?api=1&query=${tx.latitude},${tx.longitude}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(tx.placeName)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-ios-blue hover:underline"
              >
                📍 {tx.placeName}
              </a>
            )}
            {tx.note && (
              <div className="text-sm text-ios-label-secondary">
                {tx.type === 'transfer' && (
                  <p className="mb-0.5">รายการโอนเงิน:</p>
                )}
                <RichNoteView value={tx.note} html={tx.noteHtml} />
              </div>
            )}
            {tx.isPaid && (paymentTx || tx.paymentTxId) && (
              <div className="mt-0.5">
                {paymentTx ? (
                  <button
                    type="button"
                    onClick={() => setOverrideTx(paymentTx)}
                    className="inline-flex items-center gap-1 rounded-full bg-ios-green/10 px-3 py-1 text-xs font-semibold text-ios-green transition-colors hover:bg-ios-green/20"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    ชำระ {formatDate(paymentTx.date, preferences)}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-ios-green/10 px-3 py-1 text-xs font-semibold text-ios-green">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    ชำระแล้ว
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Basic info */}
          <div className="overflow-hidden rounded-ios border border-ios-gray-5/70 bg-ios-card text-sm shadow-sm dark:border-gray-800">
            <div className="divide-y divide-ios-gray-5/70 dark:divide-gray-800">
            {account && !isSyntheticAccount(account.id) && (
              <Row
                icon={<Wallet className="h-3.5 w-3.5" />}
                label={
                  tx.type === 'transfer'
                    ? 'โอนจาก'
                    : tx.type === 'income'
                      ? 'รับเข้า'
                      : 'จ่ายจาก'
                }
                value={
                  <button
                    type="button"
                    onClick={() => drill({ title: account.name, accountId: account.id })}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-ios-bg-secondary py-0.5 pl-0.5 pr-2 text-xs font-medium text-ios-label-primary transition-colors hover:bg-ios-blue/10"
                  >
                    <EntityAvatar image={account.image} fallback="💳" color="#007aff" size="xs" shape="rounded" />
                    <span className="max-w-[150px] truncate">{account.name}</span>
                    <ChevronRight className="h-3 w-3 shrink-0 text-ios-label-tertiary" />
                  </button>
                }
              />
            )}
            {toAccount && !isSyntheticAccount(toAccount.id) && (
              <Row
                icon={<Wallet className="h-3.5 w-3.5" />}
                label={tx.type === 'income' ? 'รับเข้า' : 'ไปยังบัญชี'}
                value={
                  <button
                    type="button"
                    onClick={() => drill({ title: toAccount.name, accountId: toAccount.id })}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-ios-bg-secondary py-0.5 pl-0.5 pr-2 text-xs font-medium text-ios-label-primary transition-colors hover:bg-ios-blue/10"
                  >
                    <EntityAvatar image={toAccount.image} fallback="💳" color="#34c759" size="xs" shape="rounded" />
                    <span className="max-w-[150px] truncate">{toAccount.name}</span>
                    <ChevronRight className="h-3 w-3 shrink-0 text-ios-label-tertiary" />
                  </button>
                }
              />
            )}
            {txTags.length > 0 && (
              <Row
                icon={<Tag className="h-3.5 w-3.5" />}
                label="แท็ก"
                value={
                  <span className="flex flex-wrap justify-end gap-1">
                    {txTags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => drill({ title: `#${tag.name}`, tagId: tag.id })}
                        className="inline-flex items-center gap-1 rounded-lg bg-ios-blue/10 px-1.5 py-1 text-[11px] font-medium text-ios-blue transition-colors hover:bg-ios-blue/20"
                      >
                        {tag.image && (
                          <CachedImage src={tag.image} alt="" className="h-4 w-4 rounded-[24%] object-contain" />
                        )}
                        #{tag.name}
                      </button>
                    ))}
                  </span>
                }
              />
            )}
            {tx.installmentParentId && (
              <Row
                icon={<Layers className="h-3.5 w-3.5" />}
                label="ผ่อนชำระ"
                value={`งวด ${tx.installmentNo}/${tx.installmentTotal}`}
              />
            )}
            {tx.splits && tx.splits.length > 0 && (
              <div className="px-3.5 py-3">
                <p className="mb-1 flex items-center justify-between text-xs text-ios-label-tertiary">
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" />
                    รายการแยกหมวดหมู่ ({tx.splits.length} รายการ)
                  </span>
                  <span className="font-semibold text-ios-label-secondary">
                    รวม {formatMoney(transaction.amount, preferences)}
                  </span>
                </p>
                <ul className="mt-1 space-y-1.5">
                  {tx.splits.map((split, index) => {
                    const splitCategory = categories.find((item) => item.id === split.categoryId)
                    return (
                      <li key={index} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            splitCategory &&
                            drill({
                              title: splitCategory.name,
                              type: 'expense',
                              categoryId: splitCategory.id,
                            })
                          }
                          className="flex items-center gap-1.5 text-ios-label-secondary transition-colors hover:text-ios-blue"
                        >
                          <CategoryAvatar category={splitCategory} size="xs" />
                          {splitCategory?.name ?? '-'}
                        </button>
                        <span className="font-medium text-ios-label-primary">
                          {formatMoney(split.amount, preferences)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
            </div>
          </div>

          {/* Loan info card */}
          {loanContext && (
            <LoanInfoSection
              tx={tx}
              context={loanContext}
              onOpenLiability={() => setDetailLiability(loanContext.liability)}
            />
          )}

          {/* Investment info card */}
          {investmentContext && (
            <InvestmentInfoSection
              tx={tx}
              context={investmentContext}
              onOpenAsset={() => investmentContext.asset && setAssetDialog(investmentContext.asset)}
            />
          )}

          {/* Split / loan repayment siblings */}
          {splitSiblings.length > 1 && (
            <div className="rounded-ios border border-dashed border-ios-gray-4 p-3">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
                    {splitGroupName} ({splitSiblings.length} รายการ)
                  </p>
                  <p className="text-[11px] text-ios-label-tertiary">
                    ยอดรวมทั้งหมด ({tx.type === 'income' ? 'รายรับ' : tx.type === 'transfer' ? 'โอน' : 'รายจ่าย'}):{' '}
                    <span className="font-semibold text-ios-label-primary">
                      {formatMoney(
                        splitSiblings.reduce((sum, item) => sum + item.amount, 0),
                        preferences
                      )}
                    </span>
                  </p>
                </div>
              </div>
              <ul className="space-y-1.5">
                {splitSiblings.map((sibling) => {
                  const sibCategory = categories.find((item) => item.id === sibling.categoryId)
                  const label =
                    sibling.type !== 'transfer' && sibCategory
                      ? sibCategory.name
                      : plainNote(sibling.note) || 'รายการชำระ'
                  const isCurrent = sibling.id === tx.id
                  return (
                    <li key={sibling.id}>
                      <button
                        type="button"
                        onClick={() => setOverrideTx(sibling)}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                          isCurrent
                            ? 'bg-ios-blue/10 font-semibold text-ios-blue'
                            : 'text-ios-label-secondary hover:bg-ios-bg-secondary dark:hover:bg-gray-900'
                        )}
                      >
                        {sibling.type !== 'transfer' && sibCategory ? (
                          <CategoryAvatar category={sibCategory} size="xs" />
                        ) : (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ios-bg-secondary text-ios-label-tertiary dark:bg-gray-800">
                            -
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">
                            {label}
                            {isCurrent && <span className="ml-1 text-[10px] text-ios-label-tertiary">(รายการนี้)</span>}
                          </span>
                          {sibling.type !== 'transfer' && sibCategory && plainNote(sibling.note) && (
                            <span className="block truncate text-[10px] text-ios-label-tertiary">
                              {plainNote(sibling.note)}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 font-medium">{formatMoney(sibling.amount, preferences)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {/* Attachments */}
          {attachments.length > 0 && (
            <div className="min-w-0">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
                เอกสารแนบ ({attachments.length})
              </p>
              {imageEntries.length >= 2 ? (
                <>
                  <PhotoDeck
                    items={imageEntries.map((entry) => ({ url: entry.url, caption: entry.caption }))}
                    onOpen={(index) =>
                      openLightbox(
                        imageEntries.map((entry) => entry.url),
                        index,
                        imageEntries.map((entry) => entry.caption)
                      )
                    }
                  />
                  {nonImageEntries.length > 0 && (
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {nonImageEntries.map((entry) => (
                        <div key={`${entry.index}-${entry.url.slice(0, 24)}`} className="min-w-0">
                          <AttachmentThumb
                            url={entry.url}
                            alt={`เอกสารแนบ ${entry.index + 1}`}
                            fallbackLabel={`เปิดเอกสารแนบ ${entry.index + 1}`}
                            imageClassName="max-h-56 w-full rounded-ios object-cover ring-1 ring-black/5 transition hover:opacity-90"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : imageEntries.length === 1 ? (
                <>
                  <SinglePhotoCard
                    item={{ url: imageEntries[0].url, caption: imageEntries[0].caption }}
                    onOpen={() =>
                      openLightbox(
                        imageEntries.map((entry) => entry.url),
                        0,
                        imageEntries.map((entry) => entry.caption)
                      )
                    }
                  />
                  {nonImageEntries.length > 0 && (
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {nonImageEntries.map((entry) => (
                        <div key={`${entry.index}-${entry.url.slice(0, 24)}`} className="min-w-0">
                          <AttachmentThumb
                            url={entry.url}
                            alt={`เอกสารแนบ ${entry.index + 1}`}
                            fallbackLabel={`เปิดเอกสารแนบ ${entry.index + 1}`}
                            imageClassName="max-h-56 w-full rounded-ios object-cover ring-1 ring-black/5 transition hover:opacity-90"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {attachments.map((attachment, index) => {
                    const previewIndex = imageEntries.findIndex((entry) => entry.index === index)
                    return (
                      <div key={`${index}-${attachment.slice(0, 24)}`} className="min-w-0">
                        <AttachmentThumb
                          url={attachment}
                          alt={`เอกสารแนบ ${index + 1}`}
                          fallbackLabel={`เปิดเอกสารแนบ ${index + 1}`}
                          imageClassName="max-h-56 w-full rounded-ios object-cover ring-1 ring-black/5 transition hover:opacity-90"
                          onPreview={
                            previewIndex >= 0
                              ? () =>
                                  openLightbox(
                                    imageEntries.map((entry) => entry.url),
                                    previewIndex,
                                    imageEntries.map((entry) => entry.caption)
                                  )
                              : undefined
                          }
                        />
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Location */}
          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary">
              ตำแหน่งที่ตั้ง
            </p>
            {hasLocation ? (
              <div className="space-y-2 rounded-ios border border-ios-gray-5 p-3 dark:border-gray-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ios-label-secondary">
                    <MapPin className="h-3.5 w-3.5 text-ios-red" />
                    Lat: {latitudeNum.toFixed(6)}, Lon: {longitudeNum.toFixed(6)}
                  </p>
                  <a
                    href={`https://www.google.com/maps?q=${latitudeNum},${longitudeNum}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-ios-blue/30 px-2.5 py-1 text-[11px] font-medium text-ios-blue transition-colors hover:bg-ios-blue/10"
                  >
                    <ExternalLink className="h-3 w-3" />
                    เปิดใน Google Maps
                  </a>
                </div>
                <LocationMap
                  key={`${tx.id}-${latitudeNum}-${longitudeNum}`}
                  latitude={latitudeNum}
                  longitude={longitudeNum}
                  height={190}
                />
              </div>
            ) : (
              <p className="rounded-ios bg-ios-bg-secondary p-3 text-xs text-ios-label-tertiary dark:bg-gray-900">
                ไม่มีข้อมูลตำแหน่งที่ตั้ง — แก้ไขรายการเพื่อบันทึกตำแหน่ง
              </p>
            )}
          </div>

          {/* Installment schedule */}
          {installmentItems.length > 1 && (
            <InstallmentScheduleTable
              items={installmentItems}
              currentId={tx.id}
              isCreditCard={isCreditCardExpense}
              onSelect={setOverrideTx}
            />
          )}

          {/* Credit card bill payment: settled items */}
          {paidItems.length > 0 && (
            <PaidItemsTable items={paidItems} total={paidItemsTotal} onSelect={setOverrideTx} />
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              variant="ghost"
              className="gap-1.5 text-ios-red"
              onClick={() => setConfirmDelete('single')}
            >
              <Trash2 className="h-4 w-4" />
              ลบ
            </Button>
            <div className="flex flex-wrap gap-2">
              {tx.installmentParentId && (
                <Button variant="outline" onClick={() => setConfirmDelete('series')}>
                  ลบทั้งชุด
                </Button>
              )}
              <Button
                variant="outline"
                className="gap-1.5"
                onClick={() => {
                  onClose()
                  openCopy(tx)
                }}
              >
                <Copy className="h-4 w-4" />
                คัดลอก
              </Button>
              <Button
                className="gap-1.5"
                onClick={() => {
                  onClose()
                  openEdit(tx)
                }}
              >
                <Pencil className="h-4 w-4" />
                แก้ไข
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <LiabilityDetailDialog
        liability={detailLiability}
        onClose={() => setDetailLiability(null)}
        onOpenTransaction={(id) => {
          const target = transactions.find((item) => item.id === id)
          if (target) {
            setDetailLiability(null)
            setOverrideTx(target)
          }
        }}
      />

      <AssetPriceDialog
        asset={assetDialog}
        onClose={() => setAssetDialog(null)}
        onOpenTransaction={(target) => {
          setAssetDialog(null)
          setOverrideTx(target)
        }}
      />

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title={confirmDelete === 'series' ? 'ลบทั้งชุดผ่อนชำระ?' : 'ลบรายการนี้?'}
        description={plainNote(tx.note)}
        confirmLabel="ลบ"
        destructive
        onConfirm={() => {
          if (confirmDelete === 'series' && tx.installmentParentId) {
            deleteInstallmentSeries(tx.installmentParentId)
          } else {
            deleteTransaction(tx.id)
          }
          onClose()
        }}
      />
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Loan info card                                                             */
/* -------------------------------------------------------------------------- */

function LoanInfoSection({
  tx,
  context,
  onOpenLiability,
}: {
  tx: Transaction
  context: LoanContext
  onOpenLiability: () => void
}) {
  const data = useData()
  const { liabilities, preferences } = data
  const { liability, kind } = context
  const txDate = new Date(tx.date)

  const liveLiability = liabilities.find((item) => item.id === liability.id) ?? liability
  const stats = liabilityPaymentStats(data, liveLiability.id, liveLiability.name, txDate)
  const statsToday = liabilityPaymentStats(data, liveLiability.id, liveLiability.name)
  const originalPrincipal = liveLiability.principal
  const balanceNow = liveLiability.remaining
  const balanceAsOf = liabilityBalanceAsOf(data, liveLiability.id, balanceNow, txDate)
  const paidPercent =
    originalPrincipal > 0 ? Math.min((stats.totalPrincipalPaid / originalPrincipal) * 100, 100) : 0
  const paidPercentToday =
    originalPrincipal > 0 ? Math.min((statsToday.totalPrincipalPaid / originalPrincipal) * 100, 100) : 0
  const isHistorical = statsToday.paymentCount !== stats.paymentCount
  const txAmount = tx.amount
  const dateLabel = formatDate(tx.date, preferences)

  const badge =
    kind === 'principal' ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-ios-green/10 px-2.5 py-1 text-xs font-semibold text-ios-green">
        <Banknote className="h-3.5 w-3.5" />
        ชำระเงินต้น {formatMoney(txAmount, preferences)}
      </span>
    ) : kind === 'interest' ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-ios-orange/10 px-2.5 py-1 text-xs font-semibold text-ios-orange">
        <Percent className="h-3.5 w-3.5" />
        ชำระดอกเบี้ย {formatMoney(txAmount, preferences)}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full bg-ios-blue/10 px-2.5 py-1 text-xs font-semibold text-ios-blue">
        <Banknote className="h-3.5 w-3.5" />
        รับเงินกู้ {formatMoney(txAmount, preferences)}
      </span>
    )

  return (
    <div className="rounded-ios border border-ios-gray-5 bg-ios-bg-secondary/60 dark:border-gray-800 dark:bg-gray-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ios-gray-5 p-3 dark:border-gray-800">
        <button type="button" onClick={onOpenLiability} className="flex min-w-0 items-center gap-2.5 text-left">
          <EntityAvatar
            image={liveLiability.image}
            fallback={<Wallet className="h-5 w-5 text-ios-red" />}
            color="#ff3b30"
            size="md"
            shape="circle"
            alt={liveLiability.name}
          />
          <span className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-ios-label-tertiary">
              <TrendingUp className="mr-1 inline h-3 w-3" />
              ข้อมูลเงินกู้{isHistorical ? ` · ณ ${dateLabel}` : ''}
            </span>
            <span className="block truncate text-base font-bold text-ios-label-primary hover:text-ios-blue">
              {liveLiability.name}
            </span>
          </span>
        </button>
        {badge}
      </div>

      <div className="space-y-3 p-3">
        <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              คงเหลือ{isHistorical ? ` (ณ ${dateLabel})` : ''}
            </p>
            <p className={cn('text-lg font-bold', balanceAsOf > 0 ? 'text-ios-red' : 'text-ios-green')}>
              {formatMoney(balanceAsOf, preferences)}
            </p>
            {kind === 'principal' && (
              <p className="text-[10px] text-ios-label-tertiary">
                ก่อนรายการนี้: {formatMoney(balanceAsOf + txAmount, preferences)}
              </p>
            )}
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">เงินต้นเดิม</p>
            <p className="text-base font-bold text-ios-label-primary">{formatMoney(originalPrincipal, preferences)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">อัตราดอกเบี้ย</p>
            <p className="text-base font-bold text-ios-label-primary">
              {liveLiability.rate ? `${liveLiability.rate}% ต่อปี` : '—'}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">วันที่เริ่มกู้</p>
            <p className="text-base font-bold text-ios-label-primary">
              {liveLiability.startDate ? formatDate(liveLiability.startDate, preferences) : '—'}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-semibold text-ios-label-secondary">
              <TrendingUp className="mr-1 inline h-3.5 w-3.5" />
              ชำระเงินต้นแล้ว{isHistorical ? ` (ณ ${dateLabel})` : ''}
            </span>
            <span className="font-bold text-ios-green">{paidPercent.toFixed(2)}%</span>
          </div>
          <Progress value={paidPercent} indicatorClassName="bg-ios-green" className="h-2.5" />
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg border border-ios-gray-5 bg-ios-bg-primary/60 p-2 dark:border-gray-800 dark:bg-gray-950/40">
            <p className="text-[10px] text-ios-label-tertiary">
              ชำระเงินต้นแล้ว{isHistorical ? ` (ณ ${dateLabel})` : ''}
            </p>
            <p className="mt-0.5 text-sm font-bold text-ios-green">
              {formatMoney(stats.totalPrincipalPaid, preferences)}
            </p>
          </div>
          <div className="rounded-lg border border-ios-gray-5 bg-ios-bg-primary/60 p-2 dark:border-gray-800 dark:bg-gray-950/40">
            <p className="text-[10px] text-ios-label-tertiary">
              ชำระดอกเบี้ยแล้ว{isHistorical ? ` (ณ ${dateLabel})` : ''}
            </p>
            <p className="mt-0.5 text-sm font-bold text-ios-orange">
              {formatMoney(stats.totalInterestPaid, preferences)}
            </p>
          </div>
          <div className="rounded-lg border border-ios-gray-5 bg-ios-bg-primary/60 p-2 dark:border-gray-800 dark:bg-gray-950/40">
            <p className="text-[10px] text-ios-label-tertiary">จำนวนครั้ง{isHistorical ? ` (ณ ${dateLabel})` : ''}</p>
            <p className="mt-0.5 text-sm font-bold text-ios-label-primary">{stats.paymentCount} ครั้ง</p>
          </div>
        </div>

        {isHistorical && (
          <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-dashed border-ios-gray-4 p-2 text-[11px] text-ios-label-tertiary">
            <span>
              <CalendarRange className="mr-1 inline h-3 w-3" />
              ข้อมูล ณ <span className="font-semibold text-ios-label-secondary">{dateLabel}</span>
            </span>
            <span>
              วันนี้: คงเหลือ <span className="font-semibold text-ios-label-secondary">{formatMoney(balanceNow, preferences)}</span>
              {' · '}ชำระเงินต้นแล้ว{' '}
              <span className="font-semibold text-ios-label-secondary">
                {formatMoney(statsToday.totalPrincipalPaid, preferences)}
              </span>{' '}
              ({paidPercentToday.toFixed(2)}%)
            </span>
          </div>
        )}

        <p className="flex items-center gap-1 text-[11px] text-ios-label-tertiary">
          <Info className="h-3 w-3" />
          คลิกที่ชื่อเงินกู้เพื่อดูประวัติการชำระและรายละเอียดทั้งหมด
        </p>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Investment info card                                                       */
/* -------------------------------------------------------------------------- */

function InvestmentInfoSection({
  tx,
  context,
  onOpenAsset,
}: {
  tx: Transaction
  context: InvestmentContext
  onOpenAsset: () => void
}) {
  const data = useData()
  const { accounts, preferences } = data
  const { kind, invTx, asset, assetName } = context
  const stats = asset ? assetStats(data, asset) : null
  const positions = invTx ? investmentPositions(data, invTx.assetId) : null
  const current = positions?.current ?? { units: 0, cost: 0, avg: 0 }
  const post = invTx && positions ? positions.postByTxId[invTx.id] : undefined
  const hasPrice = Boolean(stats?.hasPrice)
  const latestPrice = hasPrice && stats ? stats.price : NaN

  const header = (
    <button type="button" onClick={onOpenAsset} disabled={!asset} className="flex min-w-0 items-center gap-2.5 text-left">
      <EntityAvatar
        image={asset?.image}
        fallback="📈"
        color="#5856d6"
        size="md"
        shape="circle"
        alt={assetName}
      />
      <span className="min-w-0">
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-ios-label-tertiary">
          <TrendingUp className="mr-1 inline h-3 w-3" />
          ข้อมูลการลงทุน
        </span>
        <span className="flex items-center gap-1.5 truncate text-base font-bold text-ios-label-primary hover:text-ios-blue">
          {assetName}
          {asset?.type && (
            <span className="rounded-full bg-ios-bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-ios-label-secondary dark:bg-gray-800">
              {asset.type}
            </span>
          )}
        </span>
      </span>
    </button>
  )

  let body: ReactNode = null

  if (kind === 'trade' && invTx) {
    const unitsNum = invTx.units
    const priceNum = invTx.price
    const feesNum = invTx.fees
    const totalNum = invTx.amount
    const isBuy = invTx.type === 'Buy'
    const realized = invTx.realizedGainLoss ?? 0
    const unitsAsOf = post?.units ?? 0
    const avgAsOf = post?.avg ?? 0
    const holdingPL = hasPrice ? (latestPrice - current.avg) * current.units : 0

    body = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
              isBuy ? 'bg-ios-red/10 text-ios-red' : 'bg-ios-green/10 text-ios-green'
            )}
          >
            {isBuy ? 'ซื้อ' : 'ขาย'} {unitsNum.toLocaleString('en-US', { maximumFractionDigits: 8 })} หน่วย
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">จำนวนหน่วย</p>
            <p className="text-base font-bold text-ios-label-primary">
              {unitsNum.toLocaleString('en-US', { maximumFractionDigits: 8 })}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">ราคาต่อหน่วย</p>
            <p className="text-base font-bold text-ios-label-primary">
              {formatPrice(priceNum, preferences)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">ค่าธรรมเนียม</p>
            <p className="text-base font-bold text-ios-label-primary">{formatMoney(feesNum, preferences)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              {isBuy ? 'ยอดที่ชำระ' : 'ยอดที่ได้รับ'}
            </p>
            <p className={cn('text-base font-bold', isBuy ? 'text-ios-red' : 'text-ios-green')}>
              {isBuy ? '-' : '+'}
              {formatMoney(totalNum, preferences)}
            </p>
          </div>
        </div>

        {!isBuy && (
          <div
            className={cn(
              'rounded-ios border p-3',
              realized >= 0
                ? 'border-ios-green/20 bg-ios-green/10 text-ios-green'
                : 'border-ios-red/20 bg-ios-red/10 text-ios-red'
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide">
              กำไร/ขาดทุนที่รับรู้จากการขายครั้งนี้
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-lg font-bold">
              {realized >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
              {realized >= 0 ? '+' : '-'}
              {formatMoney(Math.abs(realized), preferences)}
            </p>
          </div>
        )}

        <div className="rounded-lg border border-ios-gray-5 bg-ios-bg-primary/60 p-3 dark:border-gray-800 dark:bg-gray-950/40">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
            <Clock className="mr-1 inline h-3 w-3" />
            สถานะ ณ {formatDate(invTx.date, preferences)}
          </p>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div>
              <p className="text-[10px] text-ios-label-tertiary">ถืออยู่ (หลังรายการนี้)</p>
              <p className="text-sm font-bold text-ios-label-primary">
                {unitsAsOf.toLocaleString('en-US', { maximumFractionDigits: 4 })} หน่วย
              </p>
            </div>
            <div>
              <p className="text-[10px] text-ios-label-tertiary">ต้นทุนเฉลี่ย</p>
              <p className="text-sm font-bold text-ios-label-primary">
                {formatPrice(avgAsOf, preferences)}
              </p>
            </div>
          </div>
        </div>

        {hasPrice && current.units > 0 ? (
          <div className="rounded-lg border border-dashed border-ios-gray-4 p-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              <CalendarRange className="mr-1 inline h-3 w-3" />
              วันนี้ (ปัจจุบัน)
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] text-ios-label-tertiary">ถืออยู่</p>
                <p className="text-sm font-bold text-ios-label-primary">
                  {current.units.toLocaleString('en-US', { maximumFractionDigits: 4 })} หน่วย
                </p>
              </div>
              <div>
                <p className="text-[10px] text-ios-label-tertiary">ราคาล่าสุด</p>
                <p className="text-sm font-bold text-ios-label-primary">
                  {formatPrice(latestPrice, preferences)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-ios-label-tertiary">มูลค่า</p>
                <p className="text-sm font-bold text-ios-label-primary">
                  {formatMoney(latestPrice * current.units, preferences)}
                </p>
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-ios-label-tertiary">
              กำไร/ขาดทุนปัจจุบัน:{' '}
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold',
                  holdingPL >= 0 ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-red/10 text-ios-red'
                )}
              >
                {holdingPL >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                {holdingPL >= 0 ? '+' : ''}
                {formatMoney(holdingPL, preferences)}
              </span>
            </p>
          </div>
        ) : !hasPrice && current.units > 0 ? (
          <p className="rounded-lg border border-dashed border-ios-gray-4 p-3 text-[11px] text-ios-label-tertiary">
            <Info className="mr-1 inline h-3 w-3" />
            ยังไม่มีข้อมูลราคาล่าสุดของ {assetName} — ใช้ปุ่ม "บันทึกมูลค่า" ในหน้าการลงทุนเพื่ออัปเดต
          </p>
        ) : null}
      </>
    )
  } else if (kind === 'dividend') {
    const divAmount = tx.amount
    const dividendAccount = accounts.find((item) => item.id === tx.accountId)
    const postUnits = post?.units ?? 0
    const postAvg = post?.avg ?? 0

    body = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-ios-green/10 px-2.5 py-1 text-xs font-semibold text-ios-green">
            <Banknote className="h-3.5 w-3.5" />
            เงินปันผล
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">ยอดเงินปันผล</p>
            <p className="text-base font-bold text-ios-green">+{formatMoney(divAmount, preferences)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">วันที่รับ</p>
            <p className="text-base font-bold text-ios-label-primary">{formatDate(tx.date, preferences)}</p>
          </div>
          {dividendAccount && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">เข้าบัญชี</p>
              <p className="truncate text-base font-bold text-ios-label-primary">{dividendAccount.name}</p>
            </div>
          )}
        </div>

        {invTx && post && postUnits > 0 && (
          <div className="rounded-lg border border-ios-gray-5 bg-ios-bg-primary/60 p-3 dark:border-gray-800 dark:bg-gray-950/40">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              <Clock className="mr-1 inline h-3 w-3" />
              สถานะ ณ {formatDate(invTx.date, preferences)}
            </p>
            <div className="grid grid-cols-2 gap-2 text-center">
              <div>
                <p className="text-[10px] text-ios-label-tertiary">ถืออยู่ (หลังรายการนี้)</p>
                <p className="text-sm font-bold text-ios-label-primary">
                  {postUnits.toLocaleString('en-US', { maximumFractionDigits: 4 })} หน่วย
                </p>
              </div>
              <div>
                <p className="text-[10px] text-ios-label-tertiary">ต้นทุนเฉลี่ย</p>
                <p className="text-sm font-bold text-ios-label-primary">
                  {formatPrice(postAvg, preferences)}
                </p>
              </div>
            </div>
          </div>
        )}

        {hasPrice && current.units > 0 && (
          <p className="rounded-lg border border-dashed border-ios-gray-4 p-3 text-[11px] text-ios-label-tertiary">
            <CalendarRange className="mr-1 inline h-3 w-3" />
            วันนี้: มูลค่าสินทรัพย์อยู่ที่{' '}
            <span className="font-semibold text-ios-label-secondary">
              {formatMoney(latestPrice * current.units, preferences)}
            </span>{' '}
            ({current.units.toLocaleString('en-US', { maximumFractionDigits: 4 })} หน่วย)
          </p>
        )}

        <p className="flex items-center gap-1 text-[11px] text-ios-label-tertiary">
          <FileText className="h-3 w-3" />
          รายรับเงินปันผลถูกนับรวมเป็นรายรับและกระแสเงินสดตามปกติ
        </p>
      </>
    )
  } else {
    const realized = tx.amount
    const isGain = tx.type === 'income'
    body = (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold',
              isGain ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-red/10 text-ios-red'
            )}
          >
            {isGain ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            กำไร/ขาดทุนที่รับรู้ {formatMoney(realized, preferences)}
          </span>
        </div>
        {invTx && (
          <p className="text-center text-xs text-ios-label-tertiary">
            <span className="inline-flex items-center rounded-full bg-ios-bg-secondary px-2.5 py-1 font-medium text-ios-label-secondary dark:bg-gray-800">
              ขาย {invTx.units.toLocaleString('en-US', { maximumFractionDigits: 8 })} หน่วย @{' '}
              {formatPrice(invTx.price, preferences)}
            </span>
          </p>
        )}
        <p className="flex items-center gap-1 text-[11px] text-ios-label-tertiary">
          <FileText className="h-3 w-3" />
          รายการบันทึกทางบัญชีจากการขายหลักทรัพย์นี้ (ไม่กระทบเงินสด)
        </p>
      </>
    )
  }

  return (
    <div className="rounded-ios border border-ios-gray-5 bg-ios-bg-secondary/60 dark:border-gray-800 dark:bg-gray-900/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ios-gray-5 p-3 dark:border-gray-800">
        {header}
      </div>
      <div className="space-y-3 p-3">
        {body}
        <p className="flex items-center gap-1 text-[11px] text-ios-label-tertiary">
          <Info className="h-3 w-3" />
          คลิกที่ชื่อสินทรัพย์เพื่อดูประวัติการซื้อขายทั้งหมด
        </p>
      </div>
    </div>
  )
}

function InstallmentScheduleTable({
  items,
  currentId,
  isCreditCard,
  onSelect,
}: {
  items: Transaction[]
  currentId: string
  isCreditCard: boolean
  onSelect: (tx: Transaction) => void
}) {
  const { preferences } = useData()
  type SortKey = 'no' | 'date' | 'status' | 'amount'
  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(
    items,
    (item, key: SortKey) => {
      switch (key) {
        case 'no':
          return item.installmentNo ?? 0
        case 'date':
          return item.date
        case 'status':
          return item.isPaid ? 1 : 0
        case 'amount':
          return item.amount
      }
    },
    'no',
    'asc'
  )

  return (
    <div className="overflow-hidden rounded-ios border border-ios-gray-5 dark:border-gray-800">
      <p className="border-b border-ios-gray-5 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary dark:border-gray-800">
        ตารางผ่อนชำระ ({items.length} งวด)
      </p>
      <div className="max-h-60 overflow-auto">
        <table className="w-full min-w-[420px]">
          <thead className="bg-ios-bg-secondary dark:bg-gray-900">
            <tr>
              <SortableTh label="งวด" columnKey="no" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="py-1.5 text-[11px]" />
              <SortableTh label="วันที่ครบกำหนด" columnKey="date" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="py-1.5 text-[11px]" />
              <SortableTh label="สถานะ" columnKey="status" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="center" className="py-1.5 text-[11px]" />
              <SortableTh label="จำนวน" columnKey="amount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="py-1.5 text-[11px]" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
            {sorted.map((item) => (
              <tr
                key={item.id}
                onClick={() => onSelect(item)}
                className={cn(
                  'cursor-pointer text-xs transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900',
                  item.id === currentId && 'bg-ios-blue/10 font-semibold'
                )}
              >
                <td className="px-3 py-2 font-semibold">
                  {item.installmentNo}/{item.installmentTotal}
                </td>
                <td className="px-3 py-2 text-ios-label-secondary">{formatDate(item.date, preferences)}</td>
                <td className="px-3 py-2 text-center">
                  {isCreditCard ? (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
                        item.isPaid ? 'bg-ios-green/10 text-ios-green' : 'bg-ios-orange/10 text-ios-orange'
                      )}
                    >
                      {item.isPaid ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {item.isPaid ? 'ชำระแล้ว' : 'รอชำระ'}
                    </span>
                  ) : (
                    <span className="text-[10px] text-ios-label-tertiary">—</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-medium text-ios-label-primary">
                  {formatMoney(item.amount, preferences)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function PaidItemsTable({
  items,
  total,
  onSelect,
}: {
  items: Transaction[]
  total: number
  onSelect: (tx: Transaction) => void
}) {
  const { categories, payees, preferences } = useData()
  const splitNames = (item: Transaction) =>
    (item.splits ?? [])
      .map((split) => categories.find((category) => category.id === split.categoryId)?.name)
      .filter(Boolean)
      .join(', ')

  type SortKey = 'date' | 'description' | 'amount'
  const { sorted, sortKey, sortDir, toggleSort } = useTableSort(
    items,
    (item, key: SortKey) => {
      switch (key) {
        case 'date':
          return item.date
        case 'description': {
          const payee = payees.find((p) => p.id === item.payeeId)
          const category = categories.find((c) => c.id === item.categoryId)
          return `${payee?.name ?? ''} ${category?.name ?? ''} ${splitNames(item)} ${item.note ?? ''}`.trim()
        }
        case 'amount':
          return item.type === 'income' ? -item.amount : item.amount
      }
    },
    'date',
    'asc'
  )

  return (
    <div className="min-w-0 overflow-hidden rounded-ios border border-ios-gray-5 dark:border-gray-800">
      <p className="border-b border-ios-gray-5 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ios-label-tertiary dark:border-gray-800">
        รายการที่ชำระแล้ว ({items.length} รายการ)
      </p>
      <div className="max-h-56 max-w-full overflow-y-auto overflow-x-hidden">
        <table className="w-full table-fixed">
          <thead className="bg-ios-bg-secondary dark:bg-gray-900">
            <tr>
              <SortableTh label="วันที่" columnKey="date" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-[84px] px-2 py-1.5 text-[11px]" />
              <SortableTh label="รายละเอียด" columnKey="description" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="px-2 py-1.5 text-[11px]" />
              <SortableTh label="จำนวน" columnKey="amount" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="right" className="w-[80px] px-2 py-1.5 text-[11px]" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
            {sorted.map((item) => {
              const itemPayee = payees.find((p) => p.id === item.payeeId)
              const itemCategory = categories.find((c) => c.id === item.categoryId)
              const itemSplitNames = splitNames(item)
              const isSplit = Boolean(item.splits && item.splits.length > 0)
              return (
                <tr
                  key={item.id}
                  onClick={() => onSelect(item)}
                  className="cursor-pointer text-xs transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900"
                >
                  <td className="whitespace-nowrap px-2 py-2 text-[10px] text-ios-label-secondary">
                    {formatDate(item.date, preferences)}
                  </td>
                  <td className="min-w-0 px-2 py-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <EntityAvatar
                        image={itemPayee?.image ?? itemCategory?.image}
                        fallback={itemPayee ? '🏪' : isSplit ? '📑' : '📦'}
                        size="xs"
                      />
                      <span className="truncate text-ios-label-primary">
                        {itemPayee?.name ?? (plainNote(item.note) || (isSplit ? 'รายการแยกหมวด' : 'N/A'))}
                      </span>
                    </span>
                    {(plainNote(item.note) || itemSplitNames) && (
                      <span className="mt-0.5 block truncate text-[10px] text-ios-label-tertiary">
                        {isSplit && (
                          <span className="mr-1 rounded bg-ios-purple/10 px-1 text-ios-purple">
                            แยก {item.splits?.length} หมวด
                          </span>
                        )}
                        {itemSplitNames || plainNote(item.note)}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-medium text-ios-label-primary">
                    {item.type === 'income' ? '-' : ''}
                    {formatMoney(item.amount, preferences)}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="bg-ios-bg-secondary font-semibold dark:bg-gray-900">
            <tr className="text-xs">
              <td colSpan={2} className="px-2 py-2 text-right text-ios-label-secondary">
                ยอดรวมที่ชำระ:
              </td>
              <td className="whitespace-nowrap px-2 py-2 text-right text-ios-label-primary">
                {formatMoney(total, preferences)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

function Row({
  icon,
  label,
  value,
}: {
  icon?: ReactNode
  label: string
  value: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-ios-label-tertiary">
        {icon}
        {label}
      </span>
      <span className="min-w-0 text-right text-xs font-medium text-ios-label-primary">{value}</span>
    </div>
  )
}
