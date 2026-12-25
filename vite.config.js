import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROJECT_NAME, PROJECT_DESCRIPTION } from './src/config/brand.js';

// Fills %PROJECT_NAME% / %PROJECT_DESCRIPTION% in index.html from src/config/brand.js, and the social-preview URLs.
// Link previews need an absolute address: SITE_URL if set (e.g. https://agros.example), otherwise Vercel's
// VERCEL_PROJECT_PRODUCTION_URL (set at build, a bare domain). With neither, the og:url / og:image tags are left out
// rather than written with a relative path crawlers ignore. The image is public/og-image.png (scripts/build/brand/icons.html).
const SITE_URL = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, '');
const socialUrls = SITE_URL ? [
  `<meta property="og:url" content="${SITE_URL}/" />`,
  `<link rel="canonical" href="${SITE_URL}/" />`,
  `<meta property="og:image" content="${SITE_URL}/og-image.png" />`,
  '<meta property="og:image:width" content="1200" />',
  '<meta property="og:image:height" content="630" />',
  `<meta property="og:image:alt" content="${PROJECT_NAME}: the sun rising behind an A made of two field rows" />`,
  `<meta name="twitter:image" content="${SITE_URL}/og-image.png" />`,
].join('\n    ') : '';
const brandHtml = () => ({
  name: 'brand-html',
  transformIndexHtml: (html) => html.replaceAll('%PROJECT_NAME%', PROJECT_NAME).replaceAll('%PROJECT_DESCRIPTION%', PROJECT_DESCRIPTION)
    .replace('<!--%SOCIAL_URLS%-->', socialUrls),
});

// public/radar/ is a copy of the radar project, including its .git history. Vite copies public/ as is, so take the
// .git folder back out of the build output: it must never be published.
const dropGitHistory = () => {
  let out = 'dist';
  return {
    name: 'drop-git-history',
    apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() { rmSync(resolve(out, 'radar/.git'), { recursive: true, force: true }); },
  };
};

// npm run dev: a stand-in for api/plans.js with an in-memory board, so the shared plan board can be tried across
// browser tabs without Upstash. Same checks as the real function; the board is forgotten when the dev server stops.
const devPlansApi = () => ({
  name: 'dev-plans-api',
  apply: 'serve',
  configureServer(server) {
    const board = new Map();
    server.middlewares.use('/api/plans', async (req, res) => {
      const { clean } = await import('./api/plans.js');
      const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
      if (req.method === 'GET') return send(200, { plans: [...board.values()], at: Date.now() });
      if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
      let raw = '';
      for await (const c of req) raw += c;
      let body;
      try { body = JSON.parse(raw || '{}'); } catch { return send(400, { error: 'bad json' }); }
      const plan = clean(body.plan, Number(body.season) || 2027);
      if (!plan) return send(400, { error: 'invalid plan' });
      board.set(plan.plot_id, plan);
      return send(200, { ok: true, plan });
    });
  },
});

// npm run dev: an in-memory stand-in for api/messages.js (same checks), so officer → farmer messages can be tried
// across two tabs (officer in one, farmer in the other).
const devMessagesApi = () => ({
  name: 'dev-messages-api',
  apply: 'serve',
  configureServer(server) {
    const box = new Map(); // farmerId -> Map(id -> message)
    server.middlewares.use('/api/messages', async (req, res) => {
      const { cleanAdv } = await import('./api/messages.js');
      const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
      if (req.method === 'GET') {
        const to = new URL(req.url, 'http://x').searchParams.get('to') || '';
        return send(200, { messages: [...(box.get(to)?.values() ?? [])].map((m) => ({ ...m, to: [to] })).sort((a, b) => b.sent - a.sent), at: Date.now() });
      }
      if (req.method !== 'POST') return send(405, { error: 'method not allowed' });
      let raw = '';
      for await (const c of req) raw += c;
      let body;
      try { body = JSON.parse(raw || '{}'); } catch { return send(400, { error: 'bad json' }); }
      const adv = cleanAdv(body.adv);
      if (!adv) return send(400, { error: 'invalid message' });
      const { to, ...rest } = adv;
      for (const f of to) { if (!box.has(f)) box.set(f, new Map()); box.get(f).set(adv.id, rest); }
      return send(200, { ok: true, n: to.length });
    });
  },
});

