/**
 * API transport to the existing MyFinance Apps Script backend.
 * Mirrors the original PWA transport (`pwa/app.js`) so Code.gs needs no changes:
 *  - POST text/plain JSON with `action` (login / checkSession / logout / rpc / rpcAny)
 *  - Worker first, GAS /exec direct as failover, retry on Google's EMPTY_BODY echo path
 *  - Same localStorage token keys as the original PWA
 */

const API_URL =
  import.meta.env.VITE_API_URL ??
  'https://script.google.com/macros/s/AKfycby19gzFwIkfBw4wVa3AkU8DaynBNPusFrMHFxPBhuy_trrdwJVT2KpV9wtdFqjDb-rhAw/exec'
const WORKER_URL =
  import.meta.env.VITE_WORKER_URL ?? 'https://myfinapi.pipezaa.workers.dev'

export const TOKEN_KEY = 'myfin_pwa_token'
export const TOKEN_EXP = 'myfin_pwa_token_exp'

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

interface PostResult {
  ok: boolean
  json?: Record<string, unknown>
  code?: string
  message?: string
  raw?: string
}

async function tryPost(endpoint: string, body: string): Promise<PostResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      redirect: 'follow',
      signal: controller.signal,
    })
    const text = await res.text()
    try {
      return { ok: true, json: JSON.parse(text) as Record<string, unknown> }
    } catch {
      return { ok: false, code: 'BAD_RESPONSE', message: text.slice(0, 200), raw: text }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, code: 'TIMEOUT', message: 'หมดเวลารอเซิร์ฟเวอร์ (20 วินาที)' }
    }
    return { ok: false, code: 'NETWORK', message: String(err) }
  } finally {
    clearTimeout(timer)
  }
}

export interface ApiResponse {
  success?: boolean
  code?: string
  message?: string
  data?: unknown
  [key: string]: unknown
}

export async function apiFetch(
  action: string,
  payload: Record<string, unknown> = {},
  retries = 6
): Promise<ApiResponse> {
  const body = JSON.stringify({ action, ...payload })

  const endpoints: Array<{ url: string; name: 'worker' | 'gas' }> = []
  if (WORKER_URL && !WORKER_URL.includes('REPLACE')) {
    endpoints.push({ url: WORKER_URL, name: 'worker' })
  }
  endpoints.push({ url: API_URL, name: 'gas' })

  let last: ApiResponse = { success: false, code: 'UNKNOWN', message: 'no response' }

  for (let ei = 0; ei < endpoints.length; ei += 1) {
    const ep = endpoints[ei]
    const budget = ep.name === 'worker' ? 2 : retries
    for (let i = 0; i < budget; i += 1) {
      const r = await tryPost(ep.url, body)

      // Google echo path: body lost -> retry same endpoint
      if (r.ok && r.json && r.json.code === 'EMPTY_BODY') {
        last = r.json as ApiResponse
        await sleep(300)
        continue
      }
      if (r.ok && r.json) {
        return r.json as ApiResponse
      }

      last = {
        success: false,
        code: r.code,
        message: r.message || 'no response',
        raw: r.raw,
      }

      // Worker responded (even an error) -> stop, don't leak to direct /exec CORS path
      if (ep.name === 'worker' && r.code !== 'NETWORK') {
        return last
      }
      if (ei < endpoints.length - 1) break

      if (r.code === 'BAD_RESPONSE') await sleep(300)
      else await sleep(Math.min(500 * (i + 1), 2000))
    }
  }
  return last
}

/* ---------------- token helpers ---------------- */

export function storeToken(token: string, expiresAt?: string) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(TOKEN_EXP, expiresAt || '')
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(TOKEN_EXP)
}

export function getStoredToken(): string | null {
  const token = localStorage.getItem(TOKEN_KEY)
  const exp = localStorage.getItem(TOKEN_EXP)
  if (!token) return null
  if (exp && new Date(exp).getTime() < Date.now()) {
    clearStoredToken()
    return null
  }
  return token
}

/* ---------------- auth ---------------- */

export async function login(password: string): Promise<ApiResponse> {
  const res = await apiFetch('login', { password }, 6)
  if (res.success && res.data && typeof res.data === 'object') {
    const data = res.data as { token?: string; expiresAt?: string }
    if (data.token) storeToken(data.token, data.expiresAt)
  }
  return res
}

export async function checkSession(): Promise<ApiResponse> {
  const token = getStoredToken()
  if (!token) return { success: false, code: 'NO_TOKEN' }
  return apiFetch('checkSession', { token }, 6)
}

export async function logout(): Promise<void> {
  const token = getStoredToken()
  if (token) {
    try {
      await apiFetch('logout', { token }, 2)
    } catch {
      /* ignore network errors on logout */
    }
  }
  clearStoredToken()
}

/* ---------------- rpc ---------------- */

export async function rpc(method: string, args: unknown[] = [], retries = 6): Promise<ApiResponse> {
  const token = getStoredToken()
  if (!token) return { success: false, code: 'NO_TOKEN', message: 'Not logged in' }
  const res = await apiFetch(
    'rpc',
    { token, calls: [{ method, args: args || [] }] },
    retries
  )
  if (res.success && Array.isArray(res.data)) {
    return res.data[0] as ApiResponse
  }
  return res
}

export async function rpcBatch(
  calls: Array<{ method: string; args?: unknown[] }>,
  retries = 6
): Promise<ApiResponse> {
  const token = getStoredToken()
  if (!token) return { success: false, code: 'NO_TOKEN', message: 'Not logged in' }
  return apiFetch('rpc', { token, calls }, retries)
}

/**
 * Calls ANY top-level function in Code.gs (google.script.run compatible).
 * Returns the function's own return value ({ success, data, message... }).
 */
export async function callServer(
  method: string,
  args: unknown[] = [],
  retries = 4
): Promise<ApiResponse> {
  const token = getStoredToken()
  if (!token) return { success: false, code: 'NO_TOKEN', message: 'Not logged in' }
  const res = await apiFetch('rpcAny', { token, method, args }, retries)
  if (res.success === false) return res
  const inner = res.data
  if (inner && typeof inner === 'object') return inner as ApiResponse
  return res
}
