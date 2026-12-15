// Service worker: bewaart het spel op het apparaat, zodat het ook zonder internet start.
// Verhoog VERSION bij elke nieuwe versie van het spel, dan haalt het apparaat de nieuwe bestanden op.
const VERSION = 'tt-v19';
const CORE = [
  './', './index.html', './engine.js', './bot.js', './lessons.js', './i18n.js', './net.js', './count.js', './manifest.webmanifest',
  './assets/trictrac_set.gltf.json', './assets/background.jpg', './assets/lion.gif', './assets/leaf.gif',
  './assets/emblem_lion_black.png', './assets/emblem_lion_white.png', './assets/emblem_leaf_black.png', './assets/emblem_leaf_white.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon.png',
];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.core.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/+esm',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(CORE);
    await Promise.all(LIBS.map((u) => c.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Eigen bestanden: eerst het netwerk (altijd de nieuwste versie), anders uit de opslag.
// Three.js en lettertypes van buiten: eerst uit de opslag, anders ophalen en bewaren.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const lib = /cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(url.host);
  if (!own && !lib) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    if (lib) {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }
    try {
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
