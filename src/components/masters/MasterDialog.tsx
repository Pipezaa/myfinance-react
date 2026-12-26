import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useData, type MasterKind } from '@/lib/store'
import { useLightbox } from '@/components/common/ImageLightbox'
import { NumberInput } from '@/components/common/NumberInput'
import { currentMonthKey } from '@/lib/format'
import {
  ACCOUNT_GRADIENTS,
  ACCOUNT_TYPE_LABELS,
  ASSET_TYPES,
  CATEGORY_COLORS,
  LIABILITY_TYPE_LABELS,
  DEFAULT_CATEGORY_ICONS,
  type Account,
  type AccountType,
  type Asset,
  type Budget,
  type Category,
  type Liability,
  type LiabilityType,
  type Payee,
  type Status,
  type Tag,
} from '@/lib/types'

type FormState = Record<string, string>

interface MasterDialogProps {
  kind: MasterKind
  open: boolean
  onOpenChange: (open: boolean) => void
  initial?: Record<string, unknown> | null
  /** Default budget month when adding a budget from the Masters page. */
  budgetPeriod?: string
}

const TITLES: Record<MasterKind, string> = {
  account: 'บัญชี',
  category: 'หมวดหมู่',
  asset: 'สินทรัพย์',
  payee: 'ผู้รับ/จ่าย',
  tag: 'แท็ก',
  liability: 'หนี้สิน',
  budget: 'งบประมาณ',
}

const ACCOUNT_TYPES: AccountType[] = ['cash', 'bank', 'savings', 'credit', 'investment', 'receivable', 'other']
const LIABILITY_TYPES: LiabilityType[] = ['credit-card', 'mortgage', 'auto', 'education', 'personal']

async function fileToDataUrl(file: File, maxSize = 160): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  return new Promise<string>((resolve) => {
    const image = new Image()
    image.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(image.width * scale)
      canvas.height = Math.round(image.height * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    image.onerror = () => resolve(dataUrl)
    image.src = dataUrl
  })
}

function toForm(initial?: Record<string, unknown> | null): FormState {
  if (!initial) return {}
  const form: FormState = {}
  Object.entries(initial).forEach(([key, value]) => {
    if (value === null || value === undefined) return
    if (typeof value === 'object') return
    form[key] = String(value)
  })
  return form
}

