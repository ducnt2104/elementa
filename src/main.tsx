import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { restorePersistedTheme } from './vfx/themeRegistry';
import './index.css';

// Apply persisted UI theme variables before first render to prevent theme flash
restorePersistedTheme();

// PWA Service Worker Registration (root-anchored so sub-routes never break asset paths)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        void registration.update();
      })
      .catch((err) => {
        console.warn('Service Worker registration failed:', err);
      });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
