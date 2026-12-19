import { AlertTriangle, CheckCircle2, CloudOff, Loader2, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useData } from '@/lib/store'

function formatSyncTime(value: number | null): string {
  if (!value) return 'ยังไม่มีข้อมูลการซิงค์'
  return new Date(value).toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Compact sync status pill shown in the header (live mode only). */
export function SyncIndicator() {
  const { isLive, syncState, lastSyncedAt, pendingWrites, retrySync } = useData()
  if (!isLive) return null

  if (syncState === 'offline') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-ios-orange/25 bg-ios-orange/10 px-2.5 py-1 text-[11px] font-medium text-ios-orange"
        title="ออฟไลน์ — ยังบันทึกข้อมูลไม่ได้"
      >
        <CloudOff className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">ออฟไลน์</span>
      </span>
    )
  }

  if (syncState === 'saving' || syncState === 'syncing') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-ios-blue/20 bg-ios-blue/10 px-2.5 py-1 text-[11px] font-medium text-ios-blue"
        title={syncState === 'saving' ? 'กำลังบันทึกข้อมูล' : 'กำลังซิงค์ข้อมูล'}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span className="hidden sm:inline">
          {syncState === 'saving' ? `กำลังบันทึก${pendingWrites > 1 ? ` (${pendingWrites})` : ''}…` : 'กำลังซิงค์…'}
        </span>
        <span className="sm:hidden">{syncState === 'saving' ? 'บันทึก…' : 'ซิงค์…'}</span>
      </span>
    )
  }

  if (syncState === 'error') {
    return (
      <button
        type="button"
        onClick={retrySync}
        className="inline-flex items-center gap-1.5 rounded-full border border-ios-red/25 bg-ios-red/10 px-2.5 py-1 text-[11px] font-medium text-ios-red"
        title="ซิงค์ไม่สำเร็จ — กดเพื่อลองใหม่"
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">ซิงค์ไม่สำเร็จ</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={retrySync}
      className="inline-flex items-center gap-1.5 rounded-full border border-ios-green/20 bg-ios-green/10 px-2.5 py-1 text-[11px] font-medium text-ios-green transition-colors hover:bg-ios-green/20"
      title={`ซิงค์ล่าสุด ${formatSyncTime(lastSyncedAt)} • กดเพื่อซิงค์เดี๋ยวนี้`}
      aria-label="ซิงค์ข้อมูลเดี๋ยวนี้"
    >
      <CheckCircle2 className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">ซิงค์แล้ว</span>
    </button>
  )
}

/** Full-width warning under the header when offline or a sync failed. */
export function SyncBanner() {
  const { isLive, syncState, syncError, retrySync } = useData()
  if (!isLive || (syncState !== 'offline' && syncState !== 'error')) return null

  const offline = syncState === 'offline'
  return (
    <div
      className={cn(
        'mb-3 flex flex-wrap items-center gap-2 rounded-ios border px-3 py-2 text-xs',
        offline
          ? 'border-ios-orange/25 bg-ios-orange/10 text-ios-orange'
          : 'border-ios-red/25 bg-ios-red/10 text-ios-red'
      )}
      role="status"
    >
      {offline ? <CloudOff className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
      <span className="min-w-0 flex-1">
        {offline
          ? 'ออฟไลน์อยู่ — ดูข้อมูลได้ แต่ยังบันทึกข้อมูลไม่ได้ กรุณาเชื่อมต่ออินเทอร์เน็ตแล้วลองอีกครั้ง'
          : syncError || 'ซิงค์ข้อมูลล่าสุดไม่สำเร็จ ข้อมูลที่แสดงอาจไม่ใช่ข้อมูลล่าสุด'}
      </span>
      <button
        type="button"
        onClick={retrySync}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-current px-2.5 py-1 font-semibold"
      >
        <RefreshCw className="h-3 w-3" />
        ลองซิงค์ใหม่
      </button>
    </div>
  )
}
