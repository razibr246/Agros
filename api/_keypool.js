// The Gemini keys, used one after another. GEMINI_API_KEYS (comma-separated, in priority order) plus GEMINI_API_KEY;
// each key is its own Google project with its own quota per model. Server-side only: keys never reach the browser.
// The underscore keeps Vercel from serving this file as a function.
//
//   poolCall(scope, attempt, { hedgeMs, timeoutMs }) -> { ok, value, key, index } | { ok: false, status, error }
//     attempt(key, index, signal) must resolve { status, value?, body? }: status 200 is success; 429 / 5xx / timeouts
//     move on to the next key. A key that is out of quota for `scope` (a model) is skipped until its quota is back.
//
// Every call starts at another key (`turn`), so all keys share the work of every agent: Chakra, the crop doctor, the second look, the ear,
// the brief and the bots. Always starting at the first one spent the first keys by noon, and a fresh server that met three spent keys in a
// row gave the model up while the keys behind them were untouched (25 Dec 2026, 17 keys becoming 54). A caller that passes its own `keys`
// (the voice, which stays on one key through a reply) keeps its own order.
//
// Speed: when the first key has not answered within `hedgeMs`, the next key starts too and the first good answer wins;
// the slower request is aborted. Only two run at once, so a busy moment never fans out over every key.
// Note on terms: rotating keys is for reliability. Google's Gemini API terms limit use of the free tier; a paid key
// (or several paid projects) is the supported way to more quota.

// Remembered by the key itself (in this server's memory only), so reordering the keys never mixes up their rest.
const cool = new Map(); // `${key}|${scope}` -> time the key may be tried again
const fails = new Map(); // `${key}|${scope}` -> consecutive failures (the circuit breaker)
const MINUTE = 60_000, HOUR = 3_600_000;
const SPENT_LIMIT = 3;
const REFUSED_LIMIT = 6; // keys of one project share its 15 a minute, so when six in a row say "wait" the others mostly do too (26 Dec 2026: one photo knocked on 50 keys)
const BUSY_LIMIT = 3, BUSY_REST = 45_000; // three keys told "high demand" or left waiting: it is the model, not the keys
const TOO_BUSY = [503, 504, 529];
let turn = Math.floor(Math.random() * 100_000); // each server starts somewhere else
export const spentForToday = (status, body = '') => status === 429 && restFor(429, body) >= 6 * HOUR;

export function geminiKeys(env = process.env) {
  const list = [...String(env.GEMINI_API_KEYS ?? '').split(','), env.GEMINI_API_KEY ?? ''].map((k) => k.trim()).filter((k) => /^[\w.-]{1,200}$/.test(k));
  return [...new Set(list)];
}

// How long a refused key rests: Google's 429 says whether the per-minute or the per-day limit was hit, and for the minute how soon to
// come back ("retryDelay": "5s"). A key rested 65 s for that until 24 Dec 2026, so with two keys 14 quick questions left five unanswered.
const toldToWait = (b) => { const s = Number(b.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)?.[1]); return s >= 0 ? Math.min(MINUTE + 5_000, Math.ceil(s * 1000) + 500) : MINUTE + 5_000; };
// "Resource has been exhausted (e.g. check quota)", with no quota named, is a crowd of a few seconds on Google's side, not a spent key: it rested
// a key 10 minutes until 26 Dec 2026, so a busy moment put every key to sleep.
const isCrowd = (status, b = '') => status === 429 && /resource has been exhausted/i.test(b) && !/quotaId|per\s*(day|minute)/i.test(b);
export function restFor(status, body = '') {
  const b = String(body);
  if (status === 429) return /per\s*day|daily|PerDay/i.test(b) ? 6 * HOUR : /per\s*minute|PerMinute/i.test(b) ? toldToWait(b) : /limit:\s*0\b/.test(b) ? 24 * HOUR : isCrowd(status, b) ? 15_000 : toldToWait(b);
  if (status === 401 || status === 403) return 24 * HOUR; // a dead or unauthorised key
  if (status === 402) return 24 * HOUR; // no credits
  return 0;
}

export function markRest(key, scope, ms, now = Date.now()) {
  if (ms > 0) cool.set(`${key}|${scope}`, now + ms);
}
const resting = (key, scope, now) => (cool.get(`${key}|${scope}`) ?? 0) > now;
export function available(keys, scope, now = Date.now()) {
  return keys.map((key, index) => ({ key, index })).filter(({ key }) => !resting(key, scope, now));
}
/** ms until some key may be asked again for one of these scopes: 0 when one is free now, Infinity without keys. */
export function soonest(keys, scopes, now = Date.now()) {
  return Math.min(Infinity, ...keys.flatMap((k) => scopes.map((s) => Math.max(0, (cool.get(`${k}|${s}`) ?? 0) - now))));
}
export function resetPool(at = 0) { cool.clear(); fails.clear(); refusals.clear(); turn = at; }
/** The free keys, beginning with the one whose turn it is; `index` stays the key's place in the settings. */
export function fromTurn(queue, size, at) {
  const first = queue.findIndex((x) => x.index >= at % (size || 1));
  return first > 0 ? [...queue.slice(first), ...queue.slice(0, first)] : queue;
}

function failed(key, scope) {
  const k = `${key}|${scope}`;
  const n = (fails.get(k) ?? 0) + 1;
  fails.set(k, n);
  if (n >= 3) { markRest(key, scope, 5 * MINUTE); fails.set(k, 0); } // three failures in a row: rest it a while
}

