// Service Worker for ELEMENTA Production (Render Single-Port SPA + API)
// v5.0: Network-First for HTML/Navigations + Strict MIME Validation for CSS/JS/WASM
// Prevents stale index.html -> missing hashed CSS -> text/html fallback cache poisoning.
const CACHE_NAME = 'elementa-v5.0-rescue';
const PRECACHE_ASSETS = ['/manifest.json', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        PRECACHE_ASSETS.map((asset) => cache.add(asset).catch(() => undefined))
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isValidAssetResponse(pathname, response) {
  if (!response || response.status !== 200) return false;
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (pathname.endsWith('.css')) {
    return contentType.includes('text/css');
  }
  if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) {
    return contentType.includes('javascript') || contentType.includes('ecmascript');
  }
  if (pathname.endsWith('.wasm')) {
    return contentType.includes('application/wasm');
  }
  return true;
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/ws') ||
    url.pathname === '/healthz'
  ) {
    return;
  }
  if (event.request.headers.get('upgrade') === 'websocket') return;

  // Navigation & HTML documents: ALWAYS Network-First so new deployments load fresh CSS/JS hashes
  const isHtmlRequest =
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html');

  if (isHtmlRequest) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          const ct = (networkResponse.headers.get('content-type') || '').toLowerCase();
          if (networkResponse.status === 200 && ct.includes('text/html')) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Immutable fingerprinted assets (/assets/*): Cache-First with strict MIME validation
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse && isValidAssetResponse(url.pathname, cachedResponse)) {
          return cachedResponse;
        }
        return fetch(event.request).then((networkResponse) => {
          if (isValidAssetResponse(url.pathname, networkResponse)) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Other same-origin static files (icons, manifest): Stale-While-Revalidate
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
