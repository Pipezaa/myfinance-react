import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Loader2, Plus, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { CachedImage } from '@/components/common/CachedImage'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface MasterOption {
  id: string
  name: string
  image?: string
  icon?: string
  color?: string
}

interface SearchableMasterComboboxProps {
  value?: string
  onChange: (value: string) => void
  options: MasterOption[]
  placeholder?: string
  searchPlaceholder?: string
  clearable?: boolean
  clearLabel?: string
  onAdd?: (name: string) => Promise<MasterOption | null>
  addLabel?: string
  renderOption?: (option: MasterOption) => ReactNode
  renderSelected?: (option: MasterOption) => ReactNode
  className?: string
  disabled?: boolean
}

export function SearchableMasterCombobox({
  value,
  onChange,
  options,
  placeholder = 'เลือก',
  searchPlaceholder = 'พิมพ์เพื่อค้นหา…',
  clearable = false,
  clearLabel = 'ไม่ระบุ',
  onAdd,
  addLabel = 'เพิ่ม',
  renderOption,
  renderSelected,
  className,
  disabled,
}: SearchableMasterComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const selected = options.find((option) => option.id === value)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter((option) => option.name.toLowerCase().includes(needle))
  }, [options, query])

  const trimmed = query.trim()
  const exactExists = options.some((option) => option.name.trim().toLowerCase() === trimmed.toLowerCase())
  const canAdd = Boolean(onAdd) && trimmed.length > 0 && !exactExists

  const select = (id: string) => {
    onChange(id)
    setOpen(false)
  }

  const handleAdd = async () => {
    if (!onAdd || !trimmed || adding) return
    setAdding(true)
    try {
      const created = await onAdd(trimmed)
      if (created) {
        onChange(created.id)
        setOpen(false)
      }
    } finally {
      setAdding(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
            className
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
            {selected ? (
              renderSelected?.(selected) ?? <span className="truncate">{selected.name}</span>
            ) : (
              <span className={cn('truncate', !clearable && 'text-muted-foreground')}>{placeholder}</span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[120] w-[var(--radix-popover-trigger-width)] min-w-[12rem] max-w-[min(22rem,92vw)] p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ios-label-tertiary" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (filtered.length > 0) select(filtered[0].id)
                  else if (canAdd) void handleAdd()
                }
              }}
              placeholder={searchPlaceholder}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {clearable && (
            <button
              type="button"
              onClick={() => select('')}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-ios-label-secondary hover:bg-ios-bg-secondary dark:hover:bg-gray-800',
                !value && 'font-medium text-ios-label-primary'
              )}
            >
              <span className="flex h-4 w-4 items-center justify-center">
                {!value && <Check className="h-3.5 w-3.5 text-ios-blue" />}
              </span>
              {clearLabel}
            </button>
          )}
          {filtered.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => select(option.id)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-ios-bg-secondary dark:hover:bg-gray-800"
            >
              <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                {option.id === value && <Check className="h-3.5 w-3.5 text-ios-blue" />}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {renderOption ? renderOption(option) : option.name}
              </span>
            </button>
          ))}
          {filtered.length === 0 && !canAdd && (
            <p className="px-2 py-4 text-center text-xs text-ios-label-tertiary">ไม่พบข้อมูล</p>
          )}
          {canAdd && (
            <button
              type="button"
              onClick={() => void handleAdd()}
              disabled={adding}
              className="mt-1 flex w-full items-center gap-1.5 rounded-md border border-dashed border-ios-gray-4 px-2 py-2 text-left text-xs font-medium text-ios-blue transition-colors hover:bg-ios-blue/10 disabled:opacity-60"
            >
              {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {adding ? 'กำลังเพิ่ม…' : `${addLabel} "${trimmed}"`}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface SearchableTagMultiComboboxProps {
  value: string[]
  onChange: (value: string[]) => void
  options: MasterOption[]
  onAdd?: (name: string) => Promise<MasterOption | null>
  placeholder?: string
  /** Extra classes for the trigger (e.g. borderless inside grouped rows). */
  className?: string
}

export function SearchableTagMultiCombobox({
  value,
  onChange,
  options,
  onAdd,
  placeholder = 'ไม่ระบุ',
  className,
}: SearchableTagMultiComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const selectedOptions = options.filter((option) => value.includes(option.id))

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter((option) => option.name.toLowerCase().includes(needle))
  }, [options, query])

  const trimmed = query.trim()
  const exactExists = options.some((option) => option.name.trim().toLowerCase() === trimmed.toLowerCase())
  const canAdd = Boolean(onAdd) && trimmed.length > 0 && !exactExists

  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id])
  }

  const handleAdd = async () => {
    if (!onAdd || !trimmed || adding) return
    setAdding(true)
    try {
      const created = await onAdd(trimmed)
      if (created) {
        onChange(value.includes(created.id) ? value : [...value, created.id])
        setQuery('')
      }
    } finally {
      setAdding(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          className={cn(
            'flex h-10 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-left text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
            className
          )}
        >
          <span className="min-w-0 flex-1 truncate text-ios-label-secondary">
            {selectedOptions.length === 0
              ? placeholder
              : selectedOptions.map((option) => `#${option.name}`).join(', ')}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[120] w-[var(--radix-popover-trigger-width)] min-w-[14rem] max-w-[min(22rem,92vw)] p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="border-b p-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ios-label-tertiary" />
            <Input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (filtered.length > 0) {
                    toggle(filtered[0].id)
                    setQuery('')
                  } else if (canAdd) {
                    void handleAdd()
                  }
                }
              }}
              placeholder="พิมพ์เพื่อค้นหาแท็ก…"
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.map((option) => {
            const checked = value.includes(option.id)
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => toggle(option.id)}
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
                {option.image && (
                  <CachedImage src={option.image} alt="" className="h-4 w-4 rounded-[24%] object-contain" />
                )}
                <span className="min-w-0 flex-1 truncate">#{option.name}</span>
              </button>
            )
          })}
          {filtered.length === 0 && !canAdd && (
            <p className="px-2 py-4 text-center text-xs text-ios-label-tertiary">ไม่พบแท็ก</p>
          )}
          {canAdd && (
            <button
              type="button"
              onClick={() => void handleAdd()}
              disabled={adding}
              className="mt-1 flex w-full items-center gap-1.5 rounded-md border border-dashed border-ios-gray-4 px-2 py-2 text-left text-xs font-medium text-ios-blue transition-colors hover:bg-ios-blue/10 disabled:opacity-60"
            >
              {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              {adding ? 'กำลังเพิ่ม…' : `เพิ่มแท็ก "${trimmed}"`}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
