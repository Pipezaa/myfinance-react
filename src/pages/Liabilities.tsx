import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { daysUntil, formatMoney } from '@/lib/format'
import { LIABILITY_TYPE_LABELS, type Liability } from '@/lib/types'
import { MasterDialog } from '@/components/masters/MasterDialog'
import { NewLoanDialog } from '@/components/liabilities/NewLoanDialog'
import { LiabilityDetailDialog } from '@/components/liabilities/LiabilityDetailDialog'
import { TransactionDetailDialog } from '@/components/transactions/TransactionDetailDialog'
import { SortableTh } from '@/components/common/SortableHeader'
import { NumberInput } from '@/components/common/NumberInput'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { FormRow } from '@/components/common/FormRow'
import { SearchableMasterCombobox } from '@/components/common/MasterCombobox'
import { useCelebration } from '@/components/common/CelebrationProvider'
import { AttachmentUpload } from '@/components/common/AttachmentUpload'
import { CardStack } from '@/components/common/CardStack'
import { CountUp } from '@/components/common/CountUp'
import { RichNoteEditor } from '@/components/common/RichNoteEditor'
import { useTableSort } from '@/lib/tableSort'
import type { Transaction } from '@/lib/types'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { roundMoney, splitLiabilityPayment } from '@/lib/liabilityMath'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { Banknote, Calculator, Car, CalendarRange, Coins, GraduationCap, Home, Landmark, Layers, LayoutGrid, Percent, Plus, Trash2, Wallet } from 'lucide-react'

const ICONS = {
  'credit-card': Wallet,
  mortgage: Home,
  auto: Car,
  education: GraduationCap,
  personal: Landmark,
}

const GRADIENTS: Record<Liability['type'], string> = {
  'credit-card': 'from-blue-600 to-blue-800',
  mortgage: 'from-emerald-600 to-emerald-800',
  auto: 'from-orange-500 to-orange-700',
  education: 'from-purple-600 to-purple-800',
  personal: 'from-slate-600 to-slate-800',
}

