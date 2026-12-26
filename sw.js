// Keeps the Gym log working with weak or no signal at the gym.
const CACHE = 'gymlog-91f5f23978';
const FILES = [
  './config.js',
  './fb.js',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './',
  './lib-3O74IWKE.js',
  './lib-ASLLCGFI.js',
  './lib-C2QGGFCZ.js',
  './lib-OBR6O6AG.js',
  './manifest.webmanifest'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('gymlog-') && k !== CACHE) || k === 'gymstock-1').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const font = u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com';
  const stock = (u.host === 'raw.githubusercontent.com' && u.pathname.startsWith('/yuhonas/free-exercise-db/')) || (u.origin === location.origin && /\/muscles\/[^/]+\.jpg$/.test(u.pathname));
  if (stock) {
    e.respondWith(caches.open('gymstock-2').then(c => c.match(r.url).then(hit => hit || fetch(r.url, { mode: 'cors' }).then(res => { if (res.ok) c.put(r.url, res.clone()); return res; }).catch(() => fetch(r)))));
    return;
  }
  if (u.origin !== location.origin && !font) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put('./', c)); return res; })
      .catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); } return res; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});
