const CACHE_NAME = 'temple-dash-v6';
const ASSETS = [
  './',
  './index.html',
  './style.css?v=6',
  './manifest.json',
  './js/account.js?v=6',
  './js/engine3d.js?v=6',
  './js/audio.js?v=6',
  './js/world.js?v=6',
  './js/game.js?v=6',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
