/**
 * Possum Print — Offline-First Service Worker
 * Precaches the entire static shell, bundled WOFF2 fonts, SVG mascot/icons,
 * and printer protocol files so the studio works 100% offline after first load.
 */

const CACHE_VERSION = 'possum-print-v9';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/fonts.css',
  './css/tokens.css',
  './css/app.css',
  './assets/icons/mascot.svg',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/fonts/fredoka-600.woff2',
  './assets/fonts/fredoka-700.woff2',
  './assets/fonts/nunito-600.woff2',
  './assets/fonts/nunito-800.woff2',
  './assets/fonts/bangers-400.woff2',
  './assets/fonts/patrick-hand-400.woff2',
  './assets/fonts/silkscreen-400.woff2',
  './js/app.js',
  './js/brand.js',
  './js/guardrails.js',
  './js/sound.js',
  './js/storage.js',
  './js/native/platform.js',
  './js/printer/ble.js',
  './js/printer/native-ble.js',
  './js/printer/constants.js',
  './js/printer/printer.js',
  './js/printer/printers.json',
  './js/printer/t02.js',
  './js/imaging/dither.js',
  './js/imaging/raster.js',
  './js/content/stickers.js',
  './js/content/frames.js',
  './js/content/activities.js',
  './js/ui/icons.js',
  './js/ui/top-bar.js',
  './js/ui/preview-modal.js',
  './js/ui/parent-drawer.js',
  './js/ui/sticker-box.js',
  './js/ui/sticker-library.js',
  './js/modes/doodle.js',
  './js/modes/stickers.js',
  './js/modes/photobooth.js',
  './js/modes/badges.js',
  './js/modes/activities.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // Navigation requests: serve cached index.html offline, refresh in background
  if (request.mode === 'navigate') {
    const cachedPromise = caches.match('./index.html');
    const networkFetch = fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          return caches
            .open(CACHE_VERSION)
            .then((cache) => cache.put('./index.html', copy))
            .catch(() => {})
            .then(() => response);
        }
        return response;
      })
      .catch(() => null);

    event.waitUntil(networkFetch);
    event.respondWith(
      cachedPromise.then(
        (cached) =>
          cached ||
          networkFetch.then(
            (response) =>
              response ||
              new Response('Offline', {
                status: 503,
                statusText: 'Offline',
                headers: { 'Content-Type': 'text/plain; charset=utf-8' },
              })
          )
      )
    );
    return;
  }

  // Static assets: cache-first, falling back to network and updating cache
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            return caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(request, copy))
              .catch(() => {})
              .then(() => response);
          }
          return response;
        })
        .catch(() => new Response('Offline', { status: 503, statusText: 'Offline' }));
    })
  );
});
