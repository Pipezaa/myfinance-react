import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isChunkLoadError } from '@/lib/chunkLoad'

interface ErrorBoundaryProps {
  children: ReactNode
  /** Short label shown in the fallback, e.g. the page name. */
  label?: string
}

interface ErrorBoundaryState {
  error: Error | null
  errorId: string | null
}

function makeErrorId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Catches render-time errors so a single broken component cannot blank the whole app.
 * Async/event-handler errors still surface as toasts, but route rendering stays recoverable.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, errorId: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, errorId: makeErrorId() }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[ErrorBoundary${this.props.label ? ` ${this.props.label}` : ''}]`, {
      errorId: this.state.errorId,
      error,
      componentStack: info.componentStack,
    })
  }

  private reset = () => this.setState({ error: null, errorId: null })

  private reload = () => window.location.reload()

  private clearCacheAndReload = async () => {
    try {
      indexedDB.deleteDatabase('myfin-react')
    } catch {
      /* ignore */
    }
    try {
      localStorage.removeItem('myfin:last-sync')
      localStorage.removeItem('myfin:last-sync:v2')
    } catch {
      /* ignore */
    }
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations()
        await Promise.all(registrations.map((registration) => registration.unregister()))
      }
      if ('caches' in window) {
        const keys = await caches.keys()
        await Promise.all(keys.map((key) => caches.delete(key)))
      }
    } catch {
      /* ignore */
    }
    window.location.reload()
  }

  render() {
    if (!this.state.error) return this.props.children

    const chunkError = isChunkLoadError(this.state.error)

    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
        <div className="ios-card w-full max-w-md p-4 text-center sm:p-6">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-ios-red/10 text-ios-red">
            <AlertTriangle className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-base font-bold text-ios-label-primary">
            {chunkError ? 'มีเวอร์ชันใหม่ของแอป' : 'เกิดข้อผิดพลาดในหน้านี้'}
          </h2>
          <p className="mt-1 text-sm text-ios-label-secondary">
            {chunkError
              ? 'โค้ดบางส่วนถูกอัปเดตไปแล้ว — กด “โหลดเวอร์ชันใหม่” เพื่อใช้งานเวอร์ชันล่าสุด ข้อมูลของคุณยังปลอดภัย'
              : `${this.props.label ? `${this.props.label} · ` : ''}ข้อมูลของคุณยังปลอดภัย แต่หน้าจอส่วนนี้อาจแสดงผลไม่สมบูรณ์`}
          </p>
          <p className="mt-2 break-words rounded-ios bg-ios-bg-secondary px-3 py-2 text-left text-[11px] text-ios-label-tertiary dark:bg-gray-900">
            {this.state.error.message || 'Unknown error'}
            {this.state.errorId ? ` · รหัสอ้างอิง ${this.state.errorId}` : ''}
          </p>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {!chunkError && (
              <Button variant="outline" className="flex-1 gap-2" onClick={this.reset}>
                <RefreshCw className="h-4 w-4" />
                ลองอีกครั้ง
              </Button>
            )}
            <Button className="flex-1 gap-2" onClick={this.reload}>
              <RefreshCw className="h-4 w-4" />
              {chunkError ? 'โหลดเวอร์ชันใหม่' : 'โหลดหน้าใหม่'}
            </Button>
          </div>

          <button
            type="button"
            onClick={this.clearCacheAndReload}
            className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-ios-label-tertiary underline-offset-2 hover:underline"
          >
            <Trash2 className="h-3 w-3" />
            ล้างแคชในเครื่องแล้วโหลดใหม่
          </button>
        </div>
      </div>
    )
  }
}