export function MasterDialog({ kind, open, onOpenChange, initial, budgetPeriod }: MasterDialogProps) {
  const {
    accounts,
    categories,
    saveAccount,
    saveCategory,
    saveAsset,
    savePayee,
    saveTag,
    saveLiability,
    saveBudget,
  } = useData()

  const [form, setForm] = useState<FormState>({})
  const fileRef = useRef<HTMLInputElement>(null)
  const { openLightbox } = useLightbox()

  useEffect(() => {
    if (!open) return
    const base = toForm(initial)
    if (!initial) {
      if (kind === 'account') {
        base.type = 'cash'
        base.status = 'Active'
        base.initialBalance = '0'
        base.gradient = ACCOUNT_GRADIENTS[accounts.length % ACCOUNT_GRADIENTS.length]
      }
      if (kind === 'category') {
        base.type = 'expense'
        base.status = 'Active'
        base.color = CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length]
      }
      if (kind === 'asset') {
        base.type = 'หุ้น'
        base.status = 'Active'
      }
      if (kind === 'payee' || kind === 'tag') base.status = 'Active'
      if (kind === 'liability') {
        base.type = 'personal'
        base.status = 'Active'
        base.rate = '0'
        base.monthly = '0'
        base.dueDay = '1'
      }
      if (kind === 'budget') {
        base.period =
          budgetPeriod && /^\d{4}-\d{2}$/.test(budgetPeriod)
            ? budgetPeriod
            : currentMonthKey()
      }
    } else if (kind === 'budget' && !/^\d{4}-\d{2}$/.test(base.period ?? '')) {
      base.period = budgetPeriod || currentMonthKey()
    }
    setForm(base)
  }, [open, initial, kind, accounts.length, categories.length, budgetPeriod])

  const set = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }))
  const num = (key: string) => Number(form[key] ?? 0) || 0

  const pickImage = async (file?: File) => {
    if (!file) return
    const dataUrl = await fileToDataUrl(file)
    set('image', dataUrl)
  }

  const save = () => {
    const name = (form.name ?? '').trim()
    const id = form.id || undefined

    if (kind === 'budget') {
      if (!form.categoryId) {
        toast.error('กรุณาเลือกหมวดหมู่')
        return
      }
      const payload: Budget = {
        id: id ?? `bud-${Date.now()}`,
        categoryId: form.categoryId,
        amount: num('amount'),
        period: /^\d{4}-\d{2}$/.test(form.period ?? '') ? form.period : currentMonthKey(),
      }
      if (!(payload.amount > 0)) {
        toast.error('กรุณากรอกงบประมาณมากกว่า 0')
        return
      }
      saveBudget(payload)
      onOpenChange(false)
      return
    }

    if (!name) {
      toast.error('กรุณากรอกชื่อ')
      return
    }

    if (kind === 'account') {
      const payload: Account = {
        id: id ?? `acc-${Date.now()}`,
        name,
        type: (form.type as AccountType) ?? 'cash',
        status: (form.status as Status) ?? 'Active',
        initialBalance: num('initialBalance'),
        notes: form.notes,
        image: form.image,
        gradient: form.gradient ?? ACCOUNT_GRADIENTS[0],
        creditLimit: form.type === 'credit' ? num('creditLimit') : undefined,
        cutoffDay: form.type === 'credit' ? num('cutoffDay') || undefined : undefined,
        dueDay: form.type === 'credit' ? num('dueDay') || undefined : undefined,
      }
      saveAccount(payload)
    } else if (kind === 'category') {
      const payload: Category = {
        id: id ?? `cat-${Date.now()}`,
        name,
        type: (form.type as Category['type']) ?? 'expense',
        status: (form.status as Status) ?? 'Active',
        image: form.image,
        color: form.color || CATEGORY_COLORS[0],
        icon: form.icon || DEFAULT_CATEGORY_ICONS[name] || '📦',
        notes: form.notes,
      }
      saveCategory(payload)
    } else if (kind === 'asset') {
      const payload: Asset = {
        id: id ?? `asset-${Date.now()}`,
        name,
        type: form.type || 'หุ้น',
        symbol: form.symbol,
        status: (form.status as Status) ?? 'Active',
        image: form.image,
        notes: form.notes,
      }
      saveAsset(payload)
    } else if (kind === 'payee') {
      const payload: Payee = {
        id: id ?? `pay-${Date.now()}`,
        name,
        status: (form.status as Status) ?? 'Active',
        image: form.image,
      }
      savePayee(payload)
    } else if (kind === 'tag') {
      const payload: Tag = {
        id: id ?? `tag-${Date.now()}`,
        name,
        status: (form.status as Status) ?? 'Active',
        image: form.image,
      }
      saveTag(payload)
    } else if (kind === 'liability') {
      const payload: Liability = {
        id: id ?? `lia-${Date.now()}`,
        name,
        type: (form.type as LiabilityType) ?? 'personal',
        status: (form.status as Status) ?? 'Active',
        principal: num('principal'),
        remaining: form.remaining !== undefined ? num('remaining') : num('principal'),
        rate: num('rate'),
        monthly: num('monthly'),
        dueDay: num('dueDay') || 1,
        notes: form.notes,
        image: form.image,
        payments: (initial?.payments as Liability['payments']) ?? [],
      }
      saveLiability(payload)
    }

    onOpenChange(false)
  }

  const isCredit = form.type === 'credit'
  const image = form.image

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initial ? 'แก้ไข' : 'เพิ่ม'}
            {TITLES[kind]}
          </DialogTitle>
          <DialogDescription>
            {kind === 'category' ? 'รูปภาพจะแสดงในรายการและกราฟ' : 'ข้อมูลนี้ใช้ได้ทั้งระบบ'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {kind !== 'budget' && (
            <div className="space-y-2">
              <Label htmlFor="master-name">ชื่อ</Label>
              <Input
                id="master-name"
                value={form.name ?? ''}
                onChange={(event) => set('name', event.target.value)}
                placeholder={`ชื่อ${TITLES[kind]}`}
                autoFocus
              />
            </div>
          )}

          {(kind === 'account' || kind === 'category' || kind === 'asset' || kind === 'liability') && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>ประเภท</Label>
                <Select value={form.type} onValueChange={(value) => set('type', value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="เลือกประเภท" />
                  </SelectTrigger>
                  <SelectContent>
                    {kind === 'account' &&
                      ACCOUNT_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {ACCOUNT_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                    {kind === 'category' && (
                      <>
                        <SelectItem value="expense">รายจ่าย</SelectItem>
                        <SelectItem value="income">รายรับ</SelectItem>
                      </>
                    )}
                    {kind === 'asset' &&
                      ASSET_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    {kind === 'liability' &&
                      LIABILITY_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {LIABILITY_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>สถานะ</Label>
                <Select value={form.status ?? 'Active'} onValueChange={(value) => set('status', value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">เปิดใช้งาน</SelectItem>
                    <SelectItem value="Inactive">ปิดใช้งาน</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {kind === 'account' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="master-initial">ยอดเงินเริ่มต้น</Label>
                <NumberInput
                  id="master-initial"
                  decimals={2}
                  allowNegative
                  value={form.initialBalance ?? '0'}
                  onValueChange={(value) => set('initialBalance', value)}
                />
              </div>
              {isCredit && (
                <div className="space-y-2">
                  <Label htmlFor="master-limit">วงเงินบัตร</Label>
                  <NumberInput
                    id="master-limit"
                    decimals={2}
                    value={form.creditLimit ?? ''}
                    onValueChange={(value) => set('creditLimit', value)}
                  />
                </div>
              )}
            </div>
          )}

          {kind === 'account' && isCredit && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="master-cutoff">วันตัดรอบ (1-31)</Label>
                <Input
                  id="master-cutoff"
                  type="number"
                  min="1"
                  max="31"
                  value={form.cutoffDay ?? ''}
                  onChange={(event) => set('cutoffDay', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="master-due">วันครบกำหนด (1-31)</Label>
                <Input
                  id="master-due"
                  type="number"
                  min="1"
                  max="31"
                  value={form.dueDay ?? ''}
                  onChange={(event) => set('dueDay', event.target.value)}
                />
              </div>
            </div>
          )}

          {kind === 'category' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="master-icon">ไอคอน (emoji)</Label>
                <Input
                  id="master-icon"
                  value={form.icon ?? ''}
                  onChange={(event) => set('icon', event.target.value)}
                  placeholder="🍜"
                  maxLength={16}
                />
              </div>
              <div className="space-y-2">
                <Label>สี</Label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => set('color', color)}
                      className={cn(
                        'h-7 w-7 rounded-full ring-offset-2 transition-transform',
                        form.color === color ? 'ring-2 ring-ios-blue' : 'ring-1 ring-black/10'
                      )}
                      style={{ backgroundColor: color }}
                      aria-label={color}
                    />
                  ))}
                  <label
                    className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/10 ring-offset-2 transition-transform hover:scale-110"
                    title="เลือกสีกำหนดเอง"
                  >
                    <span
                      className="absolute inset-0"
                      style={{
                        background:
                          'conic-gradient(#ff3b30,#ffcc00,#34c759,#5ac8fa,#af52de,#ff3b30)',
                      }}
                    />
                    <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold text-white drop-shadow">
                      +
                    </span>
                    <input
                      type="color"
                      value={form.color || '#007aff'}
                      onChange={(event) => set('color', event.target.value)}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      aria-label="สีกำหนดเอง"
                    />
                  </label>
                </div>
                <p className="text-[10px] leading-snug text-ios-label-tertiary">
                  สีนี้ใช้กับไอคอนหมวด ป้ายในตาราง และกราฟสรุป
                </p>
              </div>
            </div>
          )}

          {kind === 'asset' && (
            <div className="space-y-2">
              <Label htmlFor="master-symbol">สัญลักษณ์ (Ticker)</Label>
              <Input
                id="master-symbol"
                value={form.symbol ?? ''}
                onChange={(event) => set('symbol', event.target.value)}
                placeholder="เช่น SET:BBL, BTC"
              />
            </div>
          )}

          {kind === 'liability' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="master-principal">ยอดเดิม</Label>
                  <NumberInput
                    id="master-principal"
                    decimals={2}
                    value={form.principal ?? ''}
                    onValueChange={(value) => set('principal', value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="master-remaining">คงเหลือ</Label>
                  <NumberInput
                    id="master-remaining"
                    decimals={2}
                    value={form.remaining ?? ''}
                    onValueChange={(value) => set('remaining', value)}
                    placeholder="เท่ากับยอดเดิม"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="master-rate">ดอกเบี้ย %</Label>
                  <Input
                    id="master-rate"
                    type="number"
                    step="0.1"
                    value={form.rate ?? '0'}
                    onChange={(event) => set('rate', event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="master-monthly">ชำระ/เดือน</Label>
                  <NumberInput
                    id="master-monthly"
                    decimals={2}
                    value={form.monthly ?? '0'}
                    onValueChange={(value) => set('monthly', value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="master-due-day">วันครบกำหนด</Label>
                  <Input
                    id="master-due-day"
                    type="number"
                    min="1"
                    max="31"
                    value={form.dueDay ?? '1'}
                    onChange={(event) => set('dueDay', event.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {kind === 'budget' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-2">
                <Label>หมวดหมู่รายจ่าย</Label>
                <Select value={form.categoryId} onValueChange={(value) => set('categoryId', value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="เลือกหมวดหมู่" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories
                      .filter((category) => category.type === 'expense')
                      .map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.icon} {category.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="master-budget-period">เดือนของงบประมาณ</Label>
                <Input
                  id="master-budget-period"
                  type="month"
                  value={form.period ?? currentMonthKey()}
                  onChange={(event) => set('period', event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="master-amount">งบประมาณ / เดือน</Label>
                <NumberInput
                  id="master-amount"
                  decimals={2}
                  value={form.amount ?? ''}
                  onValueChange={(value) => set('amount', value)}
                  placeholder="0"
                />
              </div>
            </div>
          )}

          {kind !== 'budget' && (
            <div className="space-y-2">
              <Label>รูปภาพ / ไอคอน</Label>
              <div className="flex items-center gap-3">
                {image ? (
                  <button
                    type="button"
                    onClick={() => openLightbox([image], 0, ['รูป master'])}
                    className="cursor-zoom-in"
                    title="คลิกเพื่อดูรูป"
                  >
                    <img
                      src={image}
                      alt="preview"
                      className="h-12 w-12 rounded-lg object-contain"
                    />
                  </button>
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-ios-bg-secondary text-lg dark:bg-gray-800">
                    {form.icon || '🖼️'}
                  </span>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => void pickImage(event.target.files?.[0])}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  เลือกรูป
                </Button>
                {image && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => set('image', '')}>
                    ลบรูป
                  </Button>
                )}
              </div>
            </div>
          )}

          {kind !== 'budget' && kind !== 'tag' && (
            <div className="space-y-2">
              <Label htmlFor="master-notes">บันทึก</Label>
              <textarea
                id="master-notes"
                value={form.notes ?? ''}
                onChange={(event) => set('notes', event.target.value)}
                rows={2}
                placeholder="รายละเอียดเพิ่มเติม"
                className="w-full rounded-ios border border-ios-gray-5 bg-background px-3 py-2 text-base text-foreground outline-none focus:border-ios-blue dark:border-gray-800 sm:text-sm"
              />
            </div>
          )}

          {kind === 'account' && (
            <div className="space-y-2">
              <Label>สีการ์ด</Label>
              <div className="flex flex-wrap gap-2">
                {ACCOUNT_GRADIENTS.map((gradient) => (
                  <button
                    key={gradient}
                    type="button"
                    onClick={() => set('gradient', gradient)}
                    className={cn(
                      'h-8 w-14 rounded-lg bg-gradient-to-br ring-offset-2',
                      gradient,
                      form.gradient === gradient ? 'ring-2 ring-ios-blue' : ''
                    )}
                    aria-label={gradient}
                  />
                ))}
              </div>
              <p className="text-[10px] leading-snug text-ios-label-tertiary">
                ใช้เป็นพื้นหลังการ์ดบัญชี/บัตร และไอคอนบัญชีในรายการ
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button onClick={save}>บันทึก</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
