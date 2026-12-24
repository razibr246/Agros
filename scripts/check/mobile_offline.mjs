// Mobile and offline run (redesign step 6): serves the production build, opens the main pages at a phone size
// (390×844) in headless Chromium, records console errors and sideways scroll, then stops the server and reloads
// pages from the service worker to see which open offline. Writes docs/evidence/mobile.json for
// scripts/build/evidence.mjs.
//
//   npm run build && npm run check:mobile
// Needs Playwright, which is not a project dependency: npm i --no-save playwright && npx playwright install chromium
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const PORT = 4318;
const BASE = `http://localhost:${PORT}/`;
const PAGES = ['/', '/login', '/farmer', '/farmer/plan', '/business', '/farmer/impact', '/farmer/support', '/officer', '/officer/triage', '/officer/alerts', '/officer/requests'];
const OFFLINE = ['/', '/farmer', '/officer/triage'];
// Network noise that is not a page fault: map tiles and live forecasts can fail on a slow link, and these are logged
// by the browser rather than the app.
const NOISE = /Failed to load resource|net::ERR_|tile|favicon/i;

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('Playwright is not installed: npm i --no-save playwright && npx playwright install chromium');
  process.exit(2);
}
if (!existsSync(new URL('dist/index.html', ROOT))) { console.error('No build: run npm run build first'); process.exit(2); }

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* starting */ } await wait(500); }

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
let errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !NOISE.test(m.text())) errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));

const pages = [];
for (const path of PAGES) {
  errors = [];
  await page.goto(`${BASE}#${path}`, { waitUntil: 'load' });
  await wait(4000);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth, text: (document.querySelector('main') ?? document.body).innerText.trim().length }));
  pages.push({ path, errors: [...errors], overflow: m.sw > m.w + 1, scrollWidth: m.sw, textChars: m.text });
  console.log(`${errors.length || m.sw > m.w + 1 ? '✗' : '✓'} ${path}${errors.length ? ` (${errors.length} errors)` : ''}${m.sw > m.w + 1 ? ` (scroll width ${m.sw})` : ''}`);
}

// Offline: let the service worker take over, stop the server, reload.
await page.goto(`${BASE}#/`, { waitUntil: 'load' });
await page.evaluate(() => navigator.serviceWorker?.ready);
await wait(3000);
server.kill();
await wait(1500);
const offline = [];
for (const path of OFFLINE) {
  let ok = false, chars = 0, sample = '';
  try {
    await page.goto(`${BASE}#${path}`, { waitUntil: 'load', timeout: 15000 });
    await wait(3000);
    sample = await page.evaluate(() => (document.querySelector('main') ?? document.body).innerText.trim());
    chars = sample.length;
    ok = chars > 200;
  } catch { ok = false; }
  offline.push({ path, ok, textChars: chars, ...(ok ? {} : { shown: sample.slice(0, 200) }) });
  console.log(`${ok ? '✓' : '✗'} offline ${path}`);
}
await browser.close();

mkdirSync(new URL('docs/evidence/', ROOT), { recursive: true });
const OUT = new URL('docs/evidence/mobile.json', ROOT);
// Every run is kept (one line each), so an intermittent failure stays on the record.
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
const run = new Date().toISOString();
const line = { run, pagesClean: pages.filter((p) => !p.errors.length && !p.overflow).length, pages: pages.length, offlineOk: offline.filter((p) => p.ok).length, offline: offline.length, failed: [...pages.filter((p) => p.errors.length || p.overflow).map((p) => p.path), ...offline.filter((p) => !p.ok).map((p) => `offline ${p.path}`)] };
writeFileSync(OUT, JSON.stringify({ run, viewport: '390×844', browser: `Chromium ${browser.version()}`, pages, offline, history: [...(prev?.history ?? []), line] }, null, 1) + '\n');
