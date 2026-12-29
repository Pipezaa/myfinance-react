/**
 * Dynamic-import (hashed chunk) failure recovery.
 *
 * After a new deployment, an open tab or a stale service-worker shell can try
 * to load a chunk filename that no longer exists on the server. Vite fires
 * `vite:preloadError` for those; we reload once to pick up the new build.
 */
const RETRY_KEY = 'myfin:chunk-retry'
const RETRY_WINDOW_MS = 15_000

let reloading = false

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\w-]+ failed/i.test(
    message
  )
}

/** Reload once (within a short guard window) to recover from a stale chunk. */
export function recoverFromChunkError(): boolean {
  if (reloading) return true
  try {
    const last = Number(sessionStorage.getItem(RETRY_KEY) ?? '0')
    if (Date.now() - last < RETRY_WINDOW_MS) return false
    sessionStorage.setItem(RETRY_KEY, String(Date.now()))
  } catch {
    return false
  }
  reloading = true
  window.location.reload()
  return true
}