export function Liabilities() {
  const data = useData()
  const { liabilities, accounts, payees, preferences, payLiability, deleteLiability } = data
  const { celebrate } = useCelebration()
  const navigate = useNavigate()

  const [form, setForm] = useState<{ open: boolean; initial: Record<string, unknown> | null }>({
    open: false,
    initial: null,
  })
  const [paying, setPaying] = useState<Liability | null>(null)
  const [loanOpen, setLoanOpen] = useState(false)
  const [payFrom, setPayFrom] = useState('')
  const [payTotalInput, setPayTotalInput] = useState('')
  const [payPrincipal, setPayPrincipal] = useState('')
  const [payInterest, setPayInterest] = useState('')
  const [payDate, setPayDate] = useState('')
  const [payPayee, setPayPayee] = useState('')
  const [paymentImages, setPaymentImages] = useState<string[]>([])
  const [paymentNote, setPaymentNote] = useState('')
  const [paymentNoteHtml, setPaymentNoteHtml] = useState('')
  const [detail, setDetail] = useState<Liability | null>(null)
  const [detailTx, setDetailTx] = useState<Transaction | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Liability | null>(null)
  const [stackMode, setStackMode] = useState(true)

  const active = liabilities.filter((item) => item.status === 'Active' && item.remaining > 0.005)
  const paid = liabilities.filter((item) => item.status === 'Active' && item.remaining <= 0.005)
  const visibleLiabilities = [...active, ...paid]
  const totalOriginal = visibleLiabilities.reduce((sum, item) => sum + item.principal, 0)
  const totalRemaining = visibleLiabilities.reduce((sum, item) => sum + item.remaining, 0)
  const totalMonthly = active.reduce((sum, item) => sum + item.monthly, 0)

  const sourceAccounts = useMemo(
    () => accounts.filter((account) => account.type !== 'credit' && account.status === 'Active'),
    [accounts]
  )
  const payeeOptions = useMemo(
    () =>
      payees
        .filter((payee) => payee.status === 'Active')
        .map((payee) => ({ id: payee.id, name: payee.name, image: payee.image })),
    [payees]
  )

  const plan = useMemo(
    () =>
      [...active]
        .sort((a, b) => b.rate - a.rate)
        .map((item, index) => {
          const extra = Math.max(0, 5000 / Math.max(1, active.length - index))
          const payment = item.monthly + extra
          return {
            ...item,
            order: index + 1,
            extra,
            payment,
            months: payment > 0 ? Math.ceil(item.remaining / payment) : 0,
          }
        }),
    [active]
  )

  type PlanSortKey = 'order' | 'name' | 'remaining' | 'rate' | 'payment' | 'months'
  const {
    sorted: sortedPlan,
    sortKey: planSortKey,
    sortDir: planSortDir,
    toggleSort: togglePlanSort,
  } = useTableSort(
    plan,
    (item, key: PlanSortKey) => {
      switch (key) {
        case 'order':
          return item.order
        case 'name':
          return item.name
        case 'remaining':
          return item.remaining
        case 'rate':
          return item.rate
        case 'payment':
          return item.payment
        case 'months':
          return item.months
      }
    },
    'order',
    'asc'
  )

  const openPay = (item: Liability) => {
    const now = new Date()
    const dateValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(
      now.getHours()
    ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const total = roundMoney(Math.min(item.monthly || item.remaining, item.remaining))
    const split = splitLiabilityPayment(item, now, total)
    setPaying(item)
    setPayTotalInput(String(total))
    setPayPrincipal(String(split.principal))
    setPayInterest(String(split.appliedInterest))
    setPayDate(dateValue)
    setPayPayee('')
    setPayFrom(sourceAccounts[0]?.id ?? '')
    setPaymentImages([])
    setPaymentNote('')
    setPaymentNoteHtml('')
  }

  const principalValue = Number(payPrincipal) || 0
  const interestValue = Number(payInterest) || 0
  const payTotal = roundMoney(principalValue + interestValue)
  const payPreview = useMemo(() => {
    if (!paying) return null
    const date = payDate ? new Date(payDate) : new Date()
    return splitLiabilityPayment(paying, date, payTotal)
  }, [paying, payDate, payTotal])

  /** Editing the total re-splits interest/principal at the current rate and date. */
  const handlePayTotalChange = (value: string) => {
    setPayTotalInput(value)
    if (!paying) return
    const total = Math.max(0, Number(value) || 0)
    const split = splitLiabilityPayment(paying, payDate ? new Date(payDate) : new Date(), total)
    setPayPrincipal(String(split.principal))
    setPayInterest(String(split.appliedInterest))
  }

  const handlePayDateChange = (value: string) => {
    setPayDate(value)
    if (!paying) return
    const total = Math.max(0, Number(payTotalInput) || payTotal)
    const split = splitLiabilityPayment(paying, value ? new Date(value) : new Date(), total)
    setPayPrincipal(String(split.principal))
    setPayInterest(String(split.appliedInterest))
  }

  const submitPayment = () => {
    if (!paying) return
    if (payTotal <= 0) {
      toast.error('กรุณากรอกยอดเงินต้นหรือดอกเบี้ย')
      return
    }
    if (principalValue > paying.remaining) {
      toast.error('เงินต้นต้องไม่เกินยอดคงเหลือ', {
        description: `คงเหลือ ${formatMoney(paying.remaining, preferences)}`,
      })
      return
    }
    payLiability(paying.id, payFrom, {
      principal: principalValue,
      interest: interestValue,
      date: payDate || undefined,
      payeeId: payPayee || undefined,
      note: paymentNote.trim() || undefined,
      noteHtml: paymentNoteHtml || undefined,
      images: paymentImages,
    })
    if (principalValue > 0 && principalValue >= paying.remaining - 0.005) {
      celebrate('ปลดหนี้สำเร็จ! 🎉')
    }
    setPaying(null)
    setPaymentImages([])
  }

  const renderLiability = (item: Liability) => {
    const Icon = ICONS[item.type]
    const paidPercent = Math.min(
      100,
      Math.round(((item.principal - item.remaining) / Math.max(1, item.principal)) * 100)
    )
    const dueIn = daysUntil(item.dueDay)
    return (
      <div className="ios-card overflow-hidden">
      <div className={cn('hero-surface bg-gradient-to-br p-4 text-white', GRADIENTS[item.type])}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn('flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px]', item.image ? 'bg-white/10 p-0.5' : 'bg-white/20')}>
              {item.image ? (
                <img src={item.image} alt={item.name} className="h-full w-full object-contain" />
              ) : (
                <Icon className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold">{item.name}</p>
              <p className="text-xs text-white/80">
                {LIABILITY_TYPE_LABELS[item.type]} • ดอกเบี้ย {item.rate}%
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-white/80 hover:bg-white/10 hover:text-white"
            aria-label="ลบ"
            onClick={() => setPendingDelete(item)}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <p className="text-[11px] text-white/70">ยอดเดิม</p>
            <p className="text-sm font-semibold">{formatMoney(item.principal, preferences)}</p>
          </div>
          <div>
            <p className="text-[11px] text-white/70">คงเหลือ</p>
            <p className="text-sm font-semibold">{formatMoney(item.remaining, preferences)}</p>
          </div>
          <div>
            <p className="text-[11px] text-white/70">ชำระ/เดือน</p>
            <p className="text-sm font-semibold">{formatMoney(item.monthly, preferences)}</p>
          </div>
          <div>
            <p className="text-[11px] text-white/70">ครบกำหนด</p>
            <p className="text-sm font-semibold">{dueIn === 0 ? 'วันนี้' : `อีก ${dueIn} วัน`}</p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1 flex justify-between text-[11px] text-white/80">
            <span>ชำระแล้ว {paidPercent}%</span>
            <span>{formatMoney(item.remaining, preferences)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white" style={{ width: `${paidPercent}%` }} />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 p-3">
        <Button variant="outline" size="sm" className="flex-1 gap-1.5" onClick={() => openPay(item)}>
          <Wallet className="h-4 w-4" />
          ชำระเงิน
        </Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={() => setDetail(item)}>
          รายละเอียด
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={() => setForm({ open: true, initial: item as unknown as Record<string, unknown> })}
        >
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
          <span className="rounded-full bg-ios-red/10 px-3 py-1 font-medium text-ios-red">
            คงเหลือ <CountUp value={totalRemaining} format={(next) => formatMoney(next, preferences)} />
          </span>
          <span className="rounded-full bg-ios-orange/10 px-3 py-1 font-medium text-ios-orange">
            ชำระ/เดือน <CountUp value={totalMonthly} format={(next) => formatMoney(next, preferences)} />
          </span>
          <span className="rounded-full bg-ios-green/10 px-3 py-1 font-medium text-ios-green">
            ผ่อนแล้ว <CountUp value={totalOriginal > 0 ? Math.round(((totalOriginal - totalRemaining) / totalOriginal) * 100) : 100} format={(next) => `${Math.round(next)}%`} />
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {active.length > 1 && (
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
            variant="outline"
            className="gap-2"
            onClick={() => setForm({ open: true, initial: null })}
          >
            <Plus className="h-4 w-4" />
            เพิ่มหนี้สินเอง
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => navigate('/liabilities/payoff')}>
            <Calculator className="h-4 w-4" />
            จำลองการโปะ
          </Button>
          <Button className="gap-2" onClick={() => setLoanOpen(true)}>
            <Banknote className="h-4 w-4" />
            รับเงินกู้
          </Button>
        </div>
      </div>

      <Tabs defaultValue="active" className="w-full">
        <TabsList className="grid grid-cols-3">
          <TabsTrigger value="active">ค้างชำระ</TabsTrigger>
          <TabsTrigger value="paid">ชำระครบ</TabsTrigger>
          <TabsTrigger value="plan">แผนชำระ</TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-4 space-y-3">
          {active.length === 0 ? (
            <div className="ios-card p-8 text-center text-sm text-ios-label-tertiary">ไม่มีหนี้คงค้าง 🎉</div>
          ) : stackMode && active.length > 1 ? (
            <CardStack
              items={active}
              getKey={(item) => item.id}
              getLabel={(item) => `${item.name} • ${LIABILITY_TYPE_LABELS[item.type]}`}
              renderItem={(item) => renderLiability(item)}
            />
          ) : (
            <div className="space-y-3">
              {active.map((item) => (
                <div key={item.id}>{renderLiability(item)}</div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="paid" className="mt-4 space-y-3">
          {paid.length === 0 ? (
            <div className="ios-card p-8 text-center text-sm text-ios-label-tertiary">
              ยังไม่มีรายการที่ชำระครบ
            </div>
          ) : (
            paid.map((item) => {
              const Icon = ICONS[item.type]
              return (
                <div key={item.id} className="ios-card flex items-center gap-3 p-4">
                  <span className={cn('flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl', item.image ? 'bg-transparent' : 'bg-ios-green/10')}>
                    {item.image ? (
                      <img src={item.image} alt={item.name} className="h-full w-full object-contain" />
                    ) : (
                      <Icon className="h-5 w-5 text-ios-green" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ios-label-primary">{item.name}</p>
                    <p className="text-xs text-ios-label-tertiary">
                      {LIABILITY_TYPE_LABELS[item.type]} • ชำระครบแล้ว
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-ios-green">
                    {formatMoney(item.principal, preferences)}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-ios-red"
                    aria-label="ลบ"
                    onClick={() => setPendingDelete(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )
            })
          )}
        </TabsContent>

        <TabsContent value="plan" className="mt-4">
          <div className="ios-card overflow-hidden">
            <div className="border-b border-ios-gray-5 p-4 dark:border-gray-800">
              <p className="text-sm font-semibold text-ios-label-primary">แผนชำระหนี้ (Avalanche)</p>
              <p className="mt-0.5 text-xs text-ios-label-tertiary">
                เรียงดอกเบี้ยสูงสุดก่อน ด้วยงบชำระเพิ่ม 5,000 บาท/เดือน
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead className="bg-ios-bg-secondary dark:bg-gray-900">
                  <tr>
                    <SortableTh label="#" columnKey="order" sortKey={planSortKey} sortDir={planSortDir} onSort={togglePlanSort} />
                    <SortableTh label="หนี้สิน" columnKey="name" sortKey={planSortKey} sortDir={planSortDir} onSort={togglePlanSort} />
                    <SortableTh label="คงเหลือ" columnKey="remaining" sortKey={planSortKey} sortDir={planSortDir} onSort={togglePlanSort} align="right" />
                    <SortableTh label="ดอกเบี้ย" columnKey="rate" sortKey={planSortKey} sortDir={planSortDir} onSort={togglePlanSort} align="right" />
                    <SortableTh label="ชำระ/เดือน" columnKey="payment" sortKey={planSortKey} sortDir={planSortDir} onSort={togglePlanSort} align="right" />
                    <SortableTh label="คาดว่าจะครบ" columnKey="months" sortKey={planSortKey} sortDir={planSortDir} onSort={togglePlanSort} align="right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-ios-gray-5 dark:divide-gray-800">
                  {plan.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-sm text-ios-label-tertiary">
                        ไม่มีหนี้คงค้าง
                      </td>
                    </tr>
                  ) : (
                    sortedPlan.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 text-xs font-bold text-ios-label-primary">{item.order}</td>
                        <td className="px-3 py-2 text-xs font-medium text-ios-label-primary">{item.name}</td>
                        <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                          {formatMoney(item.remaining, preferences)}
                        </td>
                        <td className="px-3 py-2 text-right text-xs font-medium text-ios-red">{item.rate}%</td>
                        <td className="px-3 py-2 text-right text-xs text-ios-green">
                          {formatMoney(item.payment, preferences)}
                        </td>
                        <td className="px-3 py-2 text-right text-xs text-ios-label-secondary">
                          {item.months} เดือน
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <MasterDialog
        kind="liability"
        open={form.open}
        onOpenChange={(open) => {
          if (!open) setForm({ open: false, initial: null })
        }}
        initial={form.initial}
      />

      <NewLoanDialog open={loanOpen} onOpenChange={setLoanOpen} />

      {/* Payment */}
      <Dialog open={paying !== null} onOpenChange={(open) => !open && setPaying(null)}>
        <DialogContent className="flex max-h-[92vh] max-w-md flex-col gap-0 overflow-hidden p-0 sm:p-0">
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
            <DialogHeader>
              <DialogTitle>บันทึกชำระคืนเงินกู้</DialogTitle>
              <DialogDescription>
                {paying
                  ? `${paying.name} • คงเหลือ ${formatMoney(paying.remaining, preferences)} • ดอกเบี้ย ${paying.rate}%/ปี`
                  : undefined}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-3 space-y-3">
              <div className="rounded-ios border border-ios-gray-5 bg-ios-card px-3 pb-3 pt-2 text-center dark:border-gray-800">
                <p className="text-[10px] font-medium uppercase tracking-wide text-ios-label-tertiary">
                  ยอดชำระรวม
                </p>
                <p className="mt-0.5 text-3xl font-bold tracking-tight text-ios-blue">
                  {formatMoney(payTotal, preferences)}
                </p>
                <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                  เงินต้น {formatMoney(principalValue, preferences)} + ดอกเบี้ย{' '}
                  {formatMoney(interestValue, preferences)}
                </p>
                {paying && (
                  <p className="mt-1 text-[11px]">
                    <span className="text-ios-label-tertiary">คงเหลือหลังชำระ </span>
                    <span className="font-semibold text-ios-label-primary">
                      {formatMoney(Math.max(0, paying.remaining - principalValue), preferences)}
                    </span>
                  </p>
                )}
              </div>

              <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
                รายละเอียดการชำระ
              </p>
              <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
                <FormRow icon={<Wallet className="h-3.5 w-3.5" />} label="ยอดชำระรวม">
                  <NumberInput
                    id="repay-total"
                    decimals={2}
                    value={payTotalInput}
                    onValueChange={handlePayTotalChange}
                    className="h-9 border-0 bg-transparent px-0 text-right text-sm font-bold tabular-nums text-ios-blue shadow-none focus-visible:ring-0"
                  />
                </FormRow>
                <FormRow icon={<Coins className="h-3.5 w-3.5" />} label="เงินต้น">
                  <NumberInput
                    id="repay-principal"
                    decimals={2}
                    value={payPrincipal}
                    onValueChange={(value) => {
                      setPayPrincipal(value)
                      setPayTotalInput(String(roundMoney((Number(value) || 0) + interestValue)))
                    }}
                    className="h-9 border-0 bg-transparent px-0 text-right text-sm font-semibold tabular-nums shadow-none focus-visible:ring-0"
                  />
                </FormRow>
                <FormRow icon={<Percent className="h-3.5 w-3.5" />} label="ดอกเบี้ย">
                  <NumberInput
                    id="repay-interest"
                    decimals={2}
                    value={payInterest}
                    onValueChange={(value) => {
                      setPayInterest(value)
                      setPayTotalInput(String(roundMoney((Number(value) || 0) + principalValue)))
                    }}
                    className="h-9 border-0 bg-transparent px-0 text-right text-sm font-semibold tabular-nums text-ios-red shadow-none focus-visible:ring-0"
                  />
                </FormRow>
                <FormRow icon={<CalendarRange className="h-3.5 w-3.5" />} label="วันที่ชำระ">
                  <Input
                    id="repay-date"
                    type="datetime-local"
                    value={payDate}
                    onChange={(event) => handlePayDateChange(event.target.value)}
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
                <FormRow icon={<Landmark className="h-3.5 w-3.5" />} label="ผู้รับเงิน">
                  <SearchableMasterCombobox
                    className="h-9 border-0 bg-transparent px-0 shadow-none focus:ring-0"
                    value={payPayee}
                    onChange={setPayPayee}
                    options={payeeOptions}
                    placeholder="ไม่ระบุ (ถ้ามี)"
                    clearable
                    clearLabel="ไม่ระบุ"
                    searchPlaceholder="ค้นหาผู้รับ/จ่าย…"
                    renderOption={(option) => (
                      <span className="flex items-center gap-2">
                        <EntityAvatar
                          image={option.image}
                          fallback="🏪"
                          color="#8e8e93"
                          size="xs"
                          shape="rounded"
                          className="h-5 w-5 text-[10px]"
                        />
                        <span className="truncate">{option.name}</span>
                      </span>
                    )}
                    renderSelected={(option) => (
                      <span className="flex items-center gap-2 truncate">
                        <EntityAvatar
                          image={option.image}
                          fallback="🏪"
                          color="#8e8e93"
                          size="xs"
                          shape="rounded"
                          className="h-5 w-5 text-[10px]"
                        />
                        {option.name}
                      </span>
                    )}
                  />
                </FormRow>
              </div>

              {paying && payPreview && (
                <p className="px-1 text-[11px] leading-snug text-ios-label-tertiary">
                  ดอกเบี้ยคำนวณแบบรายวัน {paying.rate}%/ปี × {payPreview.days} วัน
                  {payPreview.underpaidInterest && (
                    <span className="text-ios-orange">
                      {' '}
                      • ดอกเบี้ยตามสัญญา {formatMoney(payPreview.interest, preferences)} สูงกว่ายอดชำระ
                      เงินต้นจะไม่ลดลง
                    </span>
                  )}
                </p>
              )}

              <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
                <div className="px-3 py-2.5">
                  <span className="text-xs font-semibold text-ios-label-primary">รายละเอียดเพิ่มเติม</span>
                </div>
                <div className="space-y-2 border-t border-ios-gray-5 px-3 py-3 dark:border-gray-800">
                  <RichNoteEditor
                    id="lia-pay-note"
                    html={paymentNoteHtml}
                    onChange={(html, text) => {
                      setPaymentNoteHtml(html)
                      setPaymentNote(text)
                    }}
                    preview={false}
                    placeholder="บันทึกเพิ่มเติม (ไม่บังคับ)"
                  />
                  <AttachmentUpload
                    value={paymentImages}
                    onChange={setPaymentImages}
                    label="แนบหลักฐานการชำระ"
                  />
                  <p className="text-[11px] leading-snug text-ios-label-tertiary">
                    เงินต้นจะสร้างรายการโอน (ไม่นับเป็นค่าใช้จ่าย) และดอกเบี้ยจะบันทึกเป็นค่าใช้จ่ายหมวด
                    "ดอกเบี้ยจ่าย"
                  </p>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-0 border-t border-ios-gray-5 bg-background/95 px-3 py-3 backdrop-blur sm:px-6">
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-ios-label-tertiary">
                ยอดชำระรวม{' '}
                <span className="text-sm font-semibold text-ios-label-primary">
                  {formatMoney(payTotal, preferences)}
                </span>
              </p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => setPaying(null)}>
                  ยกเลิก
                </Button>
                <Button className="flex-1 sm:flex-none" onClick={submitPayment}>
                  บันทึกการชำระ
                </Button>
              </div>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Full liability detail (summary cards, progress, repayment chart, history) */}
      <LiabilityDetailDialog
        liability={detail}
        onClose={() => setDetail(null)}
        onPay={openPay}
        onOpenTransaction={(id) => {
          const target = data.transactions.find((tx) => tx.id === id)
          if (target) {
            setDetail(null)
            setDetailTx(target)
          }
        }}
      />

      <TransactionDetailDialog transaction={detailTx} onClose={() => setDetailTx(null)} />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="ลบรายการหนี้สิน?"
        description={pendingDelete?.name}
        confirmLabel="ลบ"
        destructive
        onConfirm={() => {
          if (pendingDelete) deleteLiability(pendingDelete.id)
        }}
      />
    </div>
  )
}
