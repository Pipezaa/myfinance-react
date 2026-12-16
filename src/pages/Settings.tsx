import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'
import { accountBalance } from '@/lib/analytics'
import { backend } from '@/lib/backend'
import { useTheme } from '@/providers/ThemeProvider'
import { VISUAL_THEMES, visualThemeBackground } from '@/lib/themes'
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
  Shield,
  Sun,
  User,
} from 'lucide-react'

const NOTIFICATIONS = [
  { key: 'cardDue', title: 'แจ้งเตือนการชำระบัตรเครดิต', desc: 'เตือนก่อนวันครบกำหนด 3 วัน' },
  { key: 'budget', title: 'แจ้งเตือนงบประมาณเกินกำหนด', desc: 'แจ้งเมื่อค่าใช้จ่ายเกินงบประมาณที่ตั้งไว้' },
  { key: 'weekly', title: 'สรุปยอดรายสัปดาห์', desc: 'ส่งสรุปการเงินทุกวันอาทิตย์เย็น' },
  { key: 'goal', title: 'แจ้งเตือนเป้าหมายการออม', desc: 'แจ้งเมื่อใกล้ถึงเป้าหมายการออม' },
  { key: 'marketing', title: 'การตลาดและข่าวสาร', desc: 'รับข่าวสารและโปรโมชั่นจาก MyWealth' },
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

export function Settings() {
  const data = useData()
  const { preferences, transactions, accounts, updatePreferences, toggleNotification, resetData, isLive } = data
  const { theme, setTheme, visualTheme, setVisualTheme, customBackground, setCustomBackground, clearCustomBackground } = useTheme()

  const [displayName, setDisplayName] = useState(preferences.displayName)
  const [email, setEmail] = useState(preferences.email)
  const [phone, setPhone] = useState(preferences.phone)
  const [savingsGoal, setSavingsGoal] = useState(String(preferences.savingsGoal))
  const [confirmReset, setConfirmReset] = useState(false)
  const [backgroundBusy, setBackgroundBusy] = useState(false)
  const backgroundFileRef = useRef<HTMLInputElement>(null)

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

  const handleBackgroundFile = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('กรุณาเลือกไฟล์รูปภาพ')
      return
    }
    setBackgroundBusy(true)
    try {
      const dataUrl = await fileToBackgroundDataUrl(file)
      setCustomBackground(dataUrl)

      if (isLive) {
        const res = await backend.saveCustomBackground(
          { base64: dataUrl, type: 'image/jpeg', name: 'custom-background.jpg' },
          visualTheme
        )
        const newData = res.newData as { custom_background_url?: string } | undefined
        if (res.success && newData?.custom_background_url) {
          setCustomBackground(newData.custom_background_url)
          toast.success('อัปโหลดรูปพื้นหลังแล้ว', {
            description: 'เก็บรูปไว้ใน Google Drive และบันทึกค่าใน Apps Script แล้ว',
          })
        } else {
          toast.warning('ใช้รูปพื้นหลังในเครื่องนี้แล้ว', {
            description: res.message || 'แต่ยังซิงก์ขึ้น Google Drive ไม่สำเร็จ',
          })
        }
      } else {
        toast.success('ตั้งรูปพื้นหลังแล้ว', { description: 'รูปจะถูกใช้แทนพื้นหลังของธีม' })
      }
    } catch {
      toast.error('อัปโหลดรูปพื้นหลังไม่สำเร็จ')
    } finally {
      setBackgroundBusy(false)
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
    <div className="mx-auto max-w-4xl space-y-5">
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
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ios-blue/10 text-xl font-bold text-ios-blue">
                  {displayName.slice(0, 2).toUpperCase() || 'MW'}
                </span>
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

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-5 w-5 text-ios-green" />
                ความปลอดภัย
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ios-label-primary">รหัสผ่าน</p>
                  <p className="text-xs text-ios-label-tertiary">เปลี่ยนรหัสผ่านสำหรับเข้าสู่ระบบ</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toast.info('ฟีเจอร์เปลี่ยนรหัสผ่าน', { description: 'เชื่อมต่อกับ GAS backend ในเวอร์ชันถัดไป' })}
                >
                  เปลี่ยนรหัสผ่าน
                </Button>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-ios-label-primary">เข้าสู่ระบบด้วย PIN</p>
                  <p className="text-xs text-ios-label-tertiary">ใช้ PIN สำหรับเปิดแอปอย่างรวดเร็ว</p>
                </div>
                <Switch
                  checked={preferences.notifications.pin ?? true}
                  onCheckedChange={() => toggleNotification('pin')}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Palette className="h-5 w-5 text-ios-purple" />
                ธีมและสีสัน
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
                <div className="flex items-center justify-between">
                  <Label>ธีมสีสำเร็จรูป</Label>
                  <span className="text-xs text-ios-label-tertiary">
                    เปลี่ยนสี เงา และฟอนต์ทั้งแอป
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                  {VISUAL_THEMES.map((item) => {
                    const active = visualTheme === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setVisualTheme(item.id)}
                        className={`group relative overflow-hidden rounded-ios border-2 text-left transition-all ${
                          active
                            ? 'border-ios-blue shadow-ios-lg'
                            : 'border-transparent hover:border-ios-gray-4'
                        }`}
                      >
                        <span
                          className="block h-20 w-full bg-cover bg-center"
                          style={{ backgroundImage: visualThemeBackground(item) }}
                        />
                        <span className="flex items-center justify-between gap-1 bg-ios-card px-2 py-1.5">
                          <span className="truncate text-xs font-medium text-ios-label-primary">
                            {item.name}
                          </span>
                          {item.dark && (
                            <span className="rounded-full bg-ios-label-primary/10 px-1.5 text-[9px] text-ios-label-tertiary">
                              dark
                            </span>
                          )}
                          {active && <span className="h-2 w-2 shrink-0 rounded-full bg-ios-blue" />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="rounded-ios border border-ios-gray-5 bg-ios-bg-secondary p-3 dark:border-gray-800 dark:bg-gray-900">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ios-label-primary">รูปพื้นหลังของฉัน</p>
                    <p className="mt-0.5 text-[11px] text-ios-label-tertiary">
                      อัปโหลดรูปเองเพื่อใช้แทนพื้นหลังของธีม (เก็บไว้ในเบราว์เซอร์นี้)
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

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Info className="h-5 w-5 text-ios-blue" />
                ภาษาและภูมิภาค
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>ภาษา</Label>
                <Select
                  value={preferences.language}
                  onValueChange={(value) =>
                    updatePreferences({ language: value as typeof preferences.language })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="th">ไทย</SelectItem>
                    <SelectItem value="en">English</SelectItem>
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
                    <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                    <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                    <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                  </SelectContent>
                </Select>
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
                ['เวอร์ชัน', '2.0.0'],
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
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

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
        ข้อมูลถูกเก็บไว้ในเครื่องของคุณ (localStorage)
      </p>
    </div>
  )
}
