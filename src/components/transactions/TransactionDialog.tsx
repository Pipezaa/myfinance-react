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
import { DateInput } from '@/components/common/DateInput'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useData } from '@/lib/store'
import { budgetStatuses } from '@/lib/analytics'
import { currencySymbol, formatMoney, todayISO } from '@/lib/format'
import type { Transaction, TransactionSplit, TxType } from '@/lib/types'
import { CategoryAvatar } from '@/components/common/CategoryAvatar'
import { EntityAvatar } from '@/components/common/EntityAvatar'
import { NumberInput } from '@/components/common/NumberInput'
import { RichNoteEditor } from '@/components/common/RichNoteEditor'
import {
  SearchableMasterCombobox,
  SearchableTagMultiCombobox,
  type MasterOption,
} from '@/components/common/MasterCombobox'
import { ArrowLeftRight, CalendarRange, ChevronDown, ImagePlus, Loader2, MapPin, Plus, Store, Tag, Tags, Trash2, Wallet, X } from 'lucide-react'
import { AttachmentThumb, isImageAttachmentUrl } from '@/components/common/AttachmentThumb'
import { LocationMap } from '@/components/common/LocationMap'
import { FormRow } from '@/components/common/FormRow'
import { useLightbox } from '@/components/common/ImageLightbox'
import {
  buildPlaceSuggestions,
  distanceMeters,
  formatDistance,
  rememberFavoritePlace,
  type PlaceSuggestion,
} from '@/lib/places'
import { loadNearbyPlaces, reverseGeocodePlace } from '@/lib/googleMaps'

interface TransactionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initial?: Transaction | null
  defaultType?: TxType
  copyMode?: boolean
  /** Prefill for the date field when adding a new entry (datetime-local). */
  initialDate?: string
}

const TYPE_LABELS: Record<TxType, string> = {
  expense: 'รายจ่าย',
  income: 'รายรับ',
  transfer: 'โอนเงิน',
}

