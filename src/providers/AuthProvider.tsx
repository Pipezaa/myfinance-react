import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  checkSession,
  clearStoredToken,
  getStoredToken,
  login as apiLogin,
  logout as apiLogout,
  type ApiResponse,
} from '@/lib/api'

export type AuthStatus = 'checking' | 'authenticated' | 'demo' | 'unauthenticated'

interface AuthContextValue {
  status: AuthStatus
  login: (password: string) => Promise<ApiResponse>
  enterDemo: () => void
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const DEMO_KEY = 'myfin_demo_mode'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking')

  useEffect(() => {
    let cancelled = false

    const check = async () => {
      try {
        if (sessionStorage.getItem(DEMO_KEY) === '1') {
          if (!cancelled) setStatus('demo')
          return
        }
        if (!getStoredToken()) {
          if (!cancelled) setStatus('unauthenticated')
          return
        }
        // Optimistic: show the app + IndexedDB cache immediately, validate session in background
        if (!cancelled) setStatus('authenticated')
        const res = await checkSession()
        if (cancelled) return
        if (res && res.success) {
          setStatus('authenticated')
          return
        }
        const code = res?.code
        // Keep cached/offline access on transient network failures; revoke on real auth failure
        if (code === 'NETWORK' || code === 'BAD_RESPONSE' || code === 'TIMEOUT') {
          return
        }
        clearStoredToken()
        setStatus('unauthenticated')
      } catch (err) {
        if (cancelled) return
        const code = (err as { code?: string } | undefined)?.code
        if (code === 'NETWORK' || code === 'BAD_RESPONSE' || code === 'TIMEOUT') return
        if (sessionStorage.getItem(DEMO_KEY) !== '1') {
          clearStoredToken()
          setStatus('unauthenticated')
        }
      }
    }

    void check()
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (password: string): Promise<ApiResponse> => {
    const res = await apiLogin(password)
    if (res && res.success) {
      sessionStorage.removeItem(DEMO_KEY)
      setStatus('authenticated')
    }
    return res
  }, [])

  const enterDemo = useCallback(() => {
    sessionStorage.setItem(DEMO_KEY, '1')
    setStatus('demo')
  }, [])

  const logout = useCallback(async () => {
    await apiLogout()
    sessionStorage.removeItem(DEMO_KEY)
    setStatus('unauthenticated')
  }, [])

  const value = useMemo(
    () => ({ status, login, enterDemo, logout }),
    [status, login, enterDemo, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
