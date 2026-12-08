import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './core/ui/elder.css';
import { App } from './App';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('ERR_ROOT_MISSING');

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const isCapacitor = 'Capacitor' in window;
if (import.meta.env.PROD && !isCapacitor && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