// npm run dev: serves api/doctor.js and api/agent.js themselves (the real AI call), reading GEMINI_API_KEY (or ANTHROPIC_API_KEY) from .env.local.
// Without a key it answers 503, just like the deployed function, and the page says the AI doctor is off.
const devDoctorApi = (env) => ({
  name: 'dev-doctor-api',
  apply: 'serve',
  configureServer(server) {
    for (const k of ['GEMINI_API_KEY', 'GEMINI_API_KEYS', 'GEMINI_MODEL', 'GEMINI_AGENT_MODEL', 'GEMINI_DEEP_MODEL', 'GEMINI_TTS_MODEL', 'GEMINI_TTS_VOICE', 'GEMINI_TTS_VOICES_BN', 'GEMINI_TTS_VOICE_BN', 'GEMINI_TTS_VOICE_EN', 'ANTHROPIC_API_KEY', 'ANTHROPIC_DEEP_MODEL', 'GROQ_API_KEY', 'HF_TOKEN', 'HF_AGENT_MODEL', 'META_API_KEYS', 'META_AGENT_MODEL', 'AGENT_PROVIDER_HEDGE_MS', 'HF_AGENT_MODELS', 'CHAKRA_COUNCIL', 'CHAKRA_MEMBERS', 'AGROS_LLM_URL', 'AGROS_LLM_MODEL', 'AGROS_LLM_KEY']) if (env[k] && !process.env[k]) process.env[k] = env[k];
    // api/agent.js (Chakra Agent), api/tts.js (its natural voice) and api/transcribe.js (call notes, also GROQ_API_KEY)
    // are served the same way, with the same keys.
    for (const name of ['doctor', 'agent', 'tts', 'transcribe', 'mcp', 'mcp-gateway', 'brief']) server.middlewares.use(`/api/${name}`, async (req, res) => {
      const { default: handler } = await import(`./api/${name}.js`);
      let raw = '';
      for await (const c of req) raw += c;
      const out = { statusCode: 200, setHeader: (k, v) => res.setHeader(k, v), status(c) { this.statusCode = c; return this; }, json(b) { res.statusCode = this.statusCode; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); }, write(b) { res.statusCode = this.statusCode; return res.write(b); }, destroy(e) { res.destroy(e); }, end() { res.statusCode = this.statusCode; res.end(); } };
      let body = {};
      try { body = JSON.parse(raw || '{}'); } catch { /* handler reports it */ }
      await handler({ method: req.method, body, query: {} }, out);
    });
  },
});

// /api/accounts in dev: like the others, but it needs the request's headers (the session cookie) and query string,
// and it sets a cookie. Without DATABASE_URL it keeps accounts in memory (mode dev-memory), lost on restart.
const devAccountsApi = (env) => ({
  name: 'dev-accounts-api',
  apply: 'serve',
  configureServer(server) {
    for (const k of ['NASA_API_KEY', 'DATABASE_URL', 'AGROS_SESSION_SECRET', 'N8N_WEBHOOK_URL', 'N8N_WEBHOOK_SECRET', 'ZAPIER_WEBHOOK_URL', 'AGROS_N8N_BOT_SECRET', 'TELEGRAM_BOT_USERNAME', 'SMS_GATE_URL', 'SMS_GATE_USER', 'SMS_GATE_PASSWORD', 'BULKSMSBD_API_KEY', 'BULKSMSBD_SENDER_ID', 'SMS_ALLOW_ONLY', 'RESEND_API_KEY', 'OTP_EMAIL_FROM', 'OTP_DAILY_MAX']) if (env[k] && !process.env[k]) process.env[k] = env[k];
    // /api/accounts and /api/trade share one in-memory store in dev (api/_accounts.js devStore), so records see accounts.
    for (const [route, file] of [
      ['/api/accounts', './api/_accounts.js'],
      ['/api/trade', './api/_trade.js'],
      ['/api/land', './api/land.js'],
      ['/api/bazar', './api/_bazar.js'],
      ['/api/agents', './api/_agents.js'],
      ['/api/health', './api/_health.js'],
      ['/api/secondlook', './api/_secondlook.js'],
      ['/api/sms', './api/_sms.js'],
      ['/api/anchor', './api/_anchor.js'],
      ['/api/connect', './api/_connect.js'],
      ['/api/memory', './api/_memory.js'],
      ['/api/gps', './api/_gps.js'],
      ['/api/track', './api/_track.js'],
      ['/api/n8n', './api/_n8n.js'],
      ['/api/zapier', './api/_zapier.js'],
      ['/api/users', './api/_users.js'],
      ['/api/market', './api/_market.js'],
      ['/api/community', './api/_community.js'],
      ['/api/escrow', './api/_escrow.js'],
      ['/api/analytics', './api/_analytics.js'],
      ['/api/platform', './api/platform.js'],
    ]) {
      server.middlewares.use(route, async (req, res) => {
        // Resolve from this config's own folder: Vite runs a bundled copy from node_modules/.vite-temp, where a bare
        // './api/...' would point at the wrong place (ERR_MODULE_NOT_FOUND). Vite keeps import.meta.url as the original file.
        const { default: handler } = await import(/* @vite-ignore */ new URL(file, import.meta.url).href);
        let raw = '';
        for await (const c of req) raw += c;
        const query = Object.fromEntries(new URL(req.url, 'http://dev').searchParams);
        const out = { statusCode: 200, setHeader: (k, v) => res.setHeader(k, v), status(c) { this.statusCode = c; return this; }, json(b) { res.statusCode = this.statusCode; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); } };
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch { body = raw; }
        await handler({ method: req.method, body, query, headers: req.headers }, out);
      });
    }
  },
});

