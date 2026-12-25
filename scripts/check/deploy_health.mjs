// Deploy health check (redesign step 7): is the deployed site public, do its pages load, and does each API endpoint
// answer, refuse by design, or say it is not configured? Writes docs/evidence/deploy.json and prints a table.
//
//   npm run check:deploy                     the public production URL below
//   npm run check:deploy -- https://other.url
// With Playwright installed (npm i --no-save playwright) it also loads the main pages headless at 390×844 and
// records console errors. It sends one short question to each AI endpoint, so a configured run uses a little quota.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const BASE = (process.argv[2] ?? 'https://agroscongress.vercel.app').replace(/\/$/, '');
const PAGES = ['/', '/farmer', '/farmer/impact', '/officer', '/officer/triage', '/login'];
const SILENT_WAV = 'UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; // a 0-sample WAV, for transcribe

// What each endpoint is sent, and which answers count as working, refused on purpose, or not set up.
const API = [
  { path: '/api/agent', body: { role: 'farmer', lang: 'en', message: 'Should I irrigate this week?', data: {} } },
  { path: '/api/doctor', body: { lang: 'en', crop: 'boro', symptoms: ['blast'], note: 'spots on leaves' } },
  { path: '/api/tts', body: { text: 'Hello', lang: 'en' } },
  { path: '/api/transcribe', body: { audio: SILENT_WAV, mime: 'audio/wav', lang: 'bn', consent: true } },
  { path: '/api/plans', body: null, expect503: 'guarded until real server-side auth exists (api/_runtime.js)' },
  { path: '/api/messages', body: null, expect503: 'guarded until real server-side auth exists (api/_runtime.js)' },
];

const t = (ms) => ({ signal: AbortSignal.timeout(ms), redirect: 'manual' });
const out = { url: BASE, run: new Date().toISOString(), public: null, pages: [], api: [] };

const home = await fetch(`${BASE}/`, t(20000)).catch((e) => ({ status: 0, err: e.message, headers: new Headers() }));
const loc = home.headers.get('location') ?? '';
out.public = home.status === 200;
out.publicNote = home.status === 200 ? 'open to anyone' : /sso-api|vercel\.com\/login/.test(loc) ? 'behind Vercel login (deployment protection)' : `HTTP ${home.status}`;
console.log(`Site ${BASE}: ${out.publicNote}`);

for (const a of API) {
  let status = 0, error = null;
  try {
    const r = await fetch(`${BASE}${a.path}`, { ...t(60000), method: a.body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: a.body ? JSON.stringify(a.body) : undefined });
    status = r.status;
    const j = await r.json().catch(() => null);
    error = j?.error ?? null;
  } catch (e) { error = e.message; }
  const verdict = a.expect503 ? (status === 503 ? `ok: ${a.expect503}` : `**unexpected ${status}**: should stay 503`)
    : status === 200 ? 'working'
      : status === 503 && /not configured/.test(error ?? '') ? 'not configured (no key on this project)'
        : status === 503 ? `unavailable: ${error}`
          : status === 400 || status === 422 ? `answers (rejected the test input: ${error})`
            : `HTTP ${status}${error ? `: ${error}` : ''}`;
  out.api.push({ path: a.path, status, error, verdict });
  console.log(`${a.path.padEnd(16)} ${String(status).padEnd(4)} ${verdict}`);
}

let chromium = null;
try { ({ chromium } = await import('playwright')); } catch { /* optional */ }
if (chromium && out.public) {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  let errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  for (const path of PAGES) {
    errs = [];
    await p.goto(`${BASE}/#${path}`, { waitUntil: 'load', timeout: 60000 }).catch((e) => errs.push(e.message.slice(0, 160)));
    await p.waitForTimeout(4000);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, chars: (document.querySelector('main') ?? document.body).innerText.trim().length })).catch(() => ({}));
    out.pages.push({ path, errors: errs, overflow: m.sw > m.w + 1, textChars: m.chars ?? 0 });
    console.log(`${errs.length || m.sw > m.w + 1 || !(m.chars > 200) ? '✗' : '✓'} page ${path}${errs.length ? ` (${errs[0]})` : ''}`);
  }
  await b.close();
} else if (!chromium) console.log('Pages not loaded in a browser: npm i --no-save playwright to include them.');

mkdirSync(new URL('docs/evidence/', ROOT), { recursive: true });
const FILE = new URL('docs/evidence/deploy.json', ROOT);
const prev = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null;
writeFileSync(FILE, JSON.stringify({ ...out, history: [...(prev?.history ?? []), { run: out.run, url: BASE, public: out.public, api: Object.fromEntries(out.api.map((a) => [a.path, a.status])) }] }, null, 1) + '\n');
