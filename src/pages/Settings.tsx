import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { accountBalance } from '@/lib/analytics'
import { backend, parseBackgroundUrls } from '@/lib/backend'
import type { BackgroundImage } from '@/lib/types'
import { useTheme } from '@/providers/ThemeProvider'
import { FONT_CHOICES } from '@/lib/fonts'
import {
  VISUAL_THEMES,
  VISUAL_THEME_GROUPS,
  visualThemeBackground,
  visualThemeGroup,
} from '@/lib/themes'
import { APP_VERSION, APP_VERSION_DATE } from '@/lib/version'
import { CHANGELOG_HIGHLIGHTS } from '@/lib/changelog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatMoney, todayISO } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Bell,
  Database,
  Download,
  Info,
  ImagePlus,
  Moon,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Sun,
  Trash2,
  User,
} from 'lucide-react'

const NOTIFICATIONS = [
  { key: 'cardDue', title: 'แจ้งเตือนการชำระบัตรเครดิต', desc: 'แสดงยอดค้างชำระในกระดิ่งแจ้งเตือน' },
  { key: 'budget', title: 'แจ้งเตือนงบประมาณเกินกำหนด', desc: 'แสดงหมวดที่ใช้เกินงบในกระดิ่งแจ้งเตือน' },
]

/** Resize an uploaded photo before storing it as the app background. */
async function fileToBackgroundDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  return new Promise<string>((resolve) => {
    const image = new Image()
    image.onload = () => {
      const maxSide = 1920
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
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

/** Center-crop to a 256px square so the avatar stays small in localStorage. */
async function fileToAvatarDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  return new Promise<string>((resolve) => {
    const image = new Image()
    image.onload = () => {
      const size = 256
      const scale = Math.max(size / image.width, size / image.height)
      const width = image.width * scale
      const height = image.height * scale
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.86))
    }
    image.onerror = () => resolve(dataUrl)
    image.src = dataUrl
  })
}

const FAVORITE_THEMES_KEY = 'myfin_favorite_themes'
const DEMO_BACKGROUND_HISTORY_KEY = 'myfin_background_history_demo'

function readDemoBackgroundHistory(): BackgroundImage[] {
  if (typeof window === 'undefined') return []
  try {
    return parseBackgroundUrls(window.localStorage.getItem(DEMO_BACKGROUND_HISTORY_KEY))
  } catch {
    return []
  }
}

function writeDemoBackgroundHistory(list: BackgroundImage[]) {
  try {
    window.localStorage.setItem(DEMO_BACKGROUND_HISTORY_KEY, JSON.stringify(list))
  } catch {
    /* storage full: keep in memory for this session */
  }
}

