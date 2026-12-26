import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { forget } from './_gps.js';

const res = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const env = { NASA_API_KEY: 'secret-key' }, now = Date.UTC(2026, 11, 26, 12);
const run = async (fetcher, o = {}) => { const r = res(); await handler({ method: 'GET' }, r, { fetcher, env, now, ...o }); return r; };
const says = (body, ok = true) => async () => ({ ok, text: async () => body });

test('a strong storm warns, a quiet answer is clear, and one answer serves everyone for 30 minutes', async () => {
  forget(); let asked = 0, url;
  const storm = async (u) => { asked++; url = u; return { ok: true, text: async () => JSON.stringify([{ allKpIndex: [{ observedTime: '2026-12-26T09:00Z', kpIndex: 8 }] }]) }; };
  const a = await run(storm); await run(storm);
  assert.equal(a.body.level, 'storm'); assert.equal(asked, 1); assert.match(url, /startDate=2026-12-23&endDate=2026-12-26/);
  assert.ok(!JSON.stringify(a.body).includes('secret-key'));
  forget(); assert.equal((await run(says(''))).body.level, 'clear');
});

test('a failure is a failure, never "clear", and never shows the key', async () => {
  for (const f of [says('no', false), says('<html>'), says('{"error":1}'), async () => { throw new Error('https://x?api_key=secret-key'); }]) {
    forget(); const r = await run(f);
    assert.equal(r.code, 502); assert.ok(!JSON.stringify(r.body).includes('secret-key')); assert.equal(r.body.level, undefined);
  }
});

test('when NASA is down NOAA measures the same Kp, but an old measurement is no answer', async () => {
  const noaa = (tag, Kp) => async (u) => (u.includes('nasa.gov') ? { ok: false } : { ok: true, text: async () => JSON.stringify([{ time_tag: tag, Kp }]) });
  forget(); let r = await run(noaa('2026-12-26T09:00:00', 1)); assert.deepEqual([r.body.level, r.body.source], ['clear', 'NOAA']);
  forget(); r = await run(noaa('2026-12-26T09:00:00', 8), { env: {} }); assert.equal(r.body.level, 'storm');
  forget(); r = await run(noaa('2026-12-25T09:00:00', 1)); assert.equal(r.code, 502);
});
