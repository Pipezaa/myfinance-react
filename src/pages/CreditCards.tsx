import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { plainNote } from '@/lib/richNote'
import { useData } from '@/lib/store'
import { creditCardSummary, creditUsed, accountBalance } from '@/lib/analytics'
import { daysUntilDate, formatDate, formatMoney, formatShortDate, toISODate } from '@/lib/format'
import type { Account } from '@/lib/types'
import { MasterDialog } from '@/components/masters/MasterDialog'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { FormRow } from '@/components/common/FormRow'
import { AttachmentUpload } from '@/components/common/AttachmentUpload'
import { RichNoteEditor } from '@/components/common/RichNoteEditor'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AlertCircle, CalendarRange, CreditCard as CardIcon, Layers, LayoutGrid, Plus, Settings2, TrendingUp, Wallet } from 'lucide-react'
import { CreditCardDetailDialog } from '@/components/credit-cards/CreditCardDetailDialog'
import { CardStack } from '@/components/common/CardStack'
import { CountUp } from '@/components/common/CountUp'
import { withViewTransition } from '@/lib/viewTransition'

export function CreditCards() {
  const data = useData()
  const { accounts, preferences, categories, payees, payCreditCard } = data

  const cards = accounts.filter((account) => account.type === 'credit' && account.status === 'Active')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [payCard, setPayCard] = useState<Account | null>(null)
  const [payFrom, setPayFrom] = useState('')
  const [payDate, setPayDate] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [paymentImages, setPaymentImages] = useState<string[]>([])
  const [paymentNote, setPaymentNote] = useState('')
  const [paymentNoteHtml, setPaymentNoteHtml] = useState('')
  const [detailCard, setDetailCard] = useState<Account | null>(null)
  const [stackMode, setStackMode] = useState(true)

  const openDetail = (card: Account | null) => {
    void withViewTransition(() => setDetailCard(card), 'card')
  }

  const sourceAccounts = useMemo(
    () => accounts.filter((account) => account.type !== 'credit' && account.status === 'Active'),
    [accounts]
  )

  const totalLimit = cards.reduce((sum, card) => sum + (card.creditLimit ?? 0), 0)
  const totalUsed = cards.reduce((sum, card) => sum + creditUsed(data, card.id), 0)

  const paySummary = useMemo(
    () => (payCard ? creditCardSummary(data, payCard) : null),
    [data, payCard]
  )

  const unpaidItems = useMemo(() => {
    if (!paySummary) return []
    return paySummary.outstandingTransactions
      .filter((tx) => !tx.isPaid)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [paySummary])

  const selectedTotal = unpaidItems
    .filter((item) => selectedIds.includes(item.id))
    .reduce((sum, item) => sum + item.amount, 0)

  const allSelected = unpaidItems.length > 0 && selectedIds.length === unpaidItems.length

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : unpaidItems.map((item) => item.id))
  }

  const openPay = (card: Account) => {
    const summary = creditCardSummary(data, card)
    const unpaid = summary.outstandingTransactions.filter((tx) => !tx.isPaid).map((tx) => tx.id)
    const now = new Date()
    setPayCard(card)
    // Default to the account that can actually cover the bill, not just the first one.
    const fundable = [...sourceAccounts].sort(
      (a, b) => accountBalance(data, b.id) - accountBalance(data, a.id)
    )
    setPayFrom(fundable[0]?.id ?? '')
    setPaymentImages([])
    setPaymentNote('')
    setPaymentNoteHtml('')
    setPayDate(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(
        now.getHours()
      ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    )
    setSelectedIds(unpaid)
  }

  const submitPayment = () => {
    if (!payCard) return
    if (selectedIds.length === 0) {
      toast.error('กรุณาเลือกรายการที่ต้องการชำระ')
      return
    }
    const available = accountBalance(data, payFrom)
    if (selectedTotal > Math.max(0, available)) {
      toast.error('ยอดเงินในบัญชีไม่พอ', {
        description: `ต้องชำระ ${formatMoney(selectedTotal, preferences)} • คงเหลือ ${formatMoney(available, preferences)}`,
      })
      return
    }
    payCreditCard(
      payCard.id,
      payFrom,
      selectedIds,
      payDate || undefined,
      paymentImages,
      paymentNote.trim() || undefined,
      paymentNoteHtml || undefined
    )
    setPayCard(null)
    setSelectedIds([])
    setPaymentImages([])
  }

  const renderCard = (card: Account) => {
    const summary = creditCardSummary(data, card)
    const used = summary.currentUsage
    const limit = summary.creditLimit
    const percent = limit > 0 ? Math.round((used / limit) * 100) : 0
    const dueIn = daysUntilDate(summary.dueDate)
    const over = percent >= 80

    return (
      <div className="ios-card overflow-hidden">
          <div
            className={cn(
              'hero-surface credit-card-face relative aspect-[1.586/1] overflow-hidden bg-gradient-to-br p-3 text-white sm:p-4',
              card.gradient ?? 'from-slate-600 to-slate-800'
            )}
          >
            {card.image && (
              <img
                src={card.image}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="credit-card-watermark"
              />
            )}
            <div className="relative z-10 flex h-full flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold sm:text-base">{card.name}</p>
                  <p className="mt-0.5 truncate text-[10px] text-white/80 sm:text-xs">
                    ตัดรอบวันที่ {formatDate(toISODate(summary.statementDate), preferences)} • ครบกำหนด{' '}
                    {formatDate(toISODate(summary.dueDate), preferences)}
                  </p>
                </div>
                <span
                  className={cn(
                    'flex h-8 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[9px] sm:h-9 sm:w-14',
                    card.image ? 'bg-white/10 p-0.5' : 'bg-white/20'
                  )}
                >
                  {card.image ? (
                    <img src={card.image} alt={card.name} className="h-full w-full object-contain" />
                  ) : (
                    <CardIcon className="h-4 w-4" />
                  )}
                </span>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] text-white/70 sm:text-[11px]">วงเงินคงเหลือ</p>
                  <p className="truncate text-xl font-bold sm:text-2xl">
                    {formatMoney(summary.remainingLimit, preferences)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[10px] text-white/70 sm:text-[11px]">
                    ครบกำหนด {formatDate(toISODate(summary.dueDate), preferences)}
                  </p>
                  <p className="text-sm font-bold sm:text-base">
                    {dueIn === 0 ? 'วันนี้' : dueIn > 0 ? `อีก ${dueIn} วัน` : `เลย ${-dueIn} วัน`}
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-white/80 sm:text-[11px]">
                  <span>ใช้ไป {percent}%</span>
                  <span className="truncate">
                    {formatMoney(used, preferences)} / {formatMoney(limit, preferences)}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/20 sm:h-2">
                  <div
                    className={cn(
                      'h-full origin-left rounded-full transition-[transform,background-color] duration-300 [transition-timing-function:var(--ease-out)]',
                      over ? 'bg-ios-red' : 'bg-white'
                    )}
                    style={{ width: '100%', transform: `scaleX(${Math.min(percent, 100) / 100})` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/10 p-2 text-[10px] sm:p-2.5 sm:text-[11px]">
                <div className="min-w-0">
                  <p className="truncate text-white/70">ยอดที่ต้องชำระรอบนี้</p>
                  <p className="truncate text-xs font-bold sm:text-sm">
                    {formatMoney(summary.outstandingBalance, preferences)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-white/70">ยอดที่จะต้องจ่ายรอบถัดไป</p>
                  <p className="truncate text-xs font-semibold sm:text-sm">
                    {formatMoney(summary.unbilledBalance, preferences)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2.5 sm:p-3">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 gap-1.5"
              onClick={() => {
                // The dialog can only pay *unpaid* rows, so that is the real
                // condition — `used <= 0` is wrong here (an over-paid balance
                // can coexist with an unpaid bill). Never leave a tap silent.
                const unpaid = summary.outstandingTransactions.filter((tx) => !tx.isPaid)
                if (unpaid.length === 0) {
                  toast.info('บัตรนี้ไม่มียอดค้างชำระ', {
                    description: 'ยอดใหม่จะขึ้นอีกครั้งเมื่อมีรายการใช้จ่ายในรอบถัดไป',
                  })
                  return
                }
                openPay(card)
              }}
            >
              <Wallet className="h-4 w-4" />
              ชำระเงิน
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1 gap-1.5"
              onClick={() => openDetail(card)}
            >
              <TrendingUp className="h-4 w-4" />
              รายละเอียด
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1 gap-1.5"
              onClick={() => {
                setEditing(card)
                setFormOpen(true)
              }}
            >
              <Settings2 className="h-4 w-4" />
              ตั้งค่า
            </Button>
          </div>
        </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-ios-blue/10 px-3 py-1 font-medium text-ios-blue">
            วงเงินรวม <CountUp value={totalLimit} format={(next) => formatMoney(next, preferences)} />
          </span>
          <span className="rounded-full bg-ios-red/10 px-3 py-1 font-medium text-ios-red">
            ใช้ไป <CountUp value={totalUsed} format={(next) => formatMoney(next, preferences)} />
          </span>
          <span className="rounded-full bg-ios-green/10 px-3 py-1 font-medium text-ios-green">
            เหลือ <CountUp value={Math.max(0, totalLimit - totalUsed)} format={(next) => formatMoney(next, preferences)} />
          </span>
        </div>
        <div className="flex items-center gap-2">
          {cards.length > 1 && (
            <Button
              variant="outline"
              className="gap-2"
              aria-pressed={stackMode}
              onClick={() => setStackMode((prev) => !prev)}
            >
              {stackMode ? <LayoutGrid className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
              {stackMode ? 'แสดงทั้งหมด' : 'ซ้อนการ์ด'}
            </Button>
          )}
          <Button
            className="gap-2"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            เพิ่มบัตร
          </Button>
        </div>
      </div>

      <div className="ios-card p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-ios-label-primary">การใช้วงเงินรวม</span>
          <span className="text-ios-label-tertiary">
            <CountUp value={totalUsed} format={(next) => formatMoney(next, preferences)} /> /{' '}
            <CountUp value={totalLimit} format={(next) => formatMoney(next, preferences)} />
          </span>
        </div>
        <Progress
          value={totalLimit > 0 ? Math.min(100, (totalUsed / totalLimit) * 100) : 0}
          indicatorClassName="bg-ios-blue"
          className="mt-2 h-2.5"
        />
      </div>

      {cards.length === 0 ? (
        <div className="ios-card p-8 text-center">
          <p className="text-sm text-ios-label-tertiary">ยังไม่มีบัตรเครดิต</p>
          <Button
            className="mt-3 gap-2"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            เพิ่มบัตรแรก
          </Button>
        </div>
      ) : stackMode && cards.length > 1 ? (
        <CardStack
          className="credit-card-stack"
          items={cards}
          getKey={(card) => card.id}
          getLabel={(card) => card.name}
          activeViewTransitionName={detailCard ? undefined : 'credit-card-active'}
          renderItem={(card) => renderCard(card)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {cards.map((card) => (
            <div key={card.id} className="card-grid-item">
              {renderCard(card)}
            </div>
          ))}
        </div>
      )}

      {cards.some((card) => (card.creditLimit ?? 0) > 0 && creditUsed(data, card.id) / (card.creditLimit ?? 1) >= 0.8) && (
        <div className="flex items-start gap-3 rounded-ios border border-ios-orange/30 bg-ios-orange/10 p-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-ios-orange" />
          <p className="text-sm text-ios-label-primary">
            มีบัตรที่ใช้วงเงินเกิน 80% — ควรวางแผนชำระเพื่อรักษาสภาพคล่อง
          </p>
        </div>
      )}

      {/* Add / edit card */}
      <MasterDialog
        kind="account"
        open={formOpen}
        onOpenChange={setFormOpen}
        initial={
          editing
            ? {
                ...editing,
                initialBalance: editing.initialBalance,
              }
            : { type: 'credit', status: 'Active', initialBalance: 0 }
        }
      />

      {/* Payment — select unpaid transactions */}
      <Dialog
        open={payCard !== null}
        onOpenChange={(open) => {
          if (!open) setPayCard(null)
        }}
      >
        <DialogContent className="flex max-h-[92vh] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:p-0">
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
            <DialogHeader>
              <DialogTitle>ชำระบิลบัตรเครดิต</DialogTitle>
              <DialogDescription>{payCard?.name ?? undefined}</DialogDescription>
            </DialogHeader>

            <div className="mt-3 space-y-3">
              <div className="rounded-ios border border-ios-gray-5 bg-ios-card px-3 pb-3 pt-2 text-center dark:border-gray-800">
                <p className="text-[10px] font-medium uppercase tracking-wide text-ios-label-tertiary">
                  ยอดที่เลือกชำระ
                </p>
                <p className="mt-0.5 text-3xl font-bold tracking-tight text-ios-label-primary">
                  {formatMoney(selectedTotal, preferences)}
                </p>
                <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                  {selectedIds.length}/{unpaidItems.length} รายการ • รอบบิลรวม{' '}
                  {formatMoney(paySummary?.outstandingBalance ?? 0, preferences)}
                </p>
              </div>

              <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
                ข้อมูลการชำระ
              </p>
              <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
                <FormRow icon={<CalendarRange className="h-3.5 w-3.5" />} label="วันที่ชำระเงิน">
                  <Input
                    id="cc-pay-date"
                    type="datetime-local"
                    value={payDate}
                    onChange={(event) => setPayDate(event.target.value)}
                    className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                  />
                </FormRow>
                <FormRow icon={<Wallet className="h-3.5 w-3.5" />} label="ชำระจากบัญชี">
                  <Select value={payFrom || undefined} onValueChange={setPayFrom}>
                    <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                      <span className="flex! min-w-0 flex-1 items-center gap-2 overflow-hidden">
                        <SelectValue placeholder="เลือกบัญชี" />
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {sourceAccounts.map((account) => (
                        <SelectItem key={account.id} value={account.id} textValue={account.name}>
                          <span className="flex items-center gap-2">
                            <EntityAvatar
                              image={account.image}
                              fallback="💳"
                              color="#007aff"
                              size="xs"
                              shape="rounded"
                              className="h-5 w-5 text-[10px]"
                              alt={account.name}
                            />
                            <span className="truncate">{account.name}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormRow>
              </div>

              <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
                <div className="flex items-center justify-between gap-2 border-b border-ios-gray-5 px-3 py-2.5 dark:border-gray-800">
                  <span className="text-xs font-semibold text-ios-label-primary">
                    เลือกรายการ ({unpaidItems.length})
                  </span>
                  <button
                    type="button"
                    className="text-xs font-medium text-ios-blue disabled:opacity-50"
                    onClick={toggleAll}
                    disabled={unpaidItems.length === 0}
                  >
                    {allSelected ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto">
                  {unpaidItems.length === 0 ? (
                    <p className="py-8 text-center text-sm text-ios-label-tertiary">
                      ไม่มีรายการค้างชำระในรอบบิลนี้
                    </p>
                  ) : (
                    <ul className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                      {unpaidItems.map((item) => {
                        const category = categories.find((entry) => entry.id === item.categoryId)
                        const payee = item.payeeId
                          ? payees.find((entry) => entry.id === item.payeeId)
                          : undefined
                        // Splits have no single category: list every split category, chained together.
                        const splitCategories = (item.splits ?? []).flatMap((split) => {
                          const entry = categories.find((option) => option.id === split.categoryId)
                          return entry ? [entry] : []
                        })
                        const categoryNames =
                          splitCategories.length > 0
                            ? splitCategories.map((entry) => entry.name)
                            : category
                              ? [category.name]
                              : []
                        const primaryCategory = splitCategories[0] ?? category
                        const checked = selectedIds.includes(item.id)
                        return (
                          <li key={item.id}>
                            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-ios-bg-secondary dark:hover:bg-gray-900">
                              <Checkbox checked={checked} onCheckedChange={() => toggleItem(item.id)} />
                              {payee ? (
                                <EntityAvatar
                                  image={payee.image}
                                  fallback="🏪"
                                  size="sm"
                                  shape="rounded"
                                  alt={payee.name}
                                />
                              ) : (
                                <CategoryAvatar category={primaryCategory} size="sm" />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm text-ios-label-primary">
                                  {payee?.name || plainNote(item.note) || categoryNames.join(' • ') || 'รายการ'}
                                </p>
                                <p className="truncate text-[11px] text-ios-label-tertiary">
                                  {formatShortDate(item.date)}
                                  {categoryNames.length > 0 ? ` • ${categoryNames.join(' • ')}` : ''}
                                  {payee && plainNote(item.note) && plainNote(item.note) !== payee.name
                                    ? ` • ${plainNote(item.note)}`
                                    : ''}
                                  {item.installmentNo
                                    ? ` • ผ่อน ${item.installmentNo}/${item.installmentTotal}`
                                    : ''}
                                </p>
                              </div>
                              <span className="shrink-0 text-sm font-semibold text-ios-red">
                                {formatMoney(item.amount, preferences)}
                              </span>
                            </label>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
                <div className="px-3 py-2.5">
                  <span className="text-xs font-semibold text-ios-label-primary">รายละเอียดเพิ่มเติม</span>
                </div>
                <div className="border-t border-ios-gray-5 px-3 py-3 dark:border-gray-800">
                  <RichNoteEditor
                      id="cc-pay-note"
                      html={paymentNoteHtml}
                      onChange={(html, text) => {
                        setPaymentNoteHtml(html)
                        setPaymentNote(text)
                      }}
                      preview={false}
                      placeholder="บันทึกเพิ่มเติม (ไม่บังคับ)"
                    />
                    <AttachmentUpload value={paymentImages} onChange={setPaymentImages} label="แนบหลักฐานการชำระ" />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-0 border-t border-ios-gray-5 bg-background/95 px-3 py-3 backdrop-blur sm:px-6">
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] text-ios-label-tertiary">
                  ยอดรวมที่เลือก ({selectedIds.length} รายการ)
                </p>
                <p className="text-base font-bold text-ios-label-primary">
                  {formatMoney(selectedTotal, preferences)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => setPayCard(null)}>
                  ยกเลิก
                </Button>
                <Button
                  className="flex-1 sm:flex-none"
                  onClick={submitPayment}
                  disabled={selectedIds.length === 0}
                >
                  ยืนยันการชำระ
                </Button>
              </div>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Full card detail */}
      <CreditCardDetailDialog card={detailCard} onClose={() => setDetailCard(null)} onPay={openPay} />
    </div>
  )
}
