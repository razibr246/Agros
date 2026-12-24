import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import AppError from './components/AppError';
import { initSentry } from './lib/sentry';
import { StoreProvider, bootClimate } from './store';
import { AppAuthProvider } from './auth/AuthProvider';
import { PostHarvestProvider } from './context/PostHarvestContext';
import { AccountsProvider } from './accounts/AccountsProvider';
import { InboxProvider } from './accounts/InboxProvider';
import { SupplyProvider } from './supply/SupplyProvider';
// Self-hosted fonts: Schibsted Grotesk, DM Serif Display, Instrument Serif italic, JetBrains Mono,
// Hind Siliguri, Noto Serif Bengali, Inter, and Noto Sans Bengali (offline-ready; only used alphabets download).
import '@fontsource-variable/inter/opsz.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource/dm-serif-display/400.css';
import '@fontsource/dm-serif-display/400-italic.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/500.css';
import '@fontsource/hind-siliguri/600.css';
import '@fontsource/hind-siliguri/700.css';
import '@fontsource/noto-serif-bengali/600.css';
import '@fontsource/noto-serif-bengali/700.css';
import '@fontsource-variable/noto-sans-bengali/index.css';
import './index.css';
import './components/nakshi/look-global.css';
import { STORAGE_PREFIX } from './config/brand';
// Optional Nakshi Field look, chosen on this device (components/nakshi/useLook.js).
try { if (localStorage.getItem(`${STORAGE_PREFIX}:look`) === 'nakshi') document.documentElement.classList.add('nk-look'); } catch { /* storage blocked */ }
// Each role's app sews in its own thread colour when the Nakshi look is on (look-global.css).
const NK_ROLE = { farmer: 'farmer', officer: 'officer', buyer: 'buyer', bazar: 'buyer', coldstore: 'coldstore', driver: 'driver', bank: 'bank', farm: 'games', kids: 'games', games: 'games', team: 'team', credits: 'team' };
const nkRole = () => { const seg = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || '').toLowerCase(); document.documentElement.dataset.nkRole = NK_ROLE[seg] ?? 'public'; };
nkRole(); window.addEventListener('hashchange', nkRole);

initSentry();

// Hash routing works on any static host (and offline from a single file) without server rewrites.
// The default farmer's NASA climate (Godagari) arrives first; other upazilas load when they are needed.
const render = () => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppError>
      <HashRouter>
        <AppAuthProvider>
          <StoreProvider>
            <PostHarvestProvider>
              <AccountsProvider>
                <InboxProvider>
                  <SupplyProvider>
                    <App />
                  </SupplyProvider>
                </InboxProvider>
              </AccountsProvider>
            </PostHarvestProvider>
          </StoreProvider>
        </AppAuthProvider>
      </HashRouter>
    </AppError>
  </StrictMode>,
);
bootClimate().then(render, render);

// Offline support for the built site (not in development, and not when opened as a single file from disk).
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    // The files this first visit loaded before the worker existed: hand their addresses over so they are saved too.
    // Page chunks loaded later are reported as they arrive (the worker skips files it already has).
    const own = (list) => list.map((e) => e.name).filter((u) => u.startsWith(location.origin) && u.includes('/assets/'));
    navigator.serviceWorker.ready.then((reg) => {
      const send = (urls) => urls.length && reg.active?.postMessage({ type: 'cache-assets', urls });
      send(own(performance.getEntriesByType('resource')));
      try { new PerformanceObserver((l) => send(own(l.getEntries()))).observe({ type: 'resource', buffered: false }); } catch { /* older browsers */ }
    }).catch(() => {});
  });
}
