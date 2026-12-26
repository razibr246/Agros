import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './platform.js';
import { secondLook, findCropOnline, joinFinds, withOpen , MODELS } from './_secondlook.js';
import { resetPool } from './_keypool.js';

const res = () => { const out = { code: 200, headers: {}, body: null }; return { out, setHeader(k, v) { out.headers[k] = v; }, status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } }; };
const post = async (body, method = 'POST') => { const r = res(); await handler({ method, query: { domain: 'secondlook' }, headers: {}, body }, r); return r.out; };
const image = 'A'.repeat(2000), known = [{ key: 'brown_rust', en: 'Brown rust' }];
const withKey = async (fn) => {
  const keep = { k: process.env.GEMINI_API_KEY, ks: process.env.GEMINI_API_KEYS, f: globalThis.fetch };
  process.env.GEMINI_API_KEY = 'key-aaaaaaaaaaaaaaaaaaaa1'; delete process.env.GEMINI_API_KEYS; resetPool();
  try { await fn(); } finally {
    if (keep.k === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = keep.k;
    if (keep.ks !== undefined) process.env.GEMINI_API_KEYS = keep.ks;
    globalThis.fetch = keep.f; resetPool();
  }
};
const answers = (v, asked = []) => { globalThis.fetch = async (url, o) => { asked.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] }) }; }; return asked; };

test('the route refuses a bad photo, an unknown crop and an empty list before any model is called', () => withKey(async () => {
  globalThis.fetch = async () => { throw new Error('a model was called'); };
  assert.equal((await post({}, 'GET')).code, 405);
  for (const b of [{ crop: 'wheat', known }, { image: 'https://example.com/a.jpg'.repeat(60), crop: 'wheat', known }, { image, crop: 'moonflower', known }, { image, crop: 'wheat', known: [] }]) assert.equal((await post(b)).code, 400);
}));

test('the vote keeps only a listed crop and a listed problem, and none of the model’s own words', () => withKey(async () => {
  const asked = answers({ crop_signs: 'x', crop_seen: 'wheat', signs: 'spray 2 ml per litre', lookalikes: 'x', pick: 'brown_rust', others: ['brown_rust', 'spray_now'], proof: 'cause_seen', clear: true });
  assert.deepEqual(await secondLook({ image, crop: 'wheat', known }), { crop_seen: 'wheat', crop_ok: true, pick: 'brown_rust', clear: true, others: [], proof: 'cause_seen' });
  answers({ crop_seen: 'wheat', pick: 'brown_rust', proof: 'general_symptom', clear: true });
  assert.equal((await secondLook({ image, crop: 'wheat', known })).clear, false, 'yellow or wilted alone is never clear');
  assert.doesNotMatch(JSON.stringify(asked[0].contents), /phone model/i);
  answers({ crop_seen: 'moonflower', pick: 'spray_now', clear: 'yes' });
  assert.deepEqual(await secondLook({ image, crop: 'wheat', known }), { crop_seen: null, crop_ok: null, pick: null, clear: false, others: [], proof: null });
}));

test('the open model helps beside Gemini: its pick joins the list to compare, and two that name the same crop are sure', () => {
  const v = { pick: 'brown_rust', others: ['tan_spot'], clear: true };
  assert.deepEqual(withOpen(v, { pick: 'blast' }), { pick: 'brown_rust', others: ['blast', 'tan_spot'], clear: true });
  for (const o of [null, { pick: 'brown_rust' }, { pick: 'healthy' }, { pick: null }]) assert.equal(withOpen(v, o), v);
  assert.deepEqual(joinFinds({ crops: ['bean', 'soybean'], sure: false }, { crops: ['bean'], sure: false }), { crops: ['bean', 'soybean'], sure: true });
  assert.deepEqual(joinFinds({ crops: ['bean'], sure: true }, { crops: ['soybean'], sure: true }), { crops: ['bean', 'soybean'], sure: true });
  assert.equal(joinFinds(null, { crops: ['bean'], sure: true }).sure, false); assert.equal(joinFinds(null, null), null);
});

test('asked only which crop it is, it gives listed crops and nothing of its own', () => withKey(async () => {
  answers({ signs: 'spray 2 ml', crops: ['tomato', 'moonflower', 'potato'], sure: true });
  assert.deepEqual(await findCropOnline({ image }), { crops: ['tomato', 'potato'], sure: true });
  assert.deepEqual((await post({ image, find: true })).body, { crops: ['tomato', 'potato'], sure: true });
  resetPool(); answers({ crops: ['moonflower'], sure: true }); assert.equal(await findCropOnline({ image }), null);
}));

test('every rice season counts as rice', () => withKey(async () => {
  answers({ crop_seen: 'rice', pick: 'healthy', clear: true });
  for (const crop of ['aman', 'boro', 'aus']) assert.equal((await secondLook({ image, crop, known })).crop_ok, true);
}));

test('Gemini and Gemma look at the same time; Gemma is used when Gemini fails or is slow, and only as a vote that can agree', () => withKey(async () => {
  const asked = [], said = (v) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] }) });
  const run = (gemini, opts = {}) => { asked.length = 0; resetPool(); globalThis.fetch = async (url) => { const g = String(url).includes('gemma'); asked.push(g ? 'gemma' : 'gemini'); return g ? said({ crop_seen: 'rice', pick: 'brown_rust', clear: true }) : gemini(); }; return secondLook({ image, crop: 'wheat', known, ...opts }); };
  const main = { crop_seen: 'wheat', pick: 'healthy', clear: true };
  assert.equal((await run(async () => { await new Promise((r) => setTimeout(r, 40)); return said(main); })).pick, 'healthy');
  assert.deepEqual([...new Set(asked)].sort(), ['gemini', 'gemma']);
  const helper = { crop_seen: 'rice', crop_ok: null, pick: 'brown_rust', clear: false, others: [], proof: null };
  assert.deepEqual(await run(async () => ({ ok: false, status: 503, json: async () => ({}) })), helper);
  assert.deepEqual(await run(() => new Promise((r) => setTimeout(() => r(said(main)), 400)), { mainMs: 30 }), helper);
}));

test('the model the shown record was measured with is asked first', () => {
  assert.equal(MODELS[0], 'gemini-3.5-flash-lite'); assert.equal(new Set(MODELS).size, MODELS.length);
  assert.match(readFileSync(new URL('../src/engine/secondLook.js', import.meta.url), 'utf8'), new RegExp(`with the longer problem list and ${MODELS[0]}`));
});
