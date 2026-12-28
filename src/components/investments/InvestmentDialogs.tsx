import { useEffect, useMemo, useRef, useState } from 'react'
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
import { RichNoteEditor } from '@/components/common/RichNoteEditor'
import { NumberInput } from '@/components/common/NumberInput'
import { FormRow } from '@/components/common/FormRow'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { AttachmentUpload } from '@/components/common/AttachmentUpload'
import { CalendarRange, Coins, Layers, LineChart, Percent, Wallet } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useData } from '@/lib/store'
import { assetStats } from '@/lib/analytics'
import { formatMoney, formatPrice, todayISO } from '@/lib/format'
import type { InvestmentTxType } from '@/lib/types'

interface InvestmentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultAssetId?: string
}

const TYPES: Array<{ value: InvestmentTxType; label: string; tone: string }> = [
  { value: 'Buy', label: 'ซื้อ', tone: 'bg-ios-green text-white' },
  { value: 'Sell', label: 'ขาย', tone: 'bg-ios-red text-white' },
  { value: 'Dividend', label: 'เงินปันผล', tone: 'bg-ios-orange text-white' },
]

function nowLocalValue(): string {
  const now = new Date()
  return `${todayISO()}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function InvestmentDialog({ open, onOpenChange, defaultAssetId }: InvestmentDialogProps) {
  const { assets, accounts, preferences, addInvestmentTx } = useData()
  const [type, setType] = useState<InvestmentTxType>('Buy')
  const [assetId, setAssetId] = useState('')
  const [cashAccountId, setCashAccountId] = useState('')
  const [date, setDate] = useState(nowLocalValue())
  const [units, setUnits] = useState('')
  const [price, setPrice] = useState('')
  const [fees, setFees] = useState('0')
  const [dividend, setDividend] = useState('')
  const [note, setNote] = useState('')
  const [noteHtml, setNoteHtml] = useState('')
  const [images, setImages] = useState<string[]>([])
  /** Which open session seeded the form (background syncs must not reset it). */
  const initKeyRef = useRef('')

  // Buy/Sell can be settled with a credit card (matches the original app): the
  // purchase is not a cash movement until the card bill is paid (see cashFlowStatement).
  // Dividends can only be received into cash/bank accounts.
  const activeAccounts = useMemo(() => {
    const allowCard = type === 'Buy' || type === 'Sell'
    return accounts.filter(
      (account) =>
        account.status === 'Active' &&
        account.type !== 'investment' &&
        (allowCard || account.type !== 'credit')
    )
  }, [accounts, type])

  useEffect(() => {
    if (!open) {
      initKeyRef.current = ''
      return
    }
    // Seed once per open: accounts/assets refresh in the background and re-seeding
    // would discard the units/price the user is typing.
    const initKey = `open:${defaultAssetId ?? ''}`
    if (initKeyRef.current === initKey) return
    initKeyRef.current = initKey
    setType('Buy')
    setAssetId(defaultAssetId ?? assets[0]?.id ?? '')
    const defaultAccount = accounts.find(
      (account) =>
        account.status === 'Active' &&
        account.type !== 'credit' &&
        account.type !== 'investment'
    )
    setCashAccountId(defaultAccount?.id ?? '')
    setDate(nowLocalValue())
    setUnits('')
    setPrice('')
    setFees('0')
    setDividend('')
    setNote('')
    setNoteHtml('')
    setImages([])
  }, [open, defaultAssetId, assets, accounts])

  // Keep the selected account valid when switching between Buy/Sell/Dividend.
  useEffect(() => {
    if (!open) return
    setCashAccountId((current) =>
      activeAccounts.some((account) => account.id === current)
        ? current
        : (activeAccounts[0]?.id ?? '')
    )
  }, [open, activeAccounts])

  // Assets can arrive after the dialog opened; pick a default without clobbering input.
  useEffect(() => {
    if (!open || assetId) return
    const first = defaultAssetId ?? assets[0]?.id
    if (first) setAssetId(first)
  }, [open, assetId, defaultAssetId, assets])

  const gross = Number(units) * Number(price)
  const amount =
    type === 'Buy'
      ? gross + Number(fees || 0)
      : type === 'Sell'
        ? Math.max(0, gross - Number(fees || 0))
        : Number(dividend || 0)

  const valid =
    Boolean(assetId) &&
    Boolean(cashAccountId) &&
    amount > 0 &&
    (type === 'Dividend' || (Number(units) > 0 && Number(price) > 0))

  const save = () => {
    if (!valid) {
      toast.error('กรอกข้อมูลไม่ครบ')
      return
    }
    addInvestmentTx({
      date,
      assetId,
      cashAccountId,
      type,
      units: type === 'Dividend' ? 0 : Number(units),
      price: type === 'Dividend' ? 0 : Number(price),
      fees: Number(fees) || 0,
      amount,
      note: note.trim() || undefined,
      noteHtml: noteHtml || undefined,
      image: images[0],
      images: images.length > 0 ? images : undefined,
    })
    onOpenChange(false)
  }

  const selectedAsset = assets.find((asset) => asset.id === assetId)
  const selectedAccount = accounts.find((account) => account.id === cashAccountId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:p-0">
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle>บันทึกรายการลงทุน</DialogTitle>
            <DialogDescription>ซื้อ ขาย หรือรับเงินปันผล</DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-3 gap-1 rounded-full bg-ios-bg-secondary p-1 dark:bg-gray-900">
              {TYPES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setType(item.value)}
                  className={cn(
                    'rounded-full py-2 text-sm font-semibold transition-colors',
                    type === item.value ? item.tone : 'text-ios-label-secondary'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Amount hero */}
            <div className="rounded-ios border border-ios-gray-5 bg-ios-card px-3 pb-3 pt-2 text-center dark:border-gray-800">
              <p className="text-[10px] font-medium uppercase tracking-wide text-ios-label-tertiary">
                {type === 'Buy'
                  ? 'ยอดเงินที่ต้องชำระ'
                  : type === 'Sell'
                    ? 'ยอดเงินที่ได้รับ'
                    : 'เงินปันผลที่ได้รับ'}
              </p>
              <p className="mt-0.5 text-3xl font-bold tracking-tight text-ios-label-primary">
                {formatMoney(amount, preferences, { decimals: 2 })}
              </p>
              {selectedAsset && (
                <p className="mt-0.5 truncate text-[11px] text-ios-label-tertiary">
                  {selectedAsset.name}
                  {selectedAsset.symbol && selectedAsset.symbol !== selectedAsset.name
                    ? ` • ${selectedAsset.symbol}`
                    : ''}
                </p>
              )}
            </div>

            <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              ข้อมูลหลัก
            </p>
            <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
              <FormRow icon={<LineChart className="h-3.5 w-3.5" />} label="สินทรัพย์">
                <Select value={assetId || undefined} onValueChange={setAssetId}>
                  <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                    <span className="flex! min-w-0 flex-1 items-center gap-2 overflow-hidden">
                      <SelectValue placeholder="เลือกสินทรัพย์" />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {assets
                      .filter((asset) => asset.status === 'Active')
                      .map((asset) => (
                        <SelectItem key={asset.id} value={asset.id} textValue={asset.name}>
                          <span className="flex items-center gap-2">
                            <EntityAvatar
                              image={asset.image}
                              fallback="📈"
                              color="#5856d6"
                              size="xs"
                              shape="rounded"
                              className="h-5 w-5 text-[10px]"
                              alt={asset.name}
                            />
                            <span className="truncate">{asset.name}</span>
                          </span>
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </FormRow>

              <FormRow
                icon={<Wallet className="h-3.5 w-3.5" />}
                label={
                  type === 'Dividend' ? 'รับปันผลเข้า' : type === 'Sell' ? 'รับเงินเข้า' : 'ชำระจาก'
                }
              >
                <Select value={cashAccountId || undefined} onValueChange={setCashAccountId}>
                  <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                    <span className="flex! min-w-0 flex-1 items-center gap-2 overflow-hidden">
                      <SelectValue placeholder="เลือกบัญชี" />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map((account) => (
                      <SelectItem key={account.id} value={account.id} textValue={account.name}>
                        <span className="flex items-center gap-2">
                          <EntityAvatar
                            image={account.image}
                            fallback={account.type === 'credit' ? '💳' : '🏦'}
                            color={account.type === 'credit' ? '#af52de' : '#007aff'}
                            size="xs"
                            shape="rounded"
                            className="h-5 w-5 text-[10px]"
                            alt={account.name}
                          />
                          <span className="truncate">{account.name}</span>
                          {account.type === 'credit' && (
                            <span className="shrink-0 rounded-full bg-ios-purple/10 px-1.5 py-0.5 text-[9px] font-medium text-ios-purple">
                              บัตรเครดิต
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormRow>

              {type !== 'Dividend' && selectedAccount?.type === 'credit' && (
                <p className="border-t border-ios-gray-5 px-3 py-2 text-[11px] leading-snug text-ios-label-tertiary dark:border-gray-800">
                  {type === 'Buy'
                    ? 'ซื้อผ่านบัตร: ยอดจะไปเพิ่มยอดค้างบัตร และแสดงในกระแสเงินสดเมื่อชำระบัตร'
                    : 'ขายแล้วรับเข้าเป็นเครดิตบัตร: จะลดยอดค้างบัตร'}
                </p>
              )}

              <FormRow icon={<CalendarRange className="h-3.5 w-3.5" />} label="วันที่">
                <Input
                  type="datetime-local"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                />
              </FormRow>
            </div>

            <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              รายละเอียดการลงทุน
            </p>
            <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
              {type !== 'Dividend' ? (
                <>
                  <FormRow icon={<Layers className="h-3.5 w-3.5" />} label="จำนวนหน่วย">
                    <NumberInput
                      decimals={8}
                      value={units}
                      onValueChange={setUnits}
                      placeholder="0"
                      className="h-9 border-0 bg-transparent px-0 text-right text-sm tabular-nums shadow-none focus-visible:ring-0"
                    />
                  </FormRow>
                  <FormRow icon={<Coins className="h-3.5 w-3.5" />} label="ราคา/หน่วย">
                    <NumberInput
                      decimals={8}
                      value={price}
                      onValueChange={setPrice}
                      placeholder="0"
                      className="h-9 border-0 bg-transparent px-0 text-right text-sm tabular-nums shadow-none focus-visible:ring-0"
                    />
                  </FormRow>
                  <FormRow icon={<Percent className="h-3.5 w-3.5" />} label="ค่าธรรมเนียม">
                    <NumberInput
                      decimals={2}
                      value={fees}
                      onValueChange={setFees}
                      placeholder="0"
                      className="h-9 border-0 bg-transparent px-0 text-right text-sm tabular-nums shadow-none focus-visible:ring-0"
                    />
                  </FormRow>
                </>
              ) : (
                <FormRow icon={<Coins className="h-3.5 w-3.5" />} label="ยอดปันผล">
                  <NumberInput
                    decimals={2}
                    value={dividend}
                    onValueChange={setDividend}
                    placeholder="0"
                    className="h-9 border-0 bg-transparent px-0 text-right text-sm tabular-nums shadow-none focus-visible:ring-0"
                  />
                </FormRow>
              )}
            </div>

            <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
              <div className="flex items-center justify-between px-3 py-2.5">
                <span className="text-xs font-semibold text-ios-label-primary">รายละเอียดเพิ่มเติม</span>
                {images.length > 0 && (
                  <span className="rounded-full bg-ios-blue/10 px-2 py-0.5 text-[10px] font-medium text-ios-blue">
                    {images.length} ไฟล์
                  </span>
                )}
              </div>
              <div className="space-y-3 border-t border-ios-gray-5 px-3 py-3 dark:border-gray-800">
                <div className="space-y-2">
                  <Label htmlFor="inv-note">บันทึก</Label>
                  <RichNoteEditor
                    id="inv-note"
                    html={noteHtml}
                    onChange={(html, text) => {
                      setNoteHtml(html)
                      setNote(text)
                    }}
                    preview={false}
                    placeholder="รายละเอียด"
                  />
                </div>
                <AttachmentUpload value={images} onChange={setImages} />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-0 border-t border-ios-gray-5 bg-background/95 px-3 py-3 backdrop-blur sm:px-6">
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-ios-label-tertiary">
              ยอดรวม{' '}
              <span className="text-sm font-semibold text-ios-label-primary">
                {formatMoney(amount, preferences)}
              </span>
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={() => onOpenChange(false)}
              >
                ยกเลิก
              </Button>
              <Button className="flex-1 sm:flex-none" onClick={save} disabled={!valid}>
                บันทึก
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface AssetValueDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultAssetId?: string
}

export function AssetValueDialog({ open, onOpenChange, defaultAssetId }: AssetValueDialogProps) {
  const data = useData()
  const { assets, assetValues, addAssetValue, preferences } = data
  const [assetId, setAssetId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [value, setValue] = useState('')

  useEffect(() => {
    if (!open) return
    setAssetId(defaultAssetId ?? assets[0]?.id ?? '')
    setDate(todayISO())
    const latest = assetValues
      .filter((item) => item.assetId === (defaultAssetId ?? assets[0]?.id))
      .sort((a, b) => a.date.localeCompare(b.date))
      .pop()
    setValue(latest ? String(latest.value) : '')
  }, [open, defaultAssetId, assets, assetValues])

  const save = () => {
    if (!assetId || !(Number(value) > 0)) {
      toast.error('กรุณาเลือกสินทรัพย์และกรอกราคาต่อหน่วย')
      return
    }
    addAssetValue({ assetId, date, value: Number(value) })
    onOpenChange(false)
  }

  const selectedAsset = assets.find((asset) => asset.id === assetId)
  const units = selectedAsset ? assetStats(data, selectedAsset).units : 0
  const previewValue = units * (Number(value) || 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>อัปเดตราคาสินทรัพย์</DialogTitle>
          <DialogDescription>
            บันทึกราคาต่อหน่วย (ใช้คำนวณมูลค่าตลาด = ราคา × จำนวนหน่วย)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label>สินทรัพย์</Label>
            <Select value={assetId || undefined} onValueChange={setAssetId}>
              <SelectTrigger>
                <span className="flex! min-w-0 flex-1 items-center gap-2 overflow-hidden">
                  <SelectValue placeholder="เลือกสินทรัพย์" />
                </span>
              </SelectTrigger>
              <SelectContent>
                {assets
                  .filter((asset) => asset.status === 'Active')
                  .map((asset) => (
                    <SelectItem key={asset.id} value={asset.id} textValue={asset.name}>
                      <span className="flex items-center gap-2">
                        <EntityAvatar
                          image={asset.image}
                          fallback="📈"
                          color="#5856d6"
                          size="xs"
                          shape="rounded"
                          className="h-5 w-5 text-[10px]"
                          alt={asset.name}
                        />
                        <span className="truncate">{asset.name}</span>
                      </span>
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="value-date">วันที่</Label>
              <Input id="value-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="value-amount">ราคาต่อหน่วย (บาท)</Label>
              <NumberInput
                id="value-amount"
                decimals={8}
                value={value}
                onValueChange={setValue}
                placeholder="0"
              />
            </div>
          </div>

          {selectedAsset && (
            <div className="flex items-center justify-between rounded-ios bg-ios-bg-secondary px-3 py-2.5 text-xs dark:bg-gray-900">
              <span className="text-ios-label-tertiary">
                {units.toLocaleString('en-US', { maximumFractionDigits: 4 })} หน่วย ×{' '}
                {formatPrice(Number(value) || 0, preferences)}
              </span>
              <span className="font-semibold text-ios-label-primary">
                = {formatMoney(previewValue, preferences)}
              </span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button onClick={save}>บันทึกราคา</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
