// Service Worker for ELEMENTA Offline Gameplay
// High-Reliability Dynamic Runtime Cache for GDPT 2018 Classroom Environments
const CACHE_NAME = 'elementa-v4.0';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Use map and catch to allow successful install even if relative or root path variant 404s
      return Promise.all(
        PRECACHE_ASSETS.map((asset) =>
          cache.add(asset).catch(() => {
            // Silently skip variant that does not match host structure
          })
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Only handle GET requests
  if (e.request.method !== 'GET') return;

  let url;
  try {
    url = new URL(e.request.url);
  } catch {
    return;
  }

  // Never intercept WebSocket upgrades, non-HTTP(S) schemes, API routes, or health probes
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/ws') ||
    url.pathname === '/healthz'
  ) {
    return;
  }

  // Bypass Upgrade: websocket requests regardless of path
  if (e.request.headers.get('upgrade') === 'websocket') return;

  e.respondWith(
    caches.match(e.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(e.request)
        .then((networkResponse) => {
          // Cache successful responses for same-origin or CORS assets
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            (networkResponse.type === 'basic' || networkResponse.type === 'cors')
          ) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(e.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // If offline and requesting navigation, return index.html
          if (e.request.mode === 'navigate') {
            return caches.match('./index.html').then((res) => res || caches.match('/index.html'));
          }
          return caches.match(e.request);
        });
    })
  );
});
