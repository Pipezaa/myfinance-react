import { useEffect, useState } from 'react'
import { idbGet, idbSet } from './idb'

/**
 * Master-image cache: remote images are stored as Blobs in IndexedDB and served
 * through object URLs, so avatars appear instantly on later app opens (and work
 * offline) instead of re-downloading from Drive every time.
 */
const KEY_PREFIX = 'img:'
const MAX_MEMORY = 300

const memory = new Map<string, string>()
const inflight = new Map<string, Promise<string | undefined>>()
const failed = new Set<string>()

function isInline(url: string): boolean {
  return url.startsWith('data:') || url.startsWith('blob:')
}

function remember(url: string, objectUrl: string) {
  memory.set(url, objectUrl)
  if (memory.size > MAX_MEMORY) {
    const oldest = memory.keys().next().value
    // Drop the map entry only; revoking could break an <img> that still shows it.
    if (oldest) memory.delete(oldest)
  }
}

/** Resolve a URL to a cached object URL (or undefined when it cannot be cached). */
export function cachedImageUrl(url?: string): Promise<string | undefined> {
  if (!url) return Promise.resolve(undefined)
  if (isInline(url)) return Promise.resolve(url)

  const hit = memory.get(url)
  if (hit) return Promise.resolve(hit)
  if (failed.has(url)) return Promise.resolve(undefined)

  const pending = inflight.get(url)
  if (pending) return pending

  const task = (async () => {
    try {
      const stored = await idbGet<Blob>(KEY_PREFIX + url)
      if (stored && stored.size > 0) {
        const objectUrl = URL.createObjectURL(stored)
        remember(url, objectUrl)
        return objectUrl
      }
    } catch {
      /* cache miss / unavailable */
    }

    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit' })
      if (!response.ok) {
        failed.add(url)
        return undefined
      }
      const blob = await response.blob()
      if (blob.type && !blob.type.startsWith('image/')) {
        failed.add(url)
        return undefined
      }
      void idbSet(KEY_PREFIX + url, blob)
      const objectUrl = URL.createObjectURL(blob)
      remember(url, objectUrl)
      return objectUrl
    } catch {
      // CORS/offline: fall back to the direct URL so the browser can still load it.
      failed.add(url)
      return undefined
    } finally {
      inflight.delete(url)
    }
  })()

  inflight.set(url, task)
  return task
}

/** React hook: cached src for a master image URL, falling back to the direct URL. */
export function useCachedImage(url?: string): string | undefined {
  const [src, setSrc] = useState<string | undefined>(() => {
    if (!url) return undefined
    if (isInline(url)) return url
    return memory.get(url)
  })

  useEffect(() => {
    let cancelled = false
    if (!url) {
      setSrc(undefined)
      return
    }
    if (isInline(url)) {
      setSrc(url)
      return
    }
    setSrc(memory.get(url))
    void cachedImageUrl(url).then((resolved) => {
      if (cancelled) return
      setSrc(resolved ?? url)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  return src
}
