import { forwardRef } from 'react'
import type { InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'

interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string | number
  onValueChange: (value: string) => void
  /** Maximum digits after the decimal point (0 = integer only). */
  decimals?: number
  allowNegative?: boolean
}

function formatDisplay(value: string, decimals: number): string {
  if (!value) return ''
  const negative = value.startsWith('-')
  const body = negative ? value.slice(1) : value
  const [integer, decimal] = body.split('.')
  const grouped = (integer ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const decimalPart = decimals > 0 && decimal !== undefined ? `.${decimal}` : ''
  return `${negative ? '-' : ''}${grouped}${decimalPart}`
}

function normalizeInput(input: string, decimals: number, allowNegative: boolean): string {
  const text = input.replace(/,/g, '').trim()
  const negative = allowNegative && text.startsWith('-')
  const body = text.replace(/-/g, '')
  const dotIndex = body.indexOf('.')
  let integer = dotIndex >= 0 ? body.slice(0, dotIndex) : body
  const decimal =
    dotIndex >= 0 && decimals > 0
      ? body.slice(dotIndex + 1).replace(/[^\d]/g, '').slice(0, decimals)
      : ''
  integer = integer.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')
  const hasDecimal = dotIndex >= 0 && decimals > 0
  if (!integer && !hasDecimal) return negative ? '-' : ''
  return `${negative ? '-' : ''}${integer}${hasDecimal ? `.${decimal}` : ''}`
}

/**
 * Text input with live thousand separators (AutoNumeric-style).
 * The parent keeps the raw numeric string (no commas); the UI shows grouped digits.
 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { value, onValueChange, decimals = 2, allowNegative = false, className, ...props },
  ref
) {
  const raw = value === undefined || value === null ? '' : String(value)
  return (
    <Input
      {...props}
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={formatDisplay(raw, decimals)}
      onChange={(event) => onValueChange(normalizeInput(event.target.value, decimals, allowNegative))}
      className={cn('tabular-nums', className)}
    />
  )
})