function nowValue(): string {
  const now = new Date()
  return `${todayISO()}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

async function compress(file: File, maxSize = 900): Promise<string> {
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
      if (!ctx) return resolve(dataUrl)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.78))
    }
    image.onerror = () => resolve(dataUrl)
    image.src = dataUrl
  })
}

export function TransactionDialog({ open, onOpenChange, initial, defaultType = 'expense', copyMode = false, initialDate }: TransactionDialogProps) {
  const data = useData()
  const {
    accounts,
    categories,
    payees,
    tags,
    preferences,
    transactions,
    addTransaction,
    updateTransaction,
    updatePreferences,
    quickCreatePayee,
    quickCreateTag,
    quickCreateCategory,
  } = data
  const isEdit = Boolean(initial?.id) && !copyMode
  const { openLightbox } = useLightbox()

  const [type, setType] = useState<TxType>(defaultType)
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [payeeId, setPayeeId] = useState('')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [date, setDate] = useState(nowValue())
  const [note, setNote] = useState('')
  const [noteHtml, setNoteHtml] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [dragActive, setDragActive] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [latitude, setLatitude] = useState<number | undefined>(undefined)
  const [longitude, setLongitude] = useState<number | undefined>(undefined)
  const [placeName, setPlaceName] = useState('')
  /** True once the user (or the saved row) picked a name — stops auto-fill from overwriting it. */
  const [placeTouched, setPlaceTouched] = useState(false)
  /** True while the user is typing a custom place name in the free-text field. */
  const [customPlace, setCustomPlace] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const geocodedRef = useRef('')

  const placeSuggestions = useMemo(
    () =>
      buildPlaceSuggestions({
        transactions,
        favorites: preferences.favoritePlaces,
        latitude,
        longitude,
        limit: 10,
      }),
    [transactions, preferences.favoritePlaces, latitude, longitude]
  )
  /** Real venues around the pin (Places API) — filled in once per coordinate. */
  const [nearbyPlaces, setNearbyPlaces] = useState<PlaceSuggestion[]>([])
  const [nearbyLoading, setNearbyLoading] = useState(false)
  /** Mirrors for async handlers: never let a slow geocode overwrite a real venue. */
  const nearbyRef = useRef<PlaceSuggestion[]>([])
  const placeTouchedRef = useRef(false)
  useEffect(() => {
    placeTouchedRef.current = placeTouched
  }, [placeTouched])

  useEffect(() => {
    if (!open || latitude === undefined || longitude === undefined) {
      setNearbyPlaces([])
      setNearbyLoading(false)
      return
    }
    let cancelled = false
    const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`
    if (geocodedRef.current === `nearby:${key}`) return
    setNearbyLoading(true)
    // Never let a slow Maps/key fetch leave the field looking like it is loading.
    const timeout = new Promise<never>((resolve) => window.setTimeout(() => resolve([] as never), 6000))
    void Promise.race([loadNearbyPlaces(latitude, longitude, 20), timeout]).then((places) => {
      if (cancelled) return
      setNearbyLoading(false)
      geocodedRef.current = `nearby:${key}`
      const mapped: PlaceSuggestion[] = places.map((place) => ({
        id: `nearby-${place.name.toLowerCase()}`,
        name: place.name,
        latitude: place.latitude,
        longitude: place.longitude,
        distance: distanceMeters(latitude, longitude, place.latitude, place.longitude),
        source: 'nearby' as const,
      }))
      nearbyRef.current = mapped
      setNearbyPlaces(mapped)
      // Fill the field as soon as the real venues arrive (unless the user typed one).
      if (!placeTouchedRef.current) {
        const nearest = mapped[0]
        if (nearest && (nearest.distance ?? Infinity) <= 120) setPlaceName(nearest.name)
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, latitude, longitude])

  /**
   * Nearby venues first, then history/favourites/defaults. The current value is
   * only offered as an option when it came from somewhere else (geocode, edit,
   * auto-fill) — while the user is typing in “อื่น ๆ” it must NOT become an
   * option, otherwise the select switches to it and the text field unmounts
   * after the first character.
   */
  const mergedSuggestions = useMemo(() => {
    const seen = new Set<string>()
    const merged: PlaceSuggestion[] = []
    for (const item of [...nearbyPlaces, ...placeSuggestions]) {
      const key = item.name.trim().toLowerCase()
      if (!key || seen.has(key)) continue
      seen.add(key)
      merged.push(item)
    }
    if (!customPlace && placeName.trim() && !seen.has(placeName.trim().toLowerCase())) {
      merged.unshift({
        id: 'current',
        name: placeName.trim(),
        source: 'custom' as PlaceSuggestion['source'],
      })
    }
    return merged.slice(0, 24)
  }, [nearbyPlaces, placeSuggestions, placeName, customPlace])

  const placeNames = mergedSuggestions.map((item) => item.name)
  const selectPlaceValue = customPlace
    ? '__custom'
    : placeNames.includes(placeName)
      ? placeName
      : '__custom'

  /** Pick the closest known place (or ask Google) so the field is filled in by default. */
  useEffect(() => {
    if (!open) return
    if (latitude === undefined || longitude === undefined) return
    if (placeTouched) return

    // The venue you are actually standing in wins (a 7-Eleven outside beats a
    // restaurant you once used 70 m away).
    const venue = nearbyPlaces[0]
    if (venue && (venue.distance ?? Infinity) <= 120) {
      setPlaceName(venue.name)
      return
    }

    // Otherwise a place the user already used right here.
    const reused = placeSuggestions
      .filter(
        (item) =>
          (item.source === 'history' || item.source === 'favorite') &&
          item.distance !== undefined &&
          item.distance <= 80
      )
      .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))[0]
    if (reused) {
      setPlaceName(reused.name)
      return
    }

    // Then the closest POI even if it is a little further away.
    if (venue && (venue.distance ?? Infinity) <= 250) {
      setPlaceName(venue.name)
      return
    }

    const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`
    if (geocodedRef.current === key) return
    geocodedRef.current = key
    let cancelled = false
    void reverseGeocodePlace(latitude, longitude).then((name) => {
      // A venue lookup may have finished meanwhile — the POI name wins.
      if (!cancelled && name && nearbyRef.current.length === 0) setPlaceName(name)
    })
    return () => {
      cancelled = true
    }
  }, [open, latitude, longitude, placeTouched, placeSuggestions, nearbyPlaces])
  const [installment, setInstallment] = useState(false)
  const [months, setMonths] = useState('3')
  const [updateAll, setUpdateAll] = useState(true)
  const [splitEnabled, setSplitEnabled] = useState(false)
  const [splits, setSplits] = useState<TransactionSplit[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const amountBoxRef = useRef<HTMLDivElement>(null)
  const [formError, setFormError] = useState('')

  const shakeAmount = () => {
    const el = amountBoxRef.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-6px)' },
        { transform: 'translateX(5px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(2px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 360, easing: 'ease-out' }
    )
  }
  /** Which open/edit session the current form values belong to. */
  const initKeyRef = useRef('')

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.status === 'Active'),
    [accounts]
  )
  const categoryOptions = categories.filter(
    (category) => category.type === (type === 'income' ? 'income' : 'expense') && category.status === 'Active'
  )

  const categorySelectOptions = useMemo<MasterOption[]>(
    () =>
      categoryOptions.map((category) => ({
        id: category.id,
        name: category.name,
        image: category.image,
        icon: category.icon,
        color: category.color,
      })),
    [categoryOptions]
  )

  const payeeSelectOptions = useMemo<MasterOption[]>(
    () =>
      payees
        .filter((payee) => payee.status === 'Active')
        .map((payee) => ({ id: payee.id, name: payee.name, image: payee.image })),
    [payees]
  )

  const tagSelectOptions = useMemo<MasterOption[]>(
    () =>
      tags
        .filter((tag) => tag.status === 'Active')
        .map((tag) => ({ id: tag.id, name: tag.name, image: tag.image })),
    [tags]
  )

  useEffect(() => {
    if (!open) {
      initKeyRef.current = ''
      setLocating(false)
      setLocationError('')
      return
    }
    // Only seed the fields once per open session. Background syncs replace the
    // accounts/transactions arrays, and re-seeding here would wipe what the user typed.
    const initKey = initial
      ? `edit:${initial.id}:${copyMode ? 'copy' : 'edit'}`
      : `new:${defaultType}:${initialDate ?? ''}`
    if (initKeyRef.current === initKey) return
    initKeyRef.current = initKey
    if (initial) {
      setType(initial.type)
      setAmount(String(initial.amount))
      setAccountId(initial.accountId)
      setToAccountId(initial.toAccountId ?? '')
      setCategoryId(initial.categoryId ?? '')
      setPayeeId(initial.payeeId ?? '')
      setTagIds(initial.tagIds ?? [])
      setDate(copyMode ? nowValue() : initial.date)
      setNote(initial.note)
      setNoteHtml(copyMode ? '' : initial.noteHtml ?? '')
      setImages(
        copyMode
          ? []
          : initial.images && initial.images.length > 0
            ? initial.images
            : initial.image
              ? [initial.image]
              : []
      )
      setLatitude(copyMode ? undefined : initial.latitude)
      setLongitude(copyMode ? undefined : initial.longitude)
      setPlaceName(copyMode ? '' : initial.placeName ?? '')
      setPlaceTouched(Boolean(initial.placeName))
      setCustomPlace(false)
      setLocationError('')
      setInstallment(false)
      setMonths(String(initial.installmentTotal ?? 3))
      setUpdateAll(true)
      setSplitEnabled(Boolean(initial.splits?.length))
      setSplits(initial.splits ?? [])
      setDetailsOpen(true)
    } else {
      setType(defaultType)
      setAmount('')
      setAccountId(activeAccounts[0]?.id ?? '')
      setToAccountId(activeAccounts[1]?.id ?? '')
      setCategoryId('')
      setPayeeId('')
      setTagIds([])
      setDate(initialDate || nowValue())
      setNote('')
      setNoteHtml('')
      setImages([])
      setLatitude(undefined)
      setLongitude(undefined)
      setPlaceName('')
      setPlaceTouched(false)
      setCustomPlace(false)
      setLocationError('')
      setInstallment(false)
      setMonths('3')
      setUpdateAll(true)
      setSplitEnabled(false)
      setSplits([])
      setDetailsOpen(true)
    }
  }, [open, initial, defaultType, activeAccounts, copyMode, initialDate])

  // Accounts can arrive after the dialog opened (first run without cache); fill the
  // required pickers then, without touching anything the user already typed.
  // Functional updates are essential here: when an edit is seeded the seeding
  // effect queues the existing account ids first, and a closure-based `if (!accountId)`
  // would still see the stale empty value and overwrite the card/bank with cash.
  useEffect(() => {
    if (!open) return
    setAccountId((current) => current || activeAccounts[0]?.id || '')
  }, [open, activeAccounts])

  useEffect(() => {
    if (!open || type !== 'transfer') return
    setToAccountId((current) => {
      if (current && current !== accountId) return current
      return activeAccounts.find((account) => account.id !== accountId)?.id ?? ''
    })
  }, [open, type, accountId, activeAccounts])

  const captureLocation = (notifySuccess = true) => {
    if (!('geolocation' in navigator)) {
      const message = 'เบราว์เซอร์ของคุณไม่รองรับการระบุตำแหน่ง'
      setLocationError(message)
      if (notifySuccess) toast.error(message)
      return
    }
    setLocationError('')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude)
        setLongitude(position.coords.longitude)
        setLocating(false)
        setLocationError('')
        if (notifySuccess) toast.success('บันทึกตำแหน่งปัจจุบันแล้ว')
      },
      (error) => {
        setLocating(false)
        const message =
          error.code === error.PERMISSION_DENIED
            ? 'ไม่ได้รับอนุญาตให้เข้าถึงตำแหน่ง กรุณาอนุญาตในเบราว์เซอร์'
            : error.code === error.TIMEOUT
              ? 'ค้นหาตำแหน่งหมดเวลา กรุณาลองอีกครั้ง'
              : 'ไม่สามารถระบุตำแหน่งปัจจุบันได้'
        setLocationError(message)
        if (notifySuccess) toast.error(message)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    )
  }

  // Immediately fetch the current location whenever the "record transaction" dialog opens for a new entry
  useEffect(() => {
    if (!open || initial || copyMode) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (cancelled) return
      if (!('geolocation' in navigator)) {
        setLocationError('เบราว์เซอร์ของคุณไม่รองรับการระบุตำแหน่ง')
        return
      }
      setLocationError('')
      setLocating(true)
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (cancelled) return
          setLatitude(position.coords.latitude)
          setLongitude(position.coords.longitude)
          setLocating(false)
          setLocationError('')
        },
        (error) => {
          if (cancelled) return
          setLocating(false)
          setLocationError(
            error.code === error.PERMISSION_DENIED
              ? 'ไม่ได้รับอนุญาตให้เข้าถึงตำแหน่ง กรุณาอนุญาตในเบราว์เซอร์'
              : error.code === error.TIMEOUT
                ? 'ค้นหาตำแหน่งหมดเวลา กรุณาลองอีกครั้ง'
                : 'ไม่สามารถระบุตำแหน่งปัจจุบันได้'
          )
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      )
    }, 50)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, initial, copyMode])

  const splitTotal = splits.reduce((sum, split) => sum + (Number(split.amount) || 0), 0)
  const numericAmount = Number(amount) || 0
  const splitRemaining = numericAmount - splitTotal
  const splitBalanced = Math.abs(splitRemaining) <= 0.01

  const budgetInfo = useMemo(() => {
    if (!categoryId || type !== 'expense') return null
    const status = budgetStatuses(data).find((item) => item.budget.categoryId === categoryId)
    if (!status) return null
    return { ...status, after: status.spent + numericAmount }
  }, [categoryId, type, data, numericAmount])

  const effectiveSplits = splits.filter((split) => split.amount > 0)

  const valid = (() => {
    if (!(numericAmount > 0)) return false
    if (!accountId) return false
    if (type === 'transfer') return Boolean(toAccountId) && toAccountId !== accountId
    if (splitEnabled && type === 'expense') {
      if (effectiveSplits.length === 0) return false
      if (effectiveSplits.some((split) => !split.categoryId)) return false
      return Math.abs(splitTotal - numericAmount) <= 0.01
    }
    if (!categoryId) return false
    return true
  })()

  useEffect(() => {
    if (valid) setFormError('')
  }, [valid])

  const addCategoryInline = async (name: string): Promise<MasterOption | null> => {
    const created = await quickCreateCategory(name, type === 'income' ? 'income' : 'expense')
    if (!created) return null
    return { id: created.id, name: created.name, image: created.image, icon: created.icon, color: created.color }
  }

  const addPayeeInline = async (name: string): Promise<MasterOption | null> => {
    const created = await quickCreatePayee(name)
    if (!created) return null
    return { id: created.id, name: created.name, image: created.image }
  }

  const addTagInline = async (name: string): Promise<MasterOption | null> => {
    const created = await quickCreateTag(name)
    if (!created) return null
    return { id: created.id, name: created.name, image: created.image }
  }

  const handleFilesPicked = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return
    const picked = Array.from(files)
    const encoded: string[] = []
    for (const file of picked) {
      if (file.type.startsWith('image/')) {
        encoded.push(await compress(file))
      } else {
        if (file.size > 4 * 1024 * 1024) {
          toast.error(`ไฟล์ "${file.name}" ใหญ่เกิน 4MB`)
          continue
        }
        encoded.push(await readAsDataUrl(file))
      }
    }
    if (encoded.length > 0) setImages((prev) => [...prev, ...encoded])
    if (fileRef.current) fileRef.current.value = ''
  }

  const submit = (keepOpen = false) => {
    if (!valid) {
      setFormError('ตรวจสอบจำนวนเงิน หมวดหมู่ และบัญชี')
      shakeAmount()
      toast.error('กรอกข้อมูลไม่ครบ', { description: 'ตรวจสอบจำนวนเงิน หมวดหมู่ และบัญชี' })
      return
    }
    if (formError) setFormError('')

    const usingSplit = splitEnabled && type === 'expense'
    const payload = {
      date,
      type,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      // Split transactions must not carry a single category (it would be shown as the category)
      categoryId: type === 'transfer' || usingSplit ? undefined : categoryId,
      payeeId: payeeId || undefined,
      tagIds,
      amount: numericAmount,
      note:
        note.trim() ||
        (type === 'transfer'
          ? 'โอนเงิน'
          : usingSplit
            ? 'รายจ่ายแยกหมวดหมู่'
            : categories.find((item) => item.id === categoryId)?.name ?? ''),
      image: images[0],
      images: images.length > 0 ? images : undefined,
      latitude,
      longitude,
      placeName: placeName.trim() || undefined,
      noteHtml: noteHtml || undefined,
      // Preserve existing card paid-state on edit; new rows are unpaid by default (blank cell)
      isPaid: isEdit && initial ? initial.isPaid : false,
      splits: usingSplit
        ? effectiveSplits.map((split) => ({ categoryId: split.categoryId, amount: split.amount }))
        : undefined,
    }

    if (isEdit && initial) {
      updateTransaction(initial.id, {
        ...payload,
        updateAllInstallments: Boolean(initial.installmentParentId) && updateAll,
      })
    } else {
      addTransaction({
        ...payload,
        installmentMonths: installment && type === 'expense' ? Math.max(2, Number(months) || 2) : undefined,
      })
    }
    if (keepOpen) {
      // Rapid entry: keep type/account/date, clear the per-transaction fields.
      setAmount('')
      setNote('')
      setCategoryId('')
      setPayeeId('')
      setTagIds([])
      setImages([])
      setSplits([])
      setSplitEnabled(false)
      setInstallment(false)
      setDetailsOpen(true)
      setLatitude(undefined)
      setLongitude(undefined)
      setLocationError('')
      return
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[92vh] max-w-xl flex-col gap-0 overflow-hidden p-0 sm:p-0"
        onDragOver={(event) => {
          if (!Array.from(event.dataTransfer.types).includes('Files')) return
          event.preventDefault()
          if (!dragActive) setDragActive(true)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
          setDragActive(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDragActive(false)
          void handleFilesPicked(event.dataTransfer.files)
        }}
        onPaste={(event) => {
          const files = Array.from(event.clipboardData?.files ?? [])
          if (files.length === 0) return
          event.preventDefault()
          void handleFilesPicked(files)
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
        <DialogHeader>
          <DialogTitle>{copyMode ? 'เพิ่มรายการ (คัดลอก)' : isEdit ? 'แก้ไขรายการ' : 'เพิ่มรายการใหม่'}</DialogTitle>
          <DialogDescription>
            {isEdit && initial?.installmentParentId
              ? `รายการผ่อนชำระงวด ${initial.installmentNo}/${initial.installmentTotal}`
              : copyMode
                ? 'สร้างรายการใหม่จากรายการเดิม (วันที่วันนี้)'
                : 'บันทึกรายรับ รายจ่าย หรือการโอนเงิน'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Type */}
          <div className="grid grid-cols-3 gap-1 rounded-full bg-ios-bg-secondary p-1 dark:bg-gray-900">
            {(Object.keys(TYPE_LABELS) as TxType[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setType(value)
                  setCategoryId('')
                  setSplitEnabled(false)
                  setSplits([])
                }}
                className={cn(
                  'rounded-full py-2 text-sm font-semibold transition-colors',
                  type === value
                    ? value === 'income'
                      ? 'bg-ios-green text-white'
                      : value === 'expense'
                        ? 'bg-ios-red text-white'
                        : 'bg-ios-blue text-white'
                    : 'text-ios-label-secondary'
                )}
              >
                {TYPE_LABELS[value]}
              </button>
            ))}
          </div>

          {/* Amount + quick amounts (installment lives here, near the amount) */}
          <div ref={amountBoxRef} className="rounded-ios border border-ios-gray-5 bg-ios-card px-3 pb-3 pt-2 dark:border-gray-800">
            <p className="text-center text-[10px] font-medium uppercase tracking-wide text-ios-label-tertiary">
              จำนวนเงิน ({currencySymbol(preferences.currency)})
            </p>
            <NumberInput
              value={amount}
              onValueChange={setAmount}
              decimals={2}
              placeholder="0.00"
              className="h-auto w-full border-0 bg-transparent px-0 py-0 text-center text-3xl font-bold text-ios-label-primary shadow-none outline-none ring-0 placeholder:text-ios-gray-3 focus-visible:ring-0 focus-visible:ring-offset-0 sm:text-4xl"
              aria-label="จำนวนเงิน"
            />
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
              {[1, 5, 10, 100].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAmount(String(Math.round(((Number(amount) || 0) + value) * 100) / 100))}
                  className="rounded-full bg-ios-bg-secondary px-2.5 py-1 text-[11px] font-semibold text-ios-label-secondary transition-colors hover:bg-ios-blue/10 hover:text-ios-blue dark:bg-gray-900"
                >
                  +{value}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAmount('')}
                className="rounded-full bg-ios-red/10 px-2.5 py-1 text-[11px] font-semibold text-ios-red"
              >
                ล้าง
              </button>
            </div>

            {type === 'expense' && !initial && (
              <div className="mt-3 border-t border-ios-gray-5 pt-2.5 dark:border-gray-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-ios-label-primary">
                    <Switch checked={installment} onCheckedChange={setInstallment} />
                    ผ่อนชำระ
                  </label>
                  {installment && (
                    <span className="text-[11px] text-ios-label-tertiary">
                      {Math.max(2, Number(months) || 2)} งวด • งวดละ{' '}
                      {formatMoney(numericAmount / Math.max(2, Number(months) || 2), preferences, { decimals: 2 })}
                    </span>
                  )}
                </div>
                {installment && (
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="number"
                      min="2"
                      value={months}
                      onChange={(event) => setMonths(event.target.value)}
                      className="h-8 w-20"
                    />
                    <span className="text-[11px] text-ios-label-tertiary">จำนวนงวด (ขั้นต่ำ 2)</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {formError && (
            <p
              role="alert"
              className="form-error-slide -mt-2 rounded-ios bg-ios-red/10 px-3 py-2 text-xs font-medium text-ios-red"
            >
              {formError}
            </p>
          )}

          <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-ios-label-tertiary">
            ข้อมูลหลัก
          </p>
          <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
            <FormRow icon={<Wallet className="h-3.5 w-3.5" />} label={type === 'transfer' ? 'จากบัญชี' : 'บัญชี'}>
              <Select value={accountId || undefined} onValueChange={setAccountId}>
                <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                  <SelectValue placeholder="เลือกบัญชี" />
                </SelectTrigger>
                <SelectContent>
                  {activeAccounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      <span className="flex items-center gap-2">
                        <EntityAvatar
                          image={account.image}
                          fallback="💳"
                          color="#007aff"
                          size="xs"
                          shape="rounded"
                        />
                        {account.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormRow>

            {type === 'transfer' && (
              <FormRow icon={<ArrowLeftRight className="h-3.5 w-3.5" />} label="ไปยังบัญชี">
                <Select value={toAccountId || undefined} onValueChange={setToAccountId}>
                  <SelectTrigger className="h-9 border-0 bg-transparent px-0 text-sm shadow-none focus:ring-0">
                    <SelectValue placeholder="ปลายทาง" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeAccounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        <span className="flex items-center gap-2">
                          <EntityAvatar
                            image={account.image}
                            fallback="💳"
                            color="#007aff"
                            size="xs"
                            shape="rounded"
                          />
                          {account.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormRow>
            )}

            <FormRow icon={<CalendarRange className="h-3.5 w-3.5" />} label="วันที่">
              <DateInput
                type="datetime-local"
                value={date}
                onChange={setDate}
                className="ml-auto h-9 border-0 bg-transparent px-0 text-right text-sm shadow-none [&>svg]:hidden"
              />
            </FormRow>

          {type !== 'transfer' && (
            <>
              <FormRow
                icon={<Tag className="h-3.5 w-3.5" />}
                label="หมวดหมู่"
                action={
                  type === 'expense' && !splitEnabled ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSplitEnabled(true)
                        if (splits.length === 0) {
                          setSplits([
                            { categoryId: categoryId || '', amount: numericAmount },
                            { categoryId: '', amount: 0 },
                          ])
                        }
                      }}
                      className="shrink-0 text-xs font-medium text-ios-blue"
                    >
                      แยกหมวดหมู่
                    </button>
                  ) : splitEnabled ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (!categoryId) {
                          const first = splits.find((split) => split.categoryId)
                          if (first) setCategoryId(first.categoryId)
                        }
                        setSplitEnabled(false)
                        setSplits([])
                      }}
                      className="shrink-0 text-xs font-medium text-ios-red"
                    >
                      ยกเลิกการแยก
                    </button>
                  ) : null
                }
              >
                {!splitEnabled ? (
                  <SearchableMasterCombobox
                    className="h-9 border-0 bg-transparent px-0 shadow-none focus:ring-0"
                    value={categoryId}
                    onChange={setCategoryId}
                    options={categorySelectOptions}
                    placeholder="เลือกหมวดหมู่"
                    searchPlaceholder="ค้นหาหมวดหมู่…"
                    onAdd={addCategoryInline}
                    addLabel="เพิ่มหมวดหมู่"
                    renderOption={(option) => {
                      const category = categories.find((item) => item.id === option.id)
                      return (
                        <span className="flex items-center gap-2">
                          <CategoryAvatar category={category} size="xs" />
                          {option.name}
                        </span>
                      )
                    }}
                    renderSelected={(option) => {
                      const category = categories.find((item) => item.id === option.id)
                      return (
                        <span className="flex items-center gap-2 truncate">
                          <CategoryAvatar category={category} size="xs" />
                          {option.name}
                        </span>
                      )
                    }}
                  />
                ) : (
                  <span className="text-sm text-ios-label-secondary">แยก {splits.length} หมวด</span>
                )}
              </FormRow>

              {splitEnabled && (
                <div className="space-y-2 border-t border-ios-gray-5 px-3 py-3 dark:border-gray-800">
                    {splits.map((split, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <SearchableMasterCombobox
                          className="flex-1"
                          value={split.categoryId}
                          onChange={(value) =>
                            setSplits((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, categoryId: value } : item
                              )
                            )
                          }
                          options={categorySelectOptions}
                          placeholder="หมวดหมู่"
                          searchPlaceholder="ค้นหาหมวดหมู่…"
                          onAdd={addCategoryInline}
                          addLabel="เพิ่มหมวดหมู่"
                          renderOption={(option) => {
                            const category = categories.find((item) => item.id === option.id)
                            return (
                              <span className="flex items-center gap-2">
                                <CategoryAvatar category={category} size="xs" />
                                {option.name}
                              </span>
                            )
                          }}
                          renderSelected={(option) => {
                            const category = categories.find((item) => item.id === option.id)
                            return (
                              <span className="flex items-center gap-2 truncate">
                                <CategoryAvatar category={category} size="xs" />
                                {option.name}
                              </span>
                            )
                          }}
                        />
                        <NumberInput
                          className="w-28"
                          value={split.amount || ''}
                          onValueChange={(value) =>
                            setSplits((prev) =>
                              prev.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, amount: Number(value) || 0 } : item
                              )
                            )
                          }
                          placeholder="0"
                          decimals={2}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-ios-red"
                          onClick={() => setSplits((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
                          aria-label="ลบแถว"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs font-medium text-ios-blue"
                        onClick={() => setSplits((prev) => [...prev, { categoryId: '', amount: 0 }])}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        เพิ่มหมวด
                      </button>
                      <div className="text-right">
                        <span
                          className={cn(
                            'text-xs font-medium',
                            splitBalanced && numericAmount > 0 ? 'text-ios-green' : 'text-ios-red'
                          )}
                        >
                          รวม {formatMoney(splitTotal, preferences)} / {formatMoney(numericAmount, preferences)}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block text-[11px] font-medium',
                            numericAmount <= 0
                              ? 'text-ios-label-tertiary'
                              : splitBalanced
                                ? 'text-ios-green'
                                : splitRemaining > 0
                                  ? 'text-ios-orange'
                                  : 'text-ios-red'
                          )}
                        >
                          {numericAmount <= 0
                            ? 'กรอกจำนวนเงินรวมก่อน'
                            : splitBalanced
                              ? 'ครบพอดี'
                              : splitRemaining > 0
                                ? `ยังต้องกรอกอีก ${formatMoney(splitRemaining, preferences)}`
                                : `เกินไป ${formatMoney(-splitRemaining, preferences)}`}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

              {budgetInfo && (
                <div
                  className={cn(
                    'border-t border-ios-gray-5 px-3 py-2 text-[11px] dark:border-gray-800',
                    budgetInfo.after > budgetInfo.budget.amount ? 'text-ios-red' : 'text-ios-green'
                  )}
                >
                  งบ {budgetInfo.category?.name}: ใช้ {formatMoney(budgetInfo.spent, preferences)} /{' '}
                  {formatMoney(budgetInfo.budget.amount, preferences)} • หลังบันทึกจะเหลือ{' '}
                  {formatMoney(budgetInfo.budget.amount - budgetInfo.after, preferences)}
                </div>
              )}

              <FormRow icon={<Store className="h-3.5 w-3.5" />} label="ผู้รับ/จ่าย">
                <SearchableMasterCombobox
                  className="h-9 border-0 bg-transparent px-0 shadow-none focus:ring-0"
                  value={payeeId}
                  onChange={setPayeeId}
                  options={payeeSelectOptions}
                  placeholder="ไม่ระบุ"
                  clearable
                  clearLabel="ไม่ระบุ"
                  searchPlaceholder="ค้นหาผู้รับ/จ่าย…"
                  onAdd={addPayeeInline}
                  addLabel="เพิ่มผู้รับ/จ่าย"
                  renderOption={(option) => (
                    <span className="flex items-center gap-2">
                      <EntityAvatar image={option.image} fallback="🏪" size="xs" />
                      {option.name}
                    </span>
                  )}
                  renderSelected={(option) => (
                    <span className="flex items-center gap-2 truncate">
                      <EntityAvatar image={option.image} fallback="🏪" size="xs" />
                      {option.name}
                    </span>
                  )}
                />
              </FormRow>

              <FormRow icon={<Tags className="h-3.5 w-3.5" />} label="แท็ก">
                <SearchableTagMultiCombobox
                  className="h-9 border-0 bg-transparent px-0 shadow-none focus:ring-0"
                  value={tagIds}
                  onChange={setTagIds}
                  options={tagSelectOptions}
                  onAdd={addTagInline}
                  placeholder="ไม่ระบุ"
                />
              </FormRow>
            </>
          )}
          </div>

          <div className="overflow-hidden rounded-ios border border-ios-gray-5 bg-ios-card dark:border-gray-800">
            <button
              type="button"
              onClick={() => setDetailsOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
              aria-expanded={detailsOpen}
            >
              <span className="text-xs font-semibold text-ios-label-primary">รายละเอียดเพิ่มเติม</span>
              <span className="flex items-center gap-2 text-[11px] text-ios-label-tertiary">
                {images.length > 0 && (
                  <span className="rounded-full bg-ios-blue/10 px-2 py-0.5 font-medium text-ios-blue">
                    {images.length} ไฟล์
                  </span>
                )}
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform', detailsOpen && 'rotate-180')}
                />
              </span>
            </button>

            {detailsOpen && (
              <div className="space-y-3 border-t border-ios-gray-5 px-3 py-3 dark:border-gray-800">
          <div className="space-y-2">
            <Label htmlFor="tx-note">บันทึก</Label>
            <RichNoteEditor
              id="tx-note"
              html={noteHtml}
              onChange={(html, text) => {
                setNoteHtml(html)
                setNote(text)
              }}
              placeholder="รายละเอียด"
            />
          </div>

          {/* Attachments (multiple, drag & drop) */}
          <div
            className={cn(
              'space-y-2 rounded-xl border-2 border-dashed p-2 transition-colors',
              dragActive
                ? 'border-ios-blue bg-ios-blue/5'
                : 'border-ios-gray-5/80 dark:border-gray-800'
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf"
                multiple
                className="hidden"
                onChange={(event) => void handleFilesPicked(event.target.files)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                แนบไฟล์ / รูปภาพ{images.length > 0 ? ` (${images.length})` : ''}
              </Button>
              <span className="text-[11px] text-ios-label-tertiary">
                {dragActive ? 'วางไฟล์เพื่อแนบได้เลย' : 'แนบได้หลายไฟล์ • ลากไฟล์มาวางได้'}
              </span>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {images.map((attachment, index) => {
                  const imageItems = images
                    .map((url, itemIndex) => ({ url, itemIndex }))
                    .filter((item) => isImageAttachmentUrl(item.url))
                  const previewIndex = imageItems.findIndex((item) => item.itemIndex === index)
                  return (
                  <div key={`${index}-${attachment.slice(0, 24)}`} className="relative">
                    <AttachmentThumb
                      url={attachment}
                      alt={`แนบ ${index + 1}`}
                      clickable={false}
                      fallbackLabel="ไฟล์แนบ"
                      fallbackClassName="h-20 w-full flex-col justify-center gap-1 rounded-xl text-[10px] text-ios-label-secondary ring-1 ring-black/5"
                      iconClassName="h-5 w-5 text-ios-red"
                      imageClassName="h-20 w-full rounded-xl object-cover ring-1 ring-black/5 transition hover:opacity-90"
                      onPreview={
                        previewIndex >= 0
                          ? () =>
                              openLightbox(
                                imageItems.map((item) => item.url),
                                previewIndex,
                                imageItems.map((item) => `รูปที่ ${item.itemIndex + 1}`)
                              )
                          : undefined
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
                      className="absolute -right-2 -top-2 rounded-full bg-ios-red p-1.5 text-white shadow-md"
                      aria-label={`ลบไฟล์แนบ ${index + 1}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Location */}
          <div className="space-y-2 border-t border-ios-gray-5 pt-3 dark:border-gray-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <Label className="block">ตำแหน่งที่ตั้ง</Label>
                <p className="mt-0.5 truncate text-[11px] text-ios-label-secondary">
                  {placeName ? `📍 ${placeName}` : 'ยังไม่ระบุสถานที่'}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-ios-label-tertiary">
                  {latitude !== undefined && longitude !== undefined
                    ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
                    : locating
                      ? 'กำลังอัปเดตตำแหน่งปัจจุบัน…'
                      : 'ยังไม่ได้บันทึกตำแหน่ง'}
                </p>
                {locationError && (
                  <p className="mt-0.5 text-[11px] text-ios-orange">{locationError}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {latitude !== undefined && longitude !== undefined && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-ios-red"
                    onClick={() => {
                      setLatitude(undefined)
                      setLongitude(undefined)
                    }}
                  >
                    ล้าง
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  disabled={locating}
                  onClick={() => captureLocation(true)}
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5" />
                  )}
                  {locating
                    ? 'กำลังค้นหา…'
                    : latitude !== undefined && longitude !== undefined
                      ? 'อัปเดตตำแหน่ง'
                      : 'บันทึกตำแหน่งปัจจุบัน'}
                </Button>
              </div>
            </div>
            {latitude !== undefined && longitude !== undefined && (
              <LocationMap latitude={latitude} longitude={longitude} height={140} />
            )}

            <div className="flex items-start gap-2">
              <Select
                value={selectPlaceValue}
                onValueChange={(value) => {
                  setPlaceTouched(true)
                  if (value === '__custom') {
                    setCustomPlace(true)
                    if (placeNames.includes(placeName)) setPlaceName('')
                    return
                  }
                  setCustomPlace(false)
                  setPlaceName(value)
                }}
              >
                <SelectTrigger className="h-9 flex-1" aria-label="สถานที่">
                  <SelectValue placeholder="เลือกสถานที่" />
                </SelectTrigger>
                <SelectContent>
                  {mergedSuggestions.map((item) => (
                    <SelectItem key={item.id} value={item.name} textValue={item.name}>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{item.name}</span>
                        {item.distance !== undefined && (
                          <span className="shrink-0 text-[10px] text-ios-label-tertiary">
                            · {formatDistance(item.distance)}
                          </span>
                        )}
                      </span>
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom">อื่น ๆ (พิมพ์เอง)</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 shrink-0 px-2"
                disabled={!placeName.trim()}
                title="บันทึกเป็นสถานที่โปรด"
                aria-label="บันทึกเป็นสถานที่โปรด"
                onClick={() => {
                  updatePreferences({
                    favoritePlaces: rememberFavoritePlace(preferences.favoritePlaces, {
                      name: placeName,
                      latitude,
                      longitude,
                    }),
                  })
                  toast.success('บันทึกเป็นสถานที่โปรดแล้ว', { description: placeName })
                }}
              >
                ★
              </Button>
            </div>

            {selectPlaceValue === '__custom' && (
              <Input
                value={placeName}
                onChange={(event) => {
                  setPlaceTouched(true)
                  // Stay in custom mode: otherwise the typed value becomes an option
                  // and the select switches to it, unmounting this field.
                  setCustomPlace(true)
                  setPlaceName(event.target.value)
                }}
                placeholder="ชื่อสถานที่ เช่น โลตัส รามอินทรา"
                maxLength={120}
              />
            )}

            {latitude !== undefined && longitude !== undefined && (
              <p className="text-[10px] leading-snug text-ios-label-tertiary">
                {nearbyLoading
                  ? 'กำลังค้นหาสถานที่ใกล้เคียง…'
                  : nearbyPlaces.length > 0
                    ? `พบสถานที่ใกล้เคียง ${nearbyPlaces.length} แห่ง (ใกล้สุด ${formatDistance(nearbyPlaces[0].distance ?? 0)})`
                    : 'ไม่พบสถานที่ใกล้เคียงจาก Google — เลือกจากรายการหรือพิมพ์ชื่อเอง'}
              </p>
            )}
          </div>

          {initial?.installmentParentId && (
            <label className="flex items-start gap-2 rounded-ios border border-ios-blue/30 bg-ios-blue/5 p-3 text-sm">
              <Checkbox checked={updateAll} onCheckedChange={(value) => setUpdateAll(Boolean(value))} className="mt-0.5" />
              <span>
                อัปเดตข้อมูลไปยังทุกงวดในชุดนี้
                <span className="block text-xs text-ios-label-tertiary">
                  ปิดไว้เมื่อต้องการแก้เฉพาะงวดนี้ (เช่น ปรับเศษทศนิยม)
                </span>
              </span>
            </label>
          )}
              </div>
            )}
          </div>
        </div>
        </div>

        <DialogFooter className="gap-0 border-t border-ios-gray-5 bg-background/95 px-3 py-3 backdrop-blur sm:px-6">
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-ios-label-tertiary">
              ยอดรวม{' '}
              <span className="text-sm font-semibold text-ios-label-primary">
                {formatMoney(numericAmount, preferences)}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => onOpenChange(false)}>
                ยกเลิก
              </Button>
              {!isEdit && (
                <Button
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  onClick={() => submit(true)}
                >
                  บันทึก & เพิ่มใหม่
                </Button>
              )}
              <Button className="flex-1 sm:flex-none" onClick={() => submit(false)}>
                {initial ? 'บันทึกการแก้ไข' : 'บันทึกรายการ'}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
