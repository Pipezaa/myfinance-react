import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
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
import { NumberInput } from '@/components/common/NumberInput'
import { FormRow } from '@/components/common/FormRow'
import { DateInput } from '@/components/common/DateInput'
import { AttachmentUpload } from '@/components/common/AttachmentUpload'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useData } from '@/lib/store'
import { formatMoney, todayISO } from '@/lib/format'
import { LIABILITY_TYPE_LABELS, type LiabilityType } from '@/lib/types'
import { CalendarRange, Landmark, Percent, Tag, Wallet } from 'lucide-react'

interface NewLoanDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const LOAN_TYPES: LiabilityType[] = ['mortgage', 'auto', 'education', 'personal']

function nowLocalValue(): string {
  const now = new Date()
  return `${todayISO()}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

/**
 * Mirrors the original app's "บันทึกรับเงินกู้ใหม่" modal: creates the liability
 * master and the transfer that deposits the loan into the chosen account
 * (Code.gs `recordNewLoan`), so cash flow shows a financing inflow.
 */
export function NewLoanDialog({ open, onOpenChange }: NewLoanDialogProps) {
  const data = useData()
  const { accounts, preferences, recordNewLoan } = data

  const [name, setName] = useState('')
  const [type, setType] = useState<LiabilityType>('personal')
  const [principal, setPrincipal] = useState('')
  const [rate, setRate] = useState('')
  const [startDate, setStartDate] = useState(nowLocalValue())
  const [depositAccountId, setDepositAccountId] = useState('')
  const [images, setImages] = useState<string[]>([])
  const initKeyRef = useRef('')

  const depositAccounts = useMemo(
    () =>
      accounts.filter(
        (account) =>
          account.status === 'Active' &&
          account.type !== 'credit' &&
          account.type !== 'investment'
      ),
    [accounts]
  )

  useEffect(() => {
    if (!open) {
      initKeyRef.current = ''
      return
    }
    if (initKeyRef.current === 'open') return
    initKeyRef.current = 'open'
    setName('')
    setType('personal')
    setPrincipal('')
    setRate('')
    setStartDate(nowLocalValue())
    setDepositAccountId(depositAccounts[0]?.id ?? '')
    setImages([])
  }, [open, depositAccounts])

  const principalValue = Number(principal) || 0
  const valid = Boolean(name.trim()) && principalValue > 0 && Boolean(depositAccountId) && Boolean(startDate)

  const save = () => {
    if (!valid) {
      toast.error('กรอกข้อมูลไม่ครบ', { description: 'ชื่อเงินกู้ จำนวนเงินต้น และบัญชีรับเงิน' })
      return
    }
    recordNewLoan({
      name: name.trim(),
      type,
      principal: principalValue,
      rate: Number(rate) || 0,
      startDate,
      depositAccountId,
      images,
    })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:p-0">
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle>บันทึกรับเงินกู้ใหม่</DialogTitle>
            <DialogDescription>
              สร้างหนี้สินและบันทึกเงินกู้ที่รับเข้าบัญชีในครั้งเดียว
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-3">
            <div className="rounded-ios border border-ios-gray-5 bg-ios-card px-3 pb-3 pt-2 text-center dark:border-gray-800">
              <p className="text-center text-[10px] font-medium uppercase tracking-wide text-ios-label-tertiary">
                จำนวนเงินต้น (฿)
              </p>
              <NumberInput
                value={principal}
                onValueChange={setPrincipal}
                decimals={2}
                placeholder="0.00"
                className="h-auto w-full border-0 bg-transparent px-0 py-0 text-center text-3xl font-bold text-ios-label-primary shadow-none outline-none ring-0 placeholder:text-ios-gray-3 focus-visible:ring-0 focus-visible:ring-offset-0 sm:text-4xl"
                aria-label="จำนวนเงินต้น"
              />
              {principalValue > 0 && (
                <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                  {formatMoney(principalValue, preferences)}
                </p>
              )}
            </div>

            <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              ข้อมูลเงินกู้
            </p>
            <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
              <FormRow icon={<Landmark className="h-3.5 w-3.5" />} label="ชื่อเงินกู้">
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="เช่น เงินกู้บ้าน, เงินกู้รถ"
                  className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
                />
              </FormRow>
              <FormRow icon={<Tag className="h-3.5 w-3.5" />} label="ประเภท">
                <Select value={type} onValueChange={(value) => setType(value as LiabilityType)}>
                  <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LOAN_TYPES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {LIABILITY_TYPE_LABELS[item]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormRow>
              <FormRow icon={<Percent className="h-3.5 w-3.5" />} label="ดอกเบี้ย %/ปี">
                <NumberInput
                  decimals={2}
                  value={rate}
                  onValueChange={setRate}
                  placeholder="0.00"
                  className="h-9 border-0 bg-transparent px-0 text-right text-sm tabular-nums shadow-none focus-visible:ring-0"
                />
              </FormRow>
              <FormRow icon={<CalendarRange className="h-3.5 w-3.5" />} label="วันที่รับเงิน">
                <DateInput
                  type="datetime-local"
                  value={startDate}
                  onChange={setStartDate}
                  className="ml-auto h-9 border-0 bg-transparent px-0 text-right text-sm shadow-none [&>svg]:hidden"
                />
              </FormRow>
            </div>

            <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
              รับเงินเข้าบัญชี
            </p>
            <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
              <FormRow icon={<Wallet className="h-3.5 w-3.5" />} label="บัญชี">
                <Select value={depositAccountId || undefined} onValueChange={setDepositAccountId}>
                  <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                    <span className="flex! min-w-0 flex-1 items-center gap-2 overflow-hidden">
                      <SelectValue placeholder="เลือกบัญชี" />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {depositAccounts.map((account) => (
                      <SelectItem key={account.id} value={account.id} textValue={account.name}>
                        <span className="flex items-center gap-2">
                          <EntityAvatar
                            image={account.image}
                            fallback="🏦"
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
              <p className="border-t border-ios-gray-5 px-3 py-2 text-[11px] leading-snug text-ios-label-tertiary dark:border-gray-800">
                ระบบจะสร้างรายการโอน “รับเงินกู้” จากหนี้สินเข้าบัญชีนี้ให้อัตโนมัติ
                (นับเป็นเงินกู้รับเข้าในกระแสเงินสด)
              </p>
            </div>

            <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
              <div className="px-3 py-2.5">
                <span className="text-xs font-semibold text-ios-label-primary">รายละเอียดเพิ่มเติม</span>
              </div>
              <div className="border-t border-ios-gray-5 px-3 py-3 dark:border-gray-800">
                <AttachmentUpload value={images} onChange={setImages} label="แนบสัญญาเงินกู้" />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-0 border-t border-ios-gray-5 bg-background/95 px-3 py-3 backdrop-blur sm:px-6">
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-ios-label-tertiary">
              เงินต้น{' '}
              <span className="text-sm font-semibold text-ios-label-primary">
                {formatMoney(principalValue, preferences)}
              </span>
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => onOpenChange(false)}>
                ยกเลิก
              </Button>
              <Button className="flex-1 sm:flex-none" onClick={save} disabled={!valid}>
                บันทึกเงินกู้
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
