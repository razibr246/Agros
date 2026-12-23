// Agros offline support: after the first visit the app opens without internet.
// - The page itself: network first (so updates arrive), the saved copy when offline.
// - Built files in assets/ (their names change with every build): saved on first use, then served from the cache.
// Live data (weather, NASA, map tiles) is not cached here; the app already falls back to saved data for those.
const CACHE = 'agrovision-v3';
const SCOPE = new URL(self.registration.scope).pathname;
const SHELL = [SCOPE, `${SCOPE}index.html`];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  // The page and every built file it names (entry script, styles, preloaded chunks), so a reload offline works.
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(SHELL);
    const html = await (await c.match(`${SCOPE}index.html`))?.text() ?? '';
    const assets = [...new Set([...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => `${SCOPE}${m[1]}`))];
    await c.addAll(assets);
  }).catch(() => {}));
});

// Files the first visit loaded before this worker was running (sent by main.jsx): only the app's own built files.
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'cache-assets' || !Array.isArray(e.data.urls)) return;
  const own = e.data.urls.filter((u) => { try { const x = new URL(u); return x.origin === self.location.origin && x.pathname.startsWith(`${SCOPE}assets/`); } catch { return false; } });
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(own.map((u) => c.match(u, { ignoreVary: true }).then((hit) => hit || c.add(u).catch(() => {}))))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// The crop doctor's on-phone photo model and its runtime: saved the first time they are used, so the photo check
// works later in airplane mode. Only the model folder, the runtime in vendor/ort/ and its pinned build on jsDelivr.
const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@';
function cacheFirst(req) {
  return caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy).then(() => dropOlder(c, req.url))); }
    return res;
  }));
}
// A model's address carries its version (?v=...): once the new file is saved, the older ones of the same name go.
async function dropOlder(c, url) {
  const now = new URL(url);
  if (!now.search) return;
  for (const k of await c.keys()) { const u = new URL(k.url); if (u.origin === now.origin && u.pathname === now.pathname && u.search !== now.search) await c.delete(k); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (req.url.startsWith(ORT_CDN) || (url.origin === self.location.origin && (url.pathname.startsWith(`${SCOPE}models/doctor/`) || url.pathname.startsWith(`${SCOPE}vendor/ort/`)))) {
    e.respondWith(cacheFirst(req));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Only the app's own page; other pages on the site (the radar under /radar/) are left alone.
  if (req.mode === 'navigate' && SHELL.includes(url.pathname)) {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(`${SCOPE}index.html`, copy)); }
      return res;
    }).catch(() => caches.match(`${SCOPE}index.html`)));
    return;
  }
  if (url.pathname.startsWith(`${SCOPE}assets/`)) {
    // ignoreVary: servers send Vary: Origin, and a module script's request carries an Origin header the saved copy lacks.
    e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});