// Google Search comes only with a paid plan: a free key answers 429, and the question had to be sent a second time without it. A key that
// was refused goes without for six hours, and after two such keys every key does for an hour, then it is tried again.
let refusals = new Set();
export const maySearch = (key, now = Date.now()) => !resting(key, 'search', now) && !resting('*', 'search', now);
export function searchRefused(key) {
  markRest(key, 'search', 6 * HOUR); refusals.add(key);
  if (refusals.size >= 2) { markRest('*', 'search', HOUR); refusals = new Set(); }
}

/** One model after another; when one has not answered within hedgeMs the next is asked beside it, and the first good answer wins. */
export async function firstModel(models, ask, hedgeMs = Infinity) {
  const running = new Set(); let next = 0, last = null;
  const start = () => { const e = {}; e.p = Promise.resolve(ask(models[next++])).catch(() => null).then((r) => ({ e, r })); running.add(e); };
  if (models.length) start();
  while (running.size) {
    let timer = null;
    const slow = next < models.length && Number.isFinite(hedgeMs) ? [new Promise((res) => { timer = setTimeout(res, hedgeMs, null); })] : [];
    const got = await Promise.race([...[...running].map((e) => e.p), ...slow]);
    clearTimeout(timer);
    if (!got) { start(); continue; }
    running.delete(got.e);
    if (got.r?.ok || got.r?.stop) return got.r; // stop: another model would refuse it too
    last = got.r ?? last;
    if (next < models.length) start();
  }
  return last;
}

export async function poolCall(scope, attempt, { keys: own = null, hedgeMs = 0, timeoutMs = 25_000, deadlineMs = Infinity, spentLimit = SPENT_LIMIT, busyLimit = BUSY_LIMIT } = {}) {
  const until = Date.now() + deadlineMs; // for all keys together: a model that hangs must not use up the caller's time
  const keys = own ?? geminiKeys(), queue = own ? available(own, scope) : fromTurn(available(keys, scope), keys.length, turn++);
  if (!keys.length) return { ok: false, status: 503, error: 'no key' };
  if (!own && resting('*', scope, Date.now())) return { ok: false, status: 503, error: 'model busy' };
  if (!queue.length) return { ok: false, status: 429, error: 'every key is resting' };
  let last = { ok: false, status: 502, error: 'unreachable' };
  const running = new Set();
  const start = ({ key, index }) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(new DOMException('timeout', 'TimeoutError')), Math.max(1, Math.min(timeoutMs, until - Date.now())));
    const p = Promise.resolve().then(() => attempt(key, index, ctl.signal))
      .then((r) => ({ r, key, index }), (e) => ({ r: { status: e?.name === 'TimeoutError' || ctl.signal.aborted ? 504 : 502, error: String(e?.message ?? e) }, key, index }))
      .finally(() => clearTimeout(timer));
    const entry = { p, ctl };
    running.add(entry);
    return entry;
  };
  const settle = (entry, { r, key, index }) => {
    running.delete(entry);
    if (r.status === 200) { fails.set(`${key}|${scope}`, 0); return { ok: true, value: r.value, key, index }; }
    const rest = r.restMs ?? restFor(r.status, r.body ?? r.error); // a provider may say how long to rest
    if (rest) markRest(key, scope, rest); else failed(key, scope);
    if (r.status === 429) { refused++; if (rest >= 6 * HOUR) spent++; }
    if (TOO_BUSY.includes(r.status) || isCrowd(r.status, String(r.body ?? r.error ?? ''))) busy++;
    last = { ok: false, status: r.status, error: r.error ?? `status ${r.status}` };
    // A request the provider rejects as malformed fails the same on every key: stop rather than spend them all.
    if (r.status === 400) return { stop: true };
    return null;
  };
  let next = 0, spent = 0, busy = 0, refused = 0; // spent: keys of this call whose daily quota is gone; busy: keys the model did not answer in time
  while (next < queue.length || running.size) {
    // Three keys in a row out for the day: let the caller try its next model now. The other keys are not marked, so the
    // next request goes on from them (23 Dec 2026: 17 spent keys, tried one by one, held the first answer for 9-12 s).
    // The voice passes its own limit: its next model is much slower than one more refusal (0.3 s).
    // The same for a model under high demand (25 Dec 2026: one recording went from key to key for 100 s). It then rests a moment for all.
    const over = spent >= spentLimit || busy >= busyLimit || refused >= Math.max(REFUSED_LIMIT, spentLimit);
    if (over && !running.size) { if (busy >= busyLimit && !own) markRest('*', scope, BUSY_REST); return last; }
    if (!running.size) { if (Date.now() >= until) return last; start(queue[next++]); }
    const race = [...running].map((e) => e.p.then((x) => ({ e, x })));
    const hedge = hedgeMs && !over && next < queue.length && running.size < 2 ? new Promise((res) => setTimeout(() => res({ hedge: true }), hedgeMs)) : null;
    const won = await Promise.race(hedge ? [...race, hedge] : race);
    if (won.hedge) { start(queue[next++]); continue; } // slow: start the next key alongside
    const out = settle(won.e, won.x);
    if (out?.ok) { for (const e of running) e.ctl.abort(); running.clear(); return out; }
    if (out?.stop) { for (const e of running) e.ctl.abort(); running.clear(); return last; }
  }
  return last;
}
