// Network first, so updates show at once; the cache is only for offline play.
const CACHE = 'scorekeeper-v7';
const FILES = ['/', '/shared.css', '/style.css', '/shared.js', '/sounds.js', '/app.js', '/icon.svg', '/manifest.webmanifest',
  '/catan/', '/catan/catan.css', '/catan/catan.js', '/catan/island.js', '/catan/three.js', '/catan/scene.js', '/catan/icon.svg', '/catan/manifest.webmanifest', '/catan/londrina-900.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const page = new URL(e.request.url).pathname === '/catan' ? '/catan/' : e.request;
  e.respondWith(fetch(e.request).catch(() => caches.match(page, { ignoreSearch: true })));
});
