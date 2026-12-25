// EUTOPIA service worker: makes the app installable and quick to open on slow or flaky connections.
// It caches only the app's own files. Weather data (/api/*, Open-Meteo, RainViewer) and map tiles are
// never cached here, so readings are always live.
const CACHE = 'eutopia-shell-v3'
const SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/wordmark-480.webp', '/icon-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/download/')) return // #72: APK download

  // Pages: network first (always the latest build), cached shell when offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res })
        .catch(() => caches.match('/')),
    )
    return
  }

  // Built assets have content hashes in their names, so a cached copy never goes stale.
  if (url.pathname.startsWith('/assets/') || SHELL.includes(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
        return res
      })),
    )
  }
})

// Weather alerts. The server sends only { title, body, kind, serious, expires }.
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data.json().data || {} } catch { /* not ours */ }
  if (!d.title || !d.body) return
  if (Number(d.expires) && Date.now() > Number(d.expires)) return // the rain has come and gone
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body, icon: '/icon-192.png', badge: '/badge-96.png', tag: `sky-${d.kind}`, renotify: true,
    requireInteraction: Boolean(d.serious), data: { url: '/' },
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => new URL(c.url).origin === self.location.origin)
    return open ? open.focus() : self.clients.openWindow('/')
  }))
})