function LiveThemePreview() {
  return (
    <div className="mt-2 grid gap-3 rounded-ios border border-ios-gray-5 bg-ios-bg-secondary p-3 sm:grid-cols-[1.25fr_1fr] dark:border-gray-800 dark:bg-gray-900">
      <div
        className="hero-surface relative overflow-hidden rounded-ios-xl p-3 text-white shadow-ios-lg"
        style={{
          backgroundImage:
            'linear-gradient(135deg, var(--color-ios-blue) 0%, color-mix(in srgb, var(--color-ios-blue) 62%, #111827) 58%, color-mix(in srgb, var(--color-ios-blue) 30%, #111827) 100%)',
        }}
      >
        <p className="text-[10px] text-white/70">ยอดเงินคงเหลือ</p>
        <p className="hero-amount mt-0.5 text-xl font-bold tracking-tight">฿527,550.94</p>
        <div className="mt-2 flex items-center gap-1.5">
          <span className="hero-action-primary rounded-full px-3 py-1 text-[10px] font-semibold">
            เพิ่มรายการ
          </span>
          <span className="hero-action-secondary rounded-full px-3 py-1 text-[10px] font-semibold">
            ดูรายการ
          </span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
          {[
            ['รายรับ', '฿85,500'],
            ['รายจ่าย', '฿46,046'],
            ['ออม', '46%'],
          ].map(([label, value]) => (
            <div key={label} className="hero-stat px-1.5 py-1">
              <p className="text-[8px] text-white/70">{label}</p>
              <p className="truncate text-[11px] font-semibold">{value}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="ios-card p-2.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-ios-label-tertiary">งบประมาณ</span>
            <span className="font-semibold text-ios-label-primary">46%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ios-gray-5">
            <div className="h-full w-[46%] rounded-full bg-ios-blue" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="ios-card flex flex-col items-center justify-center gap-1 p-2.5">
            <span className="text-[9px] text-ios-label-tertiary">ปุ่มหลัก</span>
            <span className="w-full rounded-lg bg-ios-blue py-1 text-center text-[10px] font-semibold text-primary-foreground">
              บันทึก
            </span>
          </div>
          <div className="ios-card flex flex-col items-center justify-center gap-1 p-2.5">
            <span className="text-[9px] text-ios-label-tertiary">ชิป</span>
            <span className="flex gap-1">
              <span className="h-2 w-2 rounded-full bg-ios-green" />
              <span className="h-2 w-2 rounded-full bg-ios-red" />
              <span className="h-2 w-2 rounded-full bg-ios-blue" />
            </span>
            <span className="rounded-full bg-ios-bg-secondary px-2 py-0.5 text-[9px] text-ios-label-secondary">
              เงินสด
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Settings() {
  const data = useData()
  const { preferences, transactions, accounts, updatePreferences, toggleNotification, resetData, isLive } = data
  const {
    theme,
    setTheme,
    visualTheme,
    setVisualTheme,
    fontId,
    setFontFamily,
    customBackground,
    setCustomBackground,
    clearCustomBackground,
    ambientEffects,
    setAmbientEffects,
    accentColor,
    setAccentColor,
    recentThemes,
  } = useTheme()

  const [favoriteThemes, setFavoriteThemes] = useState<string[]>(() => {
    if (typeof window === 'undefined') return []
    try {
      const raw = JSON.parse(localStorage.getItem(FAVORITE_THEMES_KEY) ?? '[]')
      return Array.isArray(raw)
        ? raw.filter((id) => VISUAL_THEMES.some((item) => item.id === id))
        : []
    } catch {
      return []
    }
  })

  const toggleFavoriteTheme = (id: string) => {
    setFavoriteThemes((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      try {
        localStorage.setItem(FAVORITE_THEMES_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const renderThemeCard = (item: (typeof VISUAL_THEMES)[number]) => {
    const active = visualTheme === item.id
    const favorite = favoriteThemes.includes(item.id)
    return (
      <div key={item.id} className="group relative min-w-0">
        <button
          type="button"
          aria-pressed={active}
          onClick={() => setVisualTheme(item.id)}
          className={cn(
            'relative w-full overflow-hidden rounded-ios border-2 text-left transition-[border-color,box-shadow,transform] duration-200 [transition-timing-function:var(--ease-out)]',
            active
              ? 'border-ios-blue shadow-ios-lg'
              : 'border-transparent hover:border-ios-gray-4'
          )}
        >
          <span
            className="block h-20 w-full bg-cover bg-center"
            style={{ backgroundImage: visualThemeBackground(item) }}
          />
          <span className="flex items-center justify-between gap-1 bg-ios-card px-2 py-1.5">
            <span className="truncate text-xs font-medium text-ios-label-primary">{item.name}</span>
            {item.dark && (
              <span className="rounded-full bg-ios-label-primary/10 px-1.5 text-[9px] text-ios-label-tertiary">
                dark
              </span>
            )}
            {active && <span className="h-2 w-2 shrink-0 rounded-full bg-ios-blue" />}
          </span>
        </button>
        <button
          type="button"
          aria-label={favorite ? `ยกเลิกธีมโปรด ${item.name}` : `เพิ่ม ${item.name} เป็นธีมโปรด`}
          aria-pressed={favorite}
          onClick={(event) => {
            event.stopPropagation()
            toggleFavoriteTheme(item.id)
          }}
          className={cn(
            'absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-[opacity,transform] duration-150 active:scale-90',
            favorite ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          )}
        >
          <Star className={cn('h-3.5 w-3.5', favorite && 'fill-amber-300 text-amber-300')} />
        </button>
      </div>
    )
  }

  const [displayName, setDisplayName] = useState(preferences.displayName)
  const [email, setEmail] = useState(preferences.email)
  const [phone, setPhone] = useState(preferences.phone)
  const [savingsGoal, setSavingsGoal] = useState(String(preferences.savingsGoal))
  const [confirmReset, setConfirmReset] = useState(false)
  const [backgroundBusy, setBackgroundBusy] = useState(false)
  const [backgroundHistory, setBackgroundHistory] = useState<BackgroundImage[]>(() =>
    isLive ? preferences.customBackgroundUrls ?? [] : readDemoBackgroundHistory()
  )
  const [pendingDeleteBackground, setPendingDeleteBackground] = useState<BackgroundImage | null>(null)
  const backgroundFileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isLive && preferences.customBackgroundUrls) {
      setBackgroundHistory(preferences.customBackgroundUrls)
    }
  }, [isLive, preferences.customBackgroundUrls])
  const [avatarBusy, setAvatarBusy] = useState(false)
  const avatarFileRef = useRef<HTMLInputElement>(null)
  const [changelogOpen, setChangelogOpen] = useState(false)

  useEffect(() => {
    setDisplayName(preferences.displayName)
    setEmail(preferences.email)
    setPhone(preferences.phone)
    setSavingsGoal(String(preferences.savingsGoal))
  }, [preferences])

  const exportData = () => {
    const payload = { exportedAt: new Date().toISOString(), preferences, accounts, transactions }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `mywealth-backup-${todayISO()}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('สำรองข้อมูลแล้ว', { description: `${transactions.length} รายการ` })
  }

  /** Apply `newData` returned by saveSettings (active url + full history list). */
  const applyBackgroundNewData = (newData: unknown) => {
    if (!newData || typeof newData !== 'object') return
    const payload = newData as {
      custom_background_url?: string
      custom_background_urls?: unknown
    }
    if (payload.custom_background_urls !== undefined) {
      const list = parseBackgroundUrls(payload.custom_background_urls)
      setBackgroundHistory(list)
      if (!isLive) writeDemoBackgroundHistory(list)
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'custom_background_url')) {
      setCustomBackground(payload.custom_background_url || null)
    }
  }

  const handleBackgroundFile = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('กรุณาเลือกไฟล์รูปภาพ')
      return
    }
    setBackgroundBusy(true)
    try {
      const dataUrl = await fileToBackgroundDataUrl(file)
      const name = file.name || 'custom-background.jpg'
      setCustomBackground(dataUrl)

      if (isLive) {
        const res = await backend.saveCustomBackground(
          { base64: dataUrl, type: 'image/jpeg', name },
          visualTheme
        )
        const newData = res.newData as { custom_background_url?: string } | undefined
        if (res.success && newData?.custom_background_url) {
          applyBackgroundNewData(newData)
          toast.success('อัปโหลดรูปพื้นหลังแล้ว', {
            description: 'เก็บรูปไว้ใน Google Drive และเพิ่มเข้าในรายการรูปพื้นหลังแล้ว',
          })
        } else {
          toast.warning('ใช้รูปพื้นหลังในเครื่องนี้แล้ว', {
            description: res.message || 'แต่ยังซิงก์ขึ้น Google Drive ไม่สำเร็จ',
          })
        }
      } else {
        const entry: BackgroundImage = {
          url: dataUrl,
          name,
          uploadedAt: new Date().toISOString(),
        }
        const next = [entry, ...backgroundHistory.filter((item) => item.url !== entry.url)]
        setBackgroundHistory(next)
        writeDemoBackgroundHistory(next)
        toast.success('ตั้งรูปพื้นหลังแล้ว', { description: 'รูปจะถูกใช้แทนพื้นหลังของธีม' })
      }
    } catch {
      toast.error('อัปโหลดรูปพื้นหลังไม่สำเร็จ')
    } finally {
      setBackgroundBusy(false)
    }
  }

  const handleSelectBackground = async (entry: BackgroundImage) => {
    if (backgroundBusy || entry.url === customBackground) return
    setBackgroundBusy(true)
    try {
      if (isLive) {
        const res = await backend.selectCustomBackground(entry.url, visualTheme)
        if (res.success === false) {
          toast.error('เปลี่ยนรูปพื้นหลังไม่สำเร็จ', { description: res.message })
          return
        }
        applyBackgroundNewData(res.newData)
      } else {
        setCustomBackground(entry.url)
      }
      toast.success('เปลี่ยนรูปพื้นหลังแล้ว', {
        description: entry.name || 'ใช้รูปจากรายการที่เคยอัปโหลด',
      })
    } catch {
      toast.error('เปลี่ยนรูปพื้นหลังไม่สำเร็จ')
    } finally {
      setBackgroundBusy(false)
    }
  }

  const handleDeleteBackground = async (entry: BackgroundImage) => {
    setBackgroundBusy(true)
    try {
      if (isLive) {
        const res = await backend.deleteCustomBackground(entry.url, visualTheme)
        if (res.success === false) {
          toast.error('ลบรูปพื้นหลังไม่สำเร็จ', { description: res.message })
          return
        }
        applyBackgroundNewData(res.newData)
        if (customBackground === entry.url) clearCustomBackground()
        toast.success('ลบรูปพื้นหลังแล้ว', { description: 'นำออกจากรายการและย้ายไฟล์ใน Drive ลงถังขยะแล้ว' })
      } else {
        const next = backgroundHistory.filter((item) => item.url !== entry.url)
        setBackgroundHistory(next)
        writeDemoBackgroundHistory(next)
        if (customBackground === entry.url) clearCustomBackground()
        toast.success('ลบรูปพื้นหลังแล้ว')
      }
    } catch {
      toast.error('ลบรูปพื้นหลังไม่สำเร็จ')
    } finally {
      setBackgroundBusy(false)
      setPendingDeleteBackground(null)
    }
  }

  const handleAvatarFile = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('กรุณาเลือกไฟล์รูปภาพ')
      return
    }
    setAvatarBusy(true)
    try {
      const dataUrl = await fileToAvatarDataUrl(file)
      // Preferences are persisted to localStorage by the data store.
      updatePreferences({ avatar: dataUrl })
      toast.success('อัปเดตรูปโปรไฟล์แล้ว')
    } catch {
      toast.error('อัปโหลดรูปโปรไฟล์ไม่สำเร็จ')
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleClearBackground = async () => {
    if (!customBackground) return
    setBackgroundBusy(true)
    try {
      if (isLive) {
        const res = await backend.clearCustomBackground(visualTheme)
        if (res.success === false) {
          toast.error('ลบรูปพื้นหลังบนเซิร์ฟเวอร์ไม่สำเร็จ', { description: res.message })
          return
        }
        if (res.newData) applyBackgroundNewData(res.newData)
      }
      clearCustomBackground()
      toast.success('กลับไปใช้พื้นหลังของธีมแล้ว')
    } catch {
      toast.error('ลบรูปพื้นหลังไม่สำเร็จ')
    } finally {
      setBackgroundBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-5">
      <Tabs defaultValue="general" className="w-full">
        <TabsList className="grid grid-cols-4">
          <TabsTrigger value="general">ทั่วไป</TabsTrigger>
          <TabsTrigger value="appearance">หน้าตา</TabsTrigger>
          <TabsTrigger value="notifications">แจ้งเตือน</TabsTrigger>
          <TabsTrigger value="data">ข้อมูล</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-5 w-5 text-ios-blue" />
                โปรไฟล์ผู้ใช้
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex shrink-0 flex-col items-center gap-1.5">
                  <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-ios-blue/10 text-xl font-bold text-ios-blue">
                    {preferences.avatar ? (
                      <img src={preferences.avatar} alt="" className="h-full w-full object-cover" />
                    ) : (
                      displayName.slice(0, 2).toUpperCase() || 'MW'
                    )}
                  </span>
                  <input
                    ref={avatarFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void handleAvatarFile(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      disabled={avatarBusy}
                      onClick={() => avatarFileRef.current?.click()}
                    >
                      {avatarBusy ? 'กำลังบันทึก…' : preferences.avatar ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
                    </Button>
                    {preferences.avatar && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] text-ios-red"
                        onClick={() => updatePreferences({ avatar: undefined })}
                      >
                        ลบ
                      </Button>
                    )}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-ios-label-primary">{preferences.displayName}</p>
                  <p className="truncate text-sm text-ios-label-tertiary">{preferences.email}</p>
                  <p className="mt-1 text-xs text-ios-label-tertiary">
                    ยอดคงเหลือรวม{' '}
                    {formatMoney(
                      accounts
                        .filter((account) => account.type !== 'credit' && account.type !== 'investment')
                        .reduce((sum, account) => sum + accountBalance(data, account.id), 0),
                      preferences
                    )}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="settings-name">ชื่อแสดง</Label>
                  <Input
                    id="settings-name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-email">อีเมล</Label>
                  <Input
                    id="settings-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-phone">เบอร์โทรศัพท์</Label>
                  <Input
                    id="settings-phone"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-goal">เป้าหมายการออม (%)</Label>
                  <Input
                    id="settings-goal"
                    type="number"
                    min="0"
                    max="100"
                    value={savingsGoal}
                    onChange={(event) => setSavingsGoal(event.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>สกุลเงิน</Label>
                  <Select
                    value={preferences.currency}
                    onValueChange={(value) =>
                      updatePreferences({ currency: value as typeof preferences.currency })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="THB">THB - บาทไทย</SelectItem>
                      <SelectItem value="USD">USD - ดอลลาร์สหรัฐ</SelectItem>
                      <SelectItem value="EUR">EUR - ยูโร</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>รูปแบบวันที่</Label>
                  <Select
                    value={preferences.dateFormat}
                    onValueChange={(value) =>
                      updatePreferences({ dateFormat: value as typeof preferences.dateFormat })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DD/MM/YYYY">DD/MM/YYYY (15/12/2026)</SelectItem>
                      <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (12/15/2026)</SelectItem>
                      <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (2026-12-15)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button
                className="gap-2"
                onClick={() =>
                  updatePreferences({
                    displayName: displayName.trim() || preferences.displayName,
                    email: email.trim(),
                    phone: phone.trim(),
                    savingsGoal: Math.min(100, Math.max(0, Number(savingsGoal) || 0)),
                  })
                }
              >
                <Save className="h-4 w-4" />
                บันทึกการเปลี่ยนแปลง
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Palette className="h-5 w-5 text-ios-purple" />
                ธีม · สี · แบบอักษร
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>โหมดสี</Label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[
                    { value: 'light' as const, label: 'สว่าง', icon: Sun },
                    { value: 'dark' as const, label: 'มืด', icon: Moon },
                    { value: 'system' as const, label: 'ตามระบบ', icon: Monitor },
                  ].map((item) => {
                    const Icon = item.icon
                    return (
                      <Button
                        key={item.value}
                        variant={theme === item.value ? 'default' : 'outline'}
                        className="flex-col gap-1.5 py-4"
                        onClick={() => setTheme(item.value)}
                      >
                        <Icon className="h-5 w-5" />
                        {item.label}
                      </Button>
                    )
                  })}
                </div>
              </div>

              <Separator />

              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label>ตัวอย่างธีมปัจจุบัน</Label>
                  <span className="text-xs text-ios-label-tertiary">อัปเดตทันทีเมื่อเปลี่ยนธีม</span>
                </div>
                <LiveThemePreview />
              </div>

              <div className="rounded-ios border border-ios-gray-5 bg-ios-bg-secondary p-3 dark:border-gray-800 dark:bg-gray-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ios-label-primary">สีเน้น (Accent)</p>
                    <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                      ปรับสีหลักของธีมนี้ (ปุ่ม กราฟ ลิงก์) ได้เอง
                    </p>
                  </div>
                  {accentColor && (
                    <button
                      type="button"
                      onClick={() => setAccentColor(null)}
                      className="rounded-full px-2.5 py-1 text-[11px] font-medium text-ios-label-secondary transition-colors hover:bg-ios-bg-primary"
                    >
                      ค่าเริ่มต้น
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {['#007aff', '#34c759', '#af52de', '#ff375f', '#ff9f0a', '#00c7be'].map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={`ใช้สีเน้น ${color}`}
                      aria-pressed={accentColor === color}
                      onClick={() => setAccentColor(color)}
                      className={cn(
                        'h-8 w-8 rounded-full border-2 transition-transform active:scale-90',
                        accentColor === color
                          ? 'border-ios-label-primary scale-110'
                          : 'border-white/70 dark:border-gray-700'
                      )}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                  <label className="relative flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-ios-gray-5 bg-ios-card px-2.5 text-[11px] font-medium text-ios-label-secondary dark:border-gray-700">
                    <span
                      className="h-4 w-4 rounded-full border border-black/10"
                      style={{ backgroundColor: accentColor ?? 'var(--color-ios-blue)' }}
                    />
                    เลือกสีเอง
                    <input
                      type="color"
                      value={accentColor ?? '#007aff'}
                      onChange={(event) => setAccentColor(event.target.value)}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      aria-label="เลือกสีเน้นเอง"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-ios border border-ios-gray-5 bg-ios-bg-secondary p-3 dark:border-gray-800 dark:bg-gray-900">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-ios-label-primary">
                    <Sparkles className="h-4 w-4 text-ios-purple" />
                    เอฟเฟกต์เคลื่อนไหวตามธีม
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-ios-label-tertiary">
                    กลีบซากุระ ฟองทะเล เมฆ ใบไม้ ฝน Matrix และแสง Neon — เบา ๆ ด้านหลังแอป (ปิดเองเมื่อลดการเคลื่อนไหว)
                  </p>
                </div>
                <Switch
                  checked={ambientEffects}
                  onCheckedChange={setAmbientEffects}
                  aria-label="เอฟเฟกต์เคลื่อนไหวตามธีม"
                />
              </div>

              <Separator />

              <div>
                <div className="flex items-center justify-between">
                  <Label>ธีมสีสำเร็จรูป</Label>
                  <span className="text-xs text-ios-label-tertiary">
                    เปลี่ยนสีและเงาทั้งแอป
                  </span>
                </div>
                <div className="mt-2 space-y-3">
                  {recentThemes.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-medium text-ios-label-tertiary">
                        ใช้ล่าสุด
                      </p>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                        {VISUAL_THEMES.filter((item) => recentThemes.includes(item.id)).sort(
                          (a, b) => recentThemes.indexOf(a.id) - recentThemes.indexOf(b.id)
                        ).map(renderThemeCard)}
                      </div>
                    </div>
                  )}
                  {favoriteThemes.length > 0 && (
                    <div>
                      <p className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-ios-label-tertiary">
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                        ธีมโปรด
                      </p>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                        {VISUAL_THEMES.filter((item) => favoriteThemes.includes(item.id)).map(
                          renderThemeCard
                        )}
                      </div>
                    </div>
                  )}
                  {VISUAL_THEME_GROUPS.map((group) => {
                    const items = VISUAL_THEMES.filter((item) => visualThemeGroup(item) === group.id)
                    if (items.length === 0) return null
                    return (
                      <div key={group.id}>
                        <p className="mb-1.5 text-[11px] font-medium text-ios-label-tertiary">
                          {group.label}
                        </p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                          {items.map(renderThemeCard)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <Separator />

              <div>
                <div className="flex items-center justify-between gap-2">
                  <Label>แบบอักษร</Label>
                  <span className="text-xs text-ios-label-tertiary">แยกจากธีม เลือกเองได้</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {FONT_CHOICES.map((font) => {
                    const active = fontId === font.id
                    return (
                      <button
                        key={font.id}
                        type="button"
                        aria-pressed={active}
                        title={`ใช้แบบอักษร ${font.label}`}
                        onClick={() => {
                          setFontFamily(font.id)
                          toast.success(
                            font.id === 'theme' ? 'แบบอักษร: ตามธีม' : `แบบอักษร: ${font.label}`
                          )
                        }}
                        className={cn(
                          'cursor-pointer rounded-ios border-2 px-3 py-2 text-left transition-[border-color,background-color,transform] duration-150 active:scale-[0.99]',
                          active
                            ? 'border-ios-blue bg-ios-blue/5'
                            : 'border-ios-gray-5 hover:border-ios-gray-4 dark:border-gray-800'
                        )}
                      >
                        <span
                          className="block truncate text-sm font-semibold text-ios-label-primary"
                          style={font.stack ? { fontFamily: font.stack } : undefined}
                        >
                          {font.label}
                        </span>
                        <span
                          className="mt-0.5 block truncate text-[11px] text-ios-label-tertiary"
                          style={font.stack ? { fontFamily: font.stack } : undefined}
                        >
                          ก้ากินก่าย ฿1,234.56
                        </span>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-ios-label-tertiary">
                  “ตามธีม” ใช้ฟอนต์ของธีมที่เลือก — เลือกฟอนต์อื่นเพื่อใช้แทนทั้งแอป
                  (เก็บไว้ในเบราว์เซอร์นี้)
                </p>
              </div>

              <div className="rounded-ios border border-ios-gray-5 bg-ios-bg-secondary p-3 dark:border-gray-800 dark:bg-gray-900">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ios-label-primary">รูปพื้นหลังของฉัน</p>
                    <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                      อัปโหลดรูปเองเพื่อใช้แทนพื้นหลังของธีม (เก็บประวัติไว้ใน Google Drive และเลือกใช้ใหม่ได้)
                    </p>
                  </div>
                  {customBackground && (
                    <span className="rounded-full bg-ios-green/10 px-2 py-0.5 text-[10px] font-medium text-ios-green">
                      กำลังใช้รูปที่อัปโหลด
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2.5">
                  <span
                    className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-ios-gray-5 bg-ios-bg-primary bg-cover bg-center text-ios-label-tertiary dark:border-gray-800 dark:bg-gray-950"
                    style={
                      customBackground
                        ? { backgroundImage: `url("${customBackground}")` }
                        : undefined
                    }
                    aria-label="ตัวอย่างรูปพื้นหลัง"
                  >
                    {!customBackground && <ImagePlus className="h-5 w-5" />}
                  </span>
                  <input
                    ref={backgroundFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void handleBackgroundFile(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={backgroundBusy}
                    onClick={() => backgroundFileRef.current?.click()}
                  >
                    <ImagePlus className="h-4 w-4" />
                    {backgroundBusy ? 'กำลังประมวลผล…' : customBackground ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
                  </Button>
                  {customBackground && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={backgroundBusy}
                      onClick={() => void handleClearBackground()}
                    >
                      ใช้พื้นหลังธีม
                    </Button>
                  )}
                </div>
                {backgroundHistory.length > 0 && (
                  <div className="mt-3 border-t border-ios-gray-5 pt-3 dark:border-gray-800">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-ios-label-secondary">
                        รูปพื้นหลังที่เคยอัปโหลด ({backgroundHistory.length})
                      </p>
                      <span className="text-[10px] text-ios-label-tertiary">คลิกเพื่อเลือกใช้</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {backgroundHistory.map((entry) => {
                        const active = customBackground === entry.url
                        return (
                          <div
                            key={entry.url}
                            className={cn(
                              'group relative overflow-hidden rounded-xl border-2 bg-ios-card transition-colors',
                              active
                                ? 'border-ios-blue shadow-ios'
                                : 'border-transparent hover:border-ios-gray-4 dark:hover:border-gray-700'
                            )}
                          >
                            <button
                              type="button"
                              disabled={backgroundBusy}
                              onClick={() => void handleSelectBackground(entry)}
                              title={entry.url}
                              className="block w-full text-left disabled:cursor-wait"
                            >
                              <span
                                className="block h-20 w-full bg-ios-bg-secondary bg-cover bg-center dark:bg-gray-900"
                                style={{ backgroundImage: `url("${entry.url}")` }}
                              />
                              <span className="block px-2 py-1.5">
                                <span className="flex items-center justify-between gap-1">
                                  <span className="truncate text-[10px] font-medium text-ios-label-primary">
                                    {entry.name || 'รูปพื้นหลัง'}
                                  </span>
                                  {active && (
                                    <span className="shrink-0 rounded-full bg-ios-blue/15 px-1.5 text-[9px] font-semibold text-ios-blue">
                                      ใช้อยู่
                                    </span>
                                  )}
                                </span>
                                <span className="mt-0.5 block truncate text-[9px] text-ios-label-tertiary">
                                  {entry.url.replace(/^https?:\/\//, '')}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={`ลบ ${entry.name || 'รูปพื้นหลัง'}`}
                              disabled={backgroundBusy}
                              onClick={() => setPendingDeleteBackground(entry)}
                              className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-opacity active:scale-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                    <p className="mt-1.5 text-[10px] leading-snug text-ios-label-tertiary">
                      รูปที่อัปโหลดจะถูกเก็บไว้ในรายการเรื่อย ๆ • ปุ่มถังขยะ = ลบออกจากรายการและย้ายไฟล์ใน Drive ลงถังขยะ
                    </p>
                  </div>
                )}
              </div>

              <Separator />

              <div className="rounded-ios bg-ios-bg-secondary p-3 dark:bg-gray-900">
                <p className="text-sm font-medium text-ios-label-primary">ตัวอย่างการแสดงผล</p>
                <p className="mt-1 text-xs text-ios-label-tertiary">
                  โหมด: {theme === 'light' ? 'สว่าง' : theme === 'dark' ? 'มืด' : 'ตามระบบ'} • ธีม:{' '}
                  {VISUAL_THEMES.find((item) => item.id === visualTheme)?.name ?? 'iOS'}
                </p>
                <div className="mt-2 flex gap-2">
                  <span className="rounded-full bg-ios-blue px-3 py-1 text-xs font-medium text-white">ปุ่มหลัก</span>
                  <span className="rounded-full bg-ios-green/15 px-3 py-1 text-xs font-medium text-ios-green">รายรับ</span>
                  <span className="rounded-full bg-ios-red/15 px-3 py-1 text-xs font-medium text-ios-red">รายจ่าย</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="h-5 w-5 text-ios-orange" />
                การแจ้งเตือน
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-ios-gray-5 dark:divide-gray-800">
              {NOTIFICATIONS.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ios-label-primary">{item.title}</p>
                    <p className="text-xs text-ios-label-tertiary">{item.desc}</p>
                  </div>
                  <Switch
                    checked={Boolean(preferences.notifications[item.key])}
                    onCheckedChange={() => toggleNotification(item.key)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="data" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-5 w-5 text-ios-green" />
                สำรองข้อมูล
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ios-label-primary">ส่งออกข้อมูลทั้งหมด</p>
                  <p className="text-xs text-ios-label-tertiary">
                    {transactions.length} รายการ • {accounts.length} บัญชี
                  </p>
                </div>
                <Button variant="outline" className="gap-2" onClick={exportData}>
                  <Download className="h-4 w-4" />
                  ดาวน์โหลด JSON
                </Button>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ios-label-primary">รีเซ็ตข้อมูลตัวอย่าง</p>
                  <p className="text-xs text-ios-label-tertiary">คืนค่าข้อมูลตัวอย่างเริ่มต้นทั้งหมด</p>
                </div>
                <Button variant="outline" className="gap-2 text-ios-red" onClick={() => setConfirmReset(true)}>
                  <RotateCcw className="h-4 w-4" />
                  รีเซ็ต
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Info className="h-5 w-5 text-ios-blue" />
                เกี่ยวกับแอป
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {[
                ['เวอร์ชัน', APP_VERSION],
                ['สร้างด้วย', 'React + TypeScript + Vite'],
                ['UI', 'Tailwind + Radix UI'],
                ['กราฟ', 'Recharts'],
                ['ฐานข้อมูล', 'Google Sheets (GAS)'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-ios-label-tertiary">{label}</span>
                  <span className="font-medium text-ios-label-primary">{value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-2 border-t border-ios-gray-5 pt-2 dark:border-gray-800">
                <span className="text-[11px] text-ios-label-tertiary">
                  อัปเดต {APP_VERSION_DATE}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setChangelogOpen(true)}
                >
                  ประวัติการอัปเดต
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={pendingDeleteBackground !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteBackground(null)
        }}
        title="ลบรูปพื้นหลังนี้?"
        description={
          pendingDeleteBackground
            ? `นำ "${pendingDeleteBackground.name || 'รูปพื้นหลัง'}" ออกจากรายการ และย้ายไฟล์ใน Google Drive ลงถังขยะ`
            : undefined
        }
        confirmLabel="ลบรูปพื้นหลัง"
        destructive
        onConfirm={() => {
          if (pendingDeleteBackground) void handleDeleteBackground(pendingDeleteBackground)
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="รีเซ็ตข้อมูลทั้งหมด?"
        description="ข้อมูลที่เพิ่มเข้ามาจะถูกลบและกลับไปใช้ข้อมูลตัวอย่าง"
        confirmLabel="รีเซ็ตข้อมูล"
        destructive
        onConfirm={resetData}
      />

      <p className={cn('pb-2 text-center text-xs text-ios-label-tertiary')}>
        ข้อมูลซิงก์กับ Google Sheets • แคชในเครื่องเพื่อเปิดเร็ว
      </p>

      <Dialog open={changelogOpen} onOpenChange={setChangelogOpen}>
        <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>ประวัติการอัปเดต</DialogTitle>
            <DialogDescription>สรุปการเปลี่ยนแปลงล่าสุดของ MyWealth</DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-4">
            {CHANGELOG_HIGHLIGHTS.map((entry) => (
              <div key={entry.version}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-ios-label-primary">
                    เวอร์ชัน {entry.version}
                  </p>
                  <span className="text-[11px] text-ios-label-tertiary">{entry.date}</span>
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ios-label-secondary">
                  {entry.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
