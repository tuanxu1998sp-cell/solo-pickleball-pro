const CACHE_NAME = 'solo-pickleball-pro-v20';
const APP_ASSETS = [
  './',
  './index.html',
  './style.css?v=pro20',
  './js/constants.js?v=pro20',
  './js/utils.js?v=pro20',
  './js/state.js?v=pro20',
  './js/rules.js?v=pro20',
  './js/audio.js?v=pro20',
  './js/court-cache.js?v=pro20',
  './js/vfx.js?v=pro20',
  './js/physics.js?v=pro20',
  './js/shot-logic.js?v=pro20',
  './js/ai.js?v=pro20',
  './js/network.js?v=pro20',
  './js/renderer-entities.js?v=pro20',
  './js/renderer.js?v=pro20',
  './js/ui.js?v=pro20',
  './game.js?v=pro20',
  './manifest.webmanifest',
  './icon.svg',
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

// Network-first strategy: always fetches latest updates online, falls back to cache offline!
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
