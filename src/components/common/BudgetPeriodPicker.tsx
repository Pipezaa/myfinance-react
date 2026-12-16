import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface BudgetPeriodPickerProps {
  value: string
  onChange: (period: string) => void
  className?: string
}

/** Month picker used to browse historical budget periods (YYYY-MM). */
export function BudgetPeriodPicker({ value, onChange, className }: BudgetPeriodPickerProps) {
  const shift = (delta: number) => {
    const [year, month] = value.split('-').map(Number)
    const date = new Date(year || new Date().getFullYear(), (month || 1) - 1 + delta, 1)
    onChange(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <div className={className ? `flex items-center gap-1.5 ${className}` : 'flex items-center gap-1.5'}>
      <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shift(-1)} aria-label="เดือนก่อนหน้า">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <Input
        type="month"
        value={value}
        onChange={(event) => event.target.value && onChange(event.target.value)}
        className="h-9 w-40"
        aria-label="เดือนของงบประมาณ"
      />
      <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => shift(1)} aria-label="เดือนถัดไป">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  )
}
