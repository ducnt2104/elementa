// Self-Healing Cleanup Service Worker (v6.0)
// Automatically rescues browsers trapped by legacy Cache-First SW (`elementa-v4.0`)
// that served stale index.html pointing to deleted CSS hashes after Render redeploys.
// Actions on activation: purge ALL caches -> claim clients -> unregister SW -> reload open tabs.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        // ignore cache API restrictions
      }

      try {
        await self.clients.claim();
      } catch {
        // ignore claim errors
      }

      let openClients = [];
      try {
        openClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      } catch {
        openClients = [];
      }

      try {
        await self.registration.unregister();
      } catch {
        // ignore unregister errors
      }

      for (const client of openClients) {
        if (client && typeof client.navigate === 'function') {
          try {
            await client.navigate(client.url);
          } catch {
            // ignore navigation errors on closing tabs
          }
        }
      }
    })()
  );
});

// Never intercept or serve stale cache while waiting to unregister
self.addEventListener('fetch', () => {
  // Pass directly through to the network
});
