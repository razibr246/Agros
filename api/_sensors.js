import { createHmac, timingSafeEqual } from 'node:crypto';
import { isHostedRuntime } from './_runtime.js';
import { consumeRateLimit } from './_rateLimit.js';
import { parseMessage } from '../src/engine/sensors.js';

// Field sensor nodes (firmware/agros-field-node) post here. Each message is the node's JSON (see src/engine/sensors.js),
// sent as text/plain so the exact bytes can be checked, with two headers:
//   X-Agros-Device: <device id>         X-Agros-Sig: hex HMAC-SHA256(body) under that device's key
// Device keys live only in the server's environment: SENSOR_DEVICE_KEYS="AGR-0001:<64 hex>,AGR-0002:<64 hex>"
// (.env.local in development, Vercel project settings in production); never in the repo or the browser.
// A message is kept only when the device is known, the signature matches, the body parses, the device id inside
// matches the header, and its counter is above the last one stored (so a captured message cannot be replayed).
// Storage: Upstash Redis (KV_REST_API_URL/_TOKEN), the last 2880 messages per node (30 days at 15 minutes); in local
// development without it, memory. Reading back (GET) is refused on hosted builds until authenticated officer access
// exists, as for the plan and message boards (AGENTS.md); the app then shows the DEMO simulator instead.
// Every answer about a message the server holds carries `ack`, the server's own signature over "ack:<n>" (first 8 bytes,
// hex). A LoRa gateway passes it back, so a station deletes a message only when the server has it, and a gateway cannot
// make one up. A counter that did not rise is acknowledged only when that same message is stored.
//   POST /api/sensors                        → { ok: true, n, ack }
//   GET  /api/sensors?device=AGR-0001&limit=96 → { device, messages: [...] }   (local development only)

const URL_ = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEEP = 2880;
const MAX_BODY = 2048;

/** "id:hex,id:hex" → Map(id → key bytes); keys shorter than 32 bytes are ignored. */
export function deviceKeys(spec = process.env.SENSOR_DEVICE_KEYS ?? '') {
  const m = new Map();
  for (const part of String(spec).split(',')) {
    const [id, hex] = part.split(':').map((x) => x?.trim());
    if (id && /^[A-Za-z0-9_-]{3,32}$/.test(id) && /^[0-9a-fA-F]{64,128}$/.test(hex ?? '')) m.set(id, Buffer.from(hex, 'hex'));
  }
  return m;
}

export function signBody(body, key) {
  return createHmac('sha256', key).update(body).digest('hex');
}

export function verifySig(body, sigHex, key) {
  if (!/^[0-9a-f]{64}$/i.test(String(sigHex ?? ''))) return false;
  const want = Buffer.from(signBody(body, key), 'hex'), got = Buffer.from(sigHex, 'hex');
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The server's receipt for message n: what firmware/agros-field-station waits for before it deletes the message. */
export const ackFor = (n, key) => signBody(`ack:${n}`, key).slice(0, 16);

// ---- storage ---------------------------------------------------------------------------------------------------
const mem = new Map(); // development only: device → { last, list }
export const _memory = mem;

async function redis(cmd) {
  const r = await fetch(URL_(), { method: 'POST', headers: { Authorization: `Bearer ${TOKEN()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || `redis ${r.status}`);
  return j.result;
}
// Counter check and append in one step, so two copies of a message cannot both be kept.
const APPEND = "local c = tonumber(redis.call('GET', KEYS[1]) or '-1') if tonumber(ARGV[1]) <= c then return 0 end "
  + "redis.call('SET', KEYS[1], ARGV[1]) redis.call('LPUSH', KEYS[2], ARGV[2]) redis.call('LTRIM', KEYS[2], 0, tonumber(ARGV[3]) - 1) return 1";

async function append(device, n, record) {
  if (URL_() && TOKEN()) return (await redis(['EVAL', APPEND, '2', `fs360:sensor:last:${device}`, `fs360:sensor:list:${device}`, String(n), JSON.stringify(record), String(KEEP)])) === 1;
  if (isHostedRuntime()) throw new Error('store not configured');
  const s = mem.get(device) ?? { last: -1, list: [] };
  if (n <= s.last) return false;
  s.last = n; s.list.unshift(record); s.list.length = Math.min(s.list.length, KEEP); mem.set(device, s);
  return true;
}
async function recent(device, limit) {
  if (URL_() && TOKEN()) return (await redis(['LRANGE', `fs360:sensor:list:${device}`, '0', String(limit - 1)])).map((x) => JSON.parse(x)).reverse();
  return (mem.get(device)?.list ?? []).slice(0, limit).reverse();
}

const header = (req, k) => { const v = req.headers?.[k] ?? req.headers?.[k.toLowerCase()]; return Array.isArray(v) ? v[0] : v; };

// A signed message that can never be read must not hold up the ones behind it: it is acknowledged, and not kept.
function badAck(body, key) {
  try { const { n } = JSON.parse(body); return Number.isInteger(n) ? { ack: ackFor(n, key), kept: false } : {}; } catch { return {}; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') {
    if (isHostedRuntime()) return res.status(503).json({ error: 'reading sensor data is disabled until authenticated officer access exists' });
    const device = String(req.query?.device ?? '');
    if (!/^[A-Za-z0-9_-]{3,32}$/.test(device)) return res.status(400).json({ error: 'device?' });
    const limit = Math.max(1, Math.min(KEEP, Number(req.query?.limit) || 96));
    return res.status(200).json({ device, messages: await recent(device, limit) });
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'method' }); }

  const rate = await consumeRateLimit(req, { scope: 'sensors', limit: 240, windowSeconds: 3600 });
  if (!rate.ok) return res.status(rate.status ?? 429).json({ error: rate.error ?? 'too many messages' });
  if (typeof req.body !== 'string') return res.status(415).json({ error: 'send the message as text/plain, exactly the bytes that were signed' });
  if (req.body.length > MAX_BODY) return res.status(413).json({ error: 'message too long' });

  const device = String(header(req, 'x-agros-device') ?? '');
  const key = deviceKeys().get(device);
  if (!key) return res.status(401).json({ error: 'unknown device' });
  if (!verifySig(req.body, header(req, 'x-agros-sig'), key)) return res.status(401).json({ error: 'signature does not match' });
  const p = parseMessage(req.body);
  if (!p.ok) return res.status(400).json({ error: p.error, ...badAck(req.body, key) });
  if (p.msg.d !== device) return res.status(400).json({ error: 'device id in the message does not match the header' });

  try {
    const kept = await append(device, p.msg.n, { ...p.msg, at: Math.floor(Date.now() / 1000) });
    if (!kept) {
      const held = (await recent(device, 200)).some((m) => m.n === p.msg.n && m.t === p.msg.t);
      return res.status(409).json({ error: 'counter did not rise (an old message sent again?)', ...(held ? { ack: ackFor(p.msg.n, key) } : {}) });
    }
    return res.status(200).json({ ok: true, n: p.msg.n, ack: ackFor(p.msg.n, key) });
  } catch {
    return res.status(503).json({ error: 'sensor store unavailable' });
  }
}
