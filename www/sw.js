// Menyimpan aplikasi supaya bisa dibuka tanpa internet, dan menangani klik notifikasi.
const CACHE = 'harianku-5';
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/schedule.js', 'js/categories.js', 'js/store.js', 'js/sound.js', 'js/reminders.js', 'js/native.js', 'js/update.js', 'js/ticker.js', 'js/sky.js', 'js/icons.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('harianku-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Utamakan versi terbaru dari internet, pakai simpanan kalau sedang offline.
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      if (res.ok && !/\?|\.apk$/.test(request.url)) cache.put(request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(request, { ignoreSearch: true })
        ?? (request.mode === 'navigate' ? await cache.match('./') : undefined);
      if (hit) return hit;
      throw err;
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { id, key } = e.notification.data ?? {};
  const message = { type: 'notif', action: e.action || 'open', id, key };
  e.waitUntil((async () => {
    const [client] = await self.clients.matchAll({ type: 'window' });
    if (client) {
      client.postMessage(message);
      if (!e.action) await client.focus();
      return;
    }
    const q = id ? `?${new URLSearchParams({ aksi: message.action, id, key })}` : '';
    await self.clients.openWindow(`./${q}`);
  })());
});
