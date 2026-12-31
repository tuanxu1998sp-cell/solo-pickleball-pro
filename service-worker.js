const CACHE_NAME = 'solo-pickleball-pro-v67';
const APP_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './manifest.webmanifest',
  './style.css?v=pro67',
  './js/constants.js?v=pro67',
  './js/utils.js?v=pro67',
  './js/state.js?v=pro67',
  './js/rules.js?v=pro67',
  './js/audio.js?v=pro67',
  './js/court-cache.js?v=pro67',
  './js/vfx.js?v=pro67',
  './js/physics.js?v=pro67',
  './js/shot-logic.js?v=pro67',
  './js/ai.js?v=pro67',
  './js/network.js?v=pro67',
  './js/renderer-entities.js?v=pro67',
  './js/renderer.js?v=pro67',
  './js/ui-hud.js?v=pro67',
  './js/ui-controls.js?v=pro67',
  './js/ui-overlays.js?v=pro67',
  './js/ui-lobby.js?v=pro67',
  './js/ui.js?v=pro67',
  './game.js?v=pro67',
  './icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Network-first for HTML/CSS/JS (luôn ưu tiên bản mới nhất, tự fallback offline);
// Cache-first + background refresh cho icon ảnh tĩnh.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticIcon = /\.(png|svg|ico|webp)$/i.test(url.pathname);
  if (isStaticIcon) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const netFetch = fetch(event.request)
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return cached;
        })
      )
  );
});
