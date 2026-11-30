/**
 * Phase 9.4 Service Worker - Prompt Studio
 * Provides offline caching for the web application.
 *
 * Served from public/ so Vite exposes it at /service-worker.js (dev) and
 * copies it to the dist root on build. Must remain plain JavaScript.
 */

const CACHE_NAME = 'prompt-studio-v2'
// Only pre-cache URLs guaranteed to exist. Hashed Vite assets are cached at
// runtime by the fetch handler instead (their names change every build).
const ASSETS_TO_CACHE = ['/', '/index.html', '/favicon.ico']

self.addEventListener('install', (event) => {
  console.log('Service Worker: Installing...')
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        // Cache individually so one missing asset doesn't abort the install
        Promise.all(
          ASSETS_TO_CACHE.map((url) =>
            cache.add(url).catch((err) => {
              console.warn('Service Worker: Skipped caching', url, err)
            })
          )
        )
      )
      .then(() => {
        console.log('Service Worker: Assets cached successfully')
        return self.skipWaiting()
      })
      .catch((err) => {
        console.error('Service Worker: Failed to cache assets', err)
      })
  )
})

self.addEventListener('activate', (event) => {
  console.log('Service Worker: Activating...')
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME) {
              console.log('Service Worker: Removing old cache', cacheName)
              return caches.delete(cacheName)
            }
            return undefined
          })
        )
      )
      .then(() => warmAssetCache())
      .then(() => self.clients.claim())
  )
})

/**
 * Warm the runtime asset cache from the pre-cached HTML shell.
 * First-load asset requests happen before the SW controls the page, so they
 * are never captured by the fetch handler. Without this warmup, an offline
 * reload serves the cached HTML but fails to load the JS bundle.
 */
async function warmAssetCache() {
  try {
    const cache = await caches.open(CACHE_NAME)
    const htmlResponse = await cache.match('/index.html')
    if (!htmlResponse) return
    const html = await htmlResponse.text()
    const urls = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css))"/g)].map((m) => m[1])
    await Promise.all(
      urls.map((url) =>
        cache.add(url).catch(() => {
          // Best effort: skip assets that cannot be fetched during warmup
        })
      )
    )
    console.log('Service Worker: Warmed asset cache with', urls.length, 'assets')
  } catch (err) {
    console.warn('Service Worker: Asset warmup skipped', err)
  }
}

self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)

  // Never cache API calls - prompt data lives in IndexedDB, responses are dynamic
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/compile')) return

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return

  // HTML documents - network first, then cache, then offline fallback page
  if (event.request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const responseClone = response.clone()
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone).catch(() => {
              // Ignore caching errors
            })
          })
          return response
        })
        .catch(async () => {
          const cachedResponse = await caches.match(event.request, { ignoreVary: true })
          if (cachedResponse) return cachedResponse
          return new Response(
            '<!DOCTYPE html><html><head><title>Offline - Prompt Studio</title>' +
              '<meta charset="utf-8"/>' +
              '<style>' +
              'body{font-family:sans-serif;padding:2rem;background:#f3f4f6;color:#111827}' +
              '.max-w{max-width:600px;margin:0 auto;}' +
              '.notice{background:#d1d5db;padding:1rem;border-radius:4px;margin:1rem 0}' +
              '</style>' +
              '</head><body><div class="max-w"><h1>Offline Mode</h1>' +
              '<p class="notice">You are working offline. Some features may be limited.</p>' +
              '<p>Content will be available once you are back online.</p></div></body></html>',
            { headers: { 'Content-Type': 'text/html' } }
          )
        })
    )
    return
  }

  // Other assets (JS, CSS, images, fonts) - cache first, then network
  event.respondWith(
    caches.match(event.request, { ignoreVary: true }).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse
      return fetch(event.request).then((response) => {
        const responseClone = response.clone()
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseClone).catch(() => {
            // Ignore caching errors
          })
        })
        return response
      })
    })
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})
