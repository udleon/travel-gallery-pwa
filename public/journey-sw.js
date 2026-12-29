// Only two public, non-personal resources are available offline.
// Media, page responses, App Router requests and map tiles never enter this cache.
const cacheName = 'journey-offline-v1'
const fallback = '/journey/offline.html'
const icon = '/journey/icon-192.png'
self.addEventListener('install', event => event.waitUntil((async () => {
  const store = await caches.open(cacheName)
  await store.addAll([fallback, icon].map(p => new Request(p, { cache: 'reload' })))
  await self.skipWaiting()
})()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('journey-offline-') && name !== cacheName) await caches.delete(name)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  const read = async path => (await caches.open(cacheName)).match(path)
  if (url.pathname === icon && !url.search) {
    event.respondWith(read(icon).then(cached => cached || fetch(req)))
  } else if (req.mode === 'navigate' && !url.pathname.startsWith('/media/')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(req)
        if (![502, 503, 504].includes(response.status)) return response
        return (await read(fallback)) || response
      } catch {
        return (await read(fallback)) || Response.error()
      }
    })())
  }
})
