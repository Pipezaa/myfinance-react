import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Wallet, Lock, WifiOff } from 'lucide-react'
import { useAuth } from '@/providers/AuthProvider'

export function Login() {
  const { login, enterDemo } = useAuth()
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!password) {
      setError('กรุณากรอกรหัสผ่าน')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await login(password)
      if (!res || res.success !== true) {
        setError(res?.message || 'เข้าสู่ระบบไม่สำเร็จ')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div data-login className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 px-4 py-10">
      <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-ios-blue/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-ios-purple/25 blur-3xl" />

      <div className="hero-surface relative z-10 w-full max-w-sm rounded-3xl border border-white/15 bg-white/10 p-7 text-white shadow-2xl backdrop-blur-2xl">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15">
            <Wallet className="h-8 w-8" />
          </span>
          <h1 className="hero-amount mt-4 text-2xl font-bold tracking-tight">MyWealth</h1>
          <p className="mt-1 text-sm text-white/70">Personal Finance · เข้าสู่ระบบด้วยรหัสผ่านของแอปเดิม</p>
        </div>

        <form onSubmit={submit} className="mt-7 space-y-4">
          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-white/60">
              รหัสผ่าน
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
              <input
                id="login-password"
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoFocus
                autoComplete="current-password"
                placeholder="••••••••"
                className="h-12 w-full rounded-xl border border-white/15 bg-white/10 pl-10 pr-11 text-base text-white outline-none transition placeholder:text-white/40 focus:border-white/40 focus:bg-white/15"
              />
              <button
                type="button"
                onClick={() => setShow((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/60 transition hover:text-white"
                aria-label={show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-red-500/20 px-3 py-2.5 text-sm text-red-100" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ios-blue text-base font-semibold text-white shadow-lg shadow-blue-900/40 transition hover:bg-blue-600 active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                กำลังเข้าสู่ระบบ…
              </>
            ) : (
              'เข้าสู่ระบบ'
            )}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wide text-white/40">
          <span className="h-px flex-1 bg-white/15" />
          หรือ
          <span className="h-px flex-1 bg-white/15" />
        </div>

        <button
          type="button"
          onClick={enterDemo}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 text-sm font-medium text-white/90 transition hover:bg-white/10 active:scale-[0.99]"
        >
          <WifiOff className="h-4 w-4" />
          ดูตัวอย่างแอป (ข้อมูลจำลอง 1 ปี)
        </button>
        <p className="mt-2 text-center text-[11px] leading-relaxed text-white/45">
          ไม่ต้องใช้รหัสผ่าน · ทำงานในเครื่องทั้งหมด ไม่แตะข้อมูลจริง
        </p>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-white/45">
          ใช้บัญชี/รหัสผ่านเดียวกับแอปเดิม ข้อมูลซิงค์กับ Google Sheets ผ่าน Apps Script
        </p>
      </div>
    </div>
  )
}

export default Login
