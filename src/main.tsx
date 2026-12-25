import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { restorePersistedTheme } from './vfx/themeRegistry';
import './index.css';

// Apply persisted UI theme variables before first render to prevent theme flash
restorePersistedTheme();

// Actively remove legacy Cache-First Service Workers & purge stale caches so Render deploys
// never serve outdated HTML pointing to deleted hashed CSS/JS assets.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(registrations.map((reg) => reg.unregister().catch(() => false))),
      )
      .catch(() => {});

    if ('caches' in window) {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
        .catch(() => {});
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