// The upazila climate files keep every NASA POWER series that was fetched (humidity and solar radiation too),
// and climate/VPD/ET calculations may read rh and srad as well as temperature and rain.
export const CLIMATE_IN_APP = new Set(['provenance', 'start', 'tmax', 'tmin', 'prec', 'rh', 'srad', 'prec_imerg']);
const slimClimate = () => ({
  name: 'slim-climate',
  enforce: 'pre',
  transform(code, id) {
    if (!/[\\/]src[\\/]data[\\/]climate[\\/]climate_[a-z]+\.json$/.test(id)) return null;
    const j = JSON.parse(code);
    return { code: JSON.stringify(Object.fromEntries(Object.entries(j).filter(([k]) => CLIMATE_IN_APP.has(k)))), map: null };
  },
});

// First paint: the app waits for Godagari's NASA climate (bootClimate in main.jsx) before it renders, and the hero
// text needs the Latin Inter font. Both are only discovered after the main script has run, one round trip late, so
// the built index.html preloads them next to the main script instead.
const preloadFirstPaint = () => ({
  name: 'preload-first-paint',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      if (!bundle) return html;
      const tags = [];
      for (const [name, out] of Object.entries(bundle)) {
        if (out.type === 'chunk' && /climate_godagari/.test(name)) tags.push({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${name}` }, injectTo: 'head' });
        if (out.type === 'asset' && /(inter-latin-opsz-normal|schibsted-grotesk-latin-wght-normal).*\.woff2$/.test(name)) tags.push({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `./${name}` }, injectTo: 'head' });
      }
      return tags;
    },
  },
});

// npm run build        -> static site in dist/ (hash routing, works on any static host)
// npm run build:single -> inline app JS/CSS in one HTML; public assets and the MapLibre worker remain alongside it
const manualChunks = (id) => {
  if (!id.includes('node_modules')) return undefined;
  const norm = id.replace(/\\/g, '/');
  if (norm.includes('/node_modules/three/')) return 'vendor-three';
  if (norm.includes('/node_modules/maplibre-gl/')) return 'vendor-maplibre';
  if (norm.includes('/node_modules/leaflet/') || norm.includes('/node_modules/react-leaflet/') || norm.includes('/node_modules/@react-leaflet/') || norm.includes('/node_modules/@maplibre/')) return 'vendor-leaflet';
  if (norm.includes('/node_modules/recharts/') || norm.includes('/node_modules/victory-vendor/') || norm.includes('/node_modules/d3-') || norm.includes('/node_modules/react-smooth/')) return 'vendor-charts';
  if (norm.includes('/node_modules/lucide-react/')) return 'vendor-icons';
  if (norm.includes('/node_modules/@auth0/')) return 'vendor-auth';
  if (norm.includes('/node_modules/react/') || norm.includes('/node_modules/react-dom/') || norm.includes('/node_modules/react-router') || norm.includes('/node_modules/scheduler/') || norm.includes('/node_modules/use-sync-external-store/')) return 'vendor-react';
  return undefined;
};

// One dev server per project folder. A second `npm run dev` used to start on 5174 and rebuild the shared package
// cache (node_modules/.vite/deps), which broke every tab open on 5173 ("a new version of the app is here").
// strictPort makes it stop with "Port 5173 is already in use" instead; a server started on purpose on another port
// (`npm run dev -- --port 5180`) keeps its own cache folder, so it cannot rewrite the first server's files.
const DEV_PORT = 5173;
const cliPort = (() => {
  const a = process.argv;
  const i = a.indexOf('--port');
  const v = i >= 0 ? a[i + 1] : a.find((x) => x.startsWith('--port='))?.slice(7);
  return v ? Number(v) : null;
})();

export default defineConfig(({ mode }) => ({
  plugins: [slimClimate(), react(), tailwindcss(), brandHtml(), preloadFirstPaint(), dropGitHistory(), devPlansApi(), devMessagesApi(), devDoctorApi(loadEnv(mode, process.cwd(), '')), devAccountsApi(loadEnv(mode, process.cwd(), '')), ...(mode === 'single' ? [viteSingleFile()] : [])],
  base: './',
  server: { port: DEV_PORT, strictPort: true },
  cacheDir: cliPort && cliPort !== DEV_PORT ? `node_modules/.vite-${cliPort}` : 'node_modules/.vite',
  build: mode === 'single'
    ? { outDir: 'dist-single', chunkSizeWarningLimit: 6000 }
    : {
        chunkSizeWarningLimit: 1500,
        rollupOptions: {
          output: { manualChunks },
        },
      },
}));
