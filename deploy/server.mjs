// Agros without Vercel: serves dist/ and the api/ functions from one Node process, for Docker and Kubernetes.
// Rewrites and headers come from vercel.json, so both hosts follow the same rules. Guide: docs/DEPLOYMENT.md
import { createServer } from 'node:http';
import { createReadStream, readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('..', import.meta.url));
const MAX_BODY = 4.5 * 1024 * 1024; // the same limit as a Vercel function
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', geojson: 'application/geo+json', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8',
  xml: 'application/xml', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif',
  ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', wasm: 'application/wasm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
  mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf', glb: 'model/gltf-binary', gltf: 'model/gltf+json',
};
const GZIP = new Set(['html', 'js', 'mjs', 'css', 'json', 'geojson', 'webmanifest', 'txt', 'xml', 'svg', 'wasm']);

/** The caller's address. Headers a visitor can write themselves are never believed; a proxy's are, only when told to. */
export function clientIp(req, trustProxy) {
  const hop = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() : '';
  return hop || req.socket.remoteAddress || '';
}

export function createApp({ root = HERE, dist = join(root, 'dist'), trustProxy = process.env.TRUST_PROXY === '1' } = {}) {
  const conf = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
  const rewrites = new Map(conf.rewrites.map((r) => [r.source, r.destination]));
  const rules = conf.headers.map((h) => ({ re: new RegExp(`^${h.source}$`), headers: h.headers }));
  const functions = new Set(readdirSync(join(root, 'api')).filter((f) => /^[a-z][\w-]*\.js$/.test(f) && !f.endsWith('.test.js')).map((f) => f.slice(0, -3)));

  const api = async (req, res, url) => {
    const target = new URL(rewrites.get(url.pathname) ?? url.pathname, 'http://local');
    const name = target.pathname.slice('/api/'.length);
    if (!functions.has(name)) { res.statusCode = 404; return res.end('{"error":"not found"}'); }
    const parts = []; let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY) { res.statusCode = 413; res.setHeader('Connection', 'close'); return res.end('{"error":"body too large"}'); }
      parts.push(c);
    }
    const raw = Buffer.concat(parts).toString('utf8');
    let body = raw || undefined;
    if (raw && /json/.test(req.headers['content-type'] ?? '')) { try { body = JSON.parse(raw); } catch { /* the function reports it */ } }
    const headers = { ...req.headers, 'x-vercel-forwarded-for': clientIp(req, trustProxy) };
    delete headers['x-real-ip'];
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (b) => { if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(b)); return res; };
    res.send = (b) => (b && typeof b === 'object' && !Buffer.isBuffer(b) ? res.json(b) : (res.end(b), res));
    const query = { ...Object.fromEntries(url.searchParams), ...Object.fromEntries(target.searchParams) };
    const { default: handler } = await import(pathToFileURL(join(root, 'api', `${name}.js`)).href);
    return handler({ method: req.method, url: req.url, headers, query, body, socket: req.socket }, res);
  };

  const file = (req, res, url) => {
    if (!['GET', 'HEAD'].includes(req.method)) { res.statusCode = 405; return res.end(); }
    const path = normalize(join(dist, decodeURIComponent(url.pathname)));
    let f = path;
    if (f !== dist && !f.startsWith(dist.endsWith(sep) ? dist : dist + sep)) { res.statusCode = 404; return res.end(); }
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) { res.statusCode = 404; return res.end('Not found'); }
    const s = statSync(f), ext = extname(f).slice(1).toLowerCase(), tag = `W/"${s.size.toString(16)}-${Math.floor(s.mtimeMs).toString(16)}"`;
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('ETag', tag);
    if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    if (req.headers['if-none-match'] === tag) { res.statusCode = 304; return res.end(); }
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    let from = 0, to = s.size - 1;
    res.setHeader('Accept-Ranges', 'bytes');
    if (range && (range[1] || range[2])) {
      from = range[1] ? Number(range[1]) : Math.max(0, s.size - Number(range[2]));
      to = range[1] && range[2] ? Math.min(Number(range[2]), s.size - 1) : s.size - 1;
      if (from > to) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${s.size}`); return res.end(); }
      res.statusCode = 206; res.setHeader('Content-Range', `bytes ${from}-${to}/${s.size}`);
    }
    const zip = !range && s.size > 1024 && GZIP.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    if (GZIP.has(ext)) res.setHeader('Vary', 'Accept-Encoding');
    if (zip) res.setHeader('Content-Encoding', 'gzip'); else res.setHeader('Content-Length', s.size ? to - from + 1 : 0);
    if (req.method === 'HEAD' || !s.size) return res.end();
    const chain = [createReadStream(f, { start: from, end: to }), ...(zip ? [createGzip({ level: 6 })] : []), res];
    return pipeline(chain, () => {}); // a visitor who leaves mid-download is not an error
  };

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      if (url.pathname === '/healthz') { res.setHeader('Content-Type', 'text/plain'); return res.end('ok'); }
      for (const r of rules) if (r.re.test(url.pathname)) for (const h of r.headers) res.setHeader(h.key, h.value);
      if (url.pathname.startsWith('/api/')) { res.setHeader('Cache-Control', 'no-store'); return await api(req, res, url); }
      return file(req, res, url);
    } catch (e) {
      const bad = e instanceof URIError || e?.code === 'ERR_INVALID_URL';
      if (!bad) console.error(req.method, String(req.url).split('?')[0], e?.message);
      if (!res.headersSent) { res.statusCode = bad ? 400 : 500; res.end('{"error":"server error"}'); } else res.destroy();
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 8080);
  const server = createApp().listen(port, () => console.log(`Agros on port ${port}`));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 20e3).unref(); });
}
