/* MyWealth React service worker — app shell + static asset cache. */
const CACHE_VERSION = 'myfin-react-__BUILD_VERSION__'
const SHELL_CACHE = `${CACHE_VERSION}-shell`
const ASSET_CACHE = `${CACHE_VERSION}-assets`
const SHELL_FILES = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-180.png',
]

/** Cache a response without transport-encoding headers that break CacheStorage replay. */
async function cacheResponse(cache, request, response) {
  if (!response || !response.ok) return response
  const headers = new Headers(response.headers)
  for (const name of ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive', 'vary']) {
    headers.delete(name)
  }
  const body = await response.clone().blob()
  await cache.put(
    request,
    new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  )
  return response
}

async function fetchAndCache(cache, request) {
  const response = await fetch(request)
  return cacheResponse(cache, request, response)
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE)
      const assets = await caches.open(ASSET_CACHE)

      // Cache the shell HTML and the hashed JS/CSS it references so the very
      // first visit can still open offline (not just the second load).
      try {
        const response = await fetch('/index.html', { cache: 'reload' })
        if (response.ok) {
          await cacheResponse(shell, '/index.html', response)
          const html = await response.clone().text()
          const assetUrls = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map(
            (match) => match[1]
          )
          await Promise.all(
            assetUrls.map((url) =>
              fetchAndCache(assets, new Request(url, { cache: 'reload' })).catch(() => undefined)
            )
          )
        }
      } catch {
        /* offline during install: fall back to the static shell list below */
      }

      await Promise.all(
        SHELL_FILES.map((url) =>
          fetchAndCache(shell, new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      )
      await self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE)
          .map((key) => caches.delete(key))
      )
      await self.clients.claim()
    })()
  )
})

async function findCached(cacheName, url) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  const target = new URL(url, self.location.origin).pathname
  const match = keys.find((key) => new URL(key.url).pathname === target)
  return match ? cache.match(match) : undefined
}

async function findAnyCached(url) {
  return (await findCached(ASSET_CACHE, url)) || (await findCached(SHELL_CACHE, url))
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(SHELL_CACHE)
  try {
    const response = await fetch(request)
    if (response && response.ok) {
      await cacheResponse(cache, request, response)
      return response
    }
  } catch {
    /* offline or network error */
  }
  return (
    (await findCached(SHELL_CACHE, request.url)) ||
    (await findCached(SHELL_CACHE, fallbackUrl)) ||
    Response.error()
  )
}

async function fetchAsset(request) {
  let first
  try {
    first = await fetch(request)
    if (first && first.ok) return first
  } catch {
    /* network error — try one recovery request below */
  }
  // A deploy can briefly leave an edge node without the new hashed asset.
  // Retry once with no-store + a cache-busting query to skip cached 404s.
  await new Promise((resolve) => setTimeout(resolve, 400))
  try {
    const retryUrl = new URL(request.url)
    retryUrl.searchParams.set('_r', Date.now().toString(36))
    const retry = await fetch(new Request(retryUrl.toString(), { method: 'GET', cache: 'no-store' }))
    if (retry && retry.ok) return retry
    if (retry && !first) first = retry
  } catch {
    /* keep the original outcome */
  }
  if (first) return first
  throw new TypeError('Failed to fetch asset')
}

async function cacheFirst(request) {
  const cached = await findAnyCached(request.url)
  if (cached) return cached
  const response = await fetchAsset(request)
  if (response && response.ok) {
    const cache = await caches.open(ASSET_CACHE)
    await cacheResponse(cache, request, response)
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Internal cache-busting retries bypass the SW (network-only).
  if (url.searchParams.has('_r')) return

  // Never intercept the service worker script itself.
  if (url.pathname === '/sw.js') return

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, '/index.html'))
    return
  }

  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(cacheFirst(request))
  }
})
