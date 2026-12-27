// Keeps the app shell available with a weak connection. Live positions, fares, map tiles, search and routing are never cached here.
const CACHE = 'vara-koto-v1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin || new URL(request.url).pathname.startsWith('/api/')) return
  e.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone()
          e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)))
        }
        return res
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  )
})
