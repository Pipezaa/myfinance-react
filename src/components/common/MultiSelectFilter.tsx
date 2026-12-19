import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { CachedImage } from '@/components/common/CachedImage'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface MultiSelectOption {
  value: string
  label: string
  icon?: string
  image?: string
}

interface MultiSelectFilterProps {
  options: MultiSelectOption[]
  selected: string[]
  onChange: (next: string[]) => void
  placeholder: string
  searchPlaceholder?: string
  className?: string
}

/** Dropdown filter supporting multiple selected values (checkbox-style). */
export function MultiSelectFilter({
  options,
  selected,
  onChange,
  placeholder,
  searchPlaceholder = 'ค้นหา…',
  className,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const selectedSet = useMemo(() => new Set(selected), [selected])
  const selectedOptions = useMemo(
    () => options.filter((option) => selectedSet.has(option.value)),
    [options, selectedSet]
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter((option) => option.label.toLowerCase().includes(needle))
  }, [options, query])

  const toggle = (value: string) => {
    onChange(selectedSet.has(value) ? selected.filter((item) => item !== value) : [...selected, value])
  }

  const summary =
    selectedOptions.length === 0
      ? placeholder
      : selectedOptions.length === 1
        ? selectedOptions[0].label
        : `${selectedOptions.length} เลือก: ${selectedOptions.map((option) => option.label).join(', ')}`

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className={cn(
            'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-base ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 sm:text-sm',
            className
          )}
          title={summary}
        >
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              selectedOptions.length === 0 && 'text-muted-foreground'
            )}
          >
            {summary}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[120] w-[var(--radix-popover-trigger-width)] min-w-[12rem] max-w-[min(22rem,92vw)] p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {options.length > 6 && (
          <div className="border-b p-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ios-label-tertiary" />
              <Input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
        )}
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-ios-label-tertiary">ไม่พบตัวเลือก</p>
          ) : (
            filtered.map((option) => {
              const checked = selectedSet.has(option.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => toggle(option.value)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-ios-bg-secondary dark:hover:bg-gray-800"
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                      checked ? 'border-ios-blue bg-ios-blue text-white' : 'border-ios-gray-4'
                    )}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  {option.image ? (
                    <CachedImage
                      src={option.image}
                      alt=""
                      loading="lazy"
                      className="h-5 w-5 shrink-0 rounded-[24%] object-contain"
                    />
                  ) : option.icon ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-xs">
                      {option.icon}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                </button>
              )
            })
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t px-2 py-1.5">
          <button
            type="button"
            onClick={() => onChange(options.map((option) => option.value))}
            className="text-xs font-medium text-ios-blue"
          >
            เลือกทั้งหมด
          </button>
          {selected.length > 0 ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="inline-flex items-center gap-1 text-xs font-medium text-ios-label-secondary hover:text-ios-red"
            >
              <X className="h-3 w-3" />
              ล้าง
            </button>
          ) : (
            <span className="text-[10px] text-ios-label-tertiary">เลือกได้หลายรายการ</span>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
