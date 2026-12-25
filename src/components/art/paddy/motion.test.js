import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { bounding, wind, makeSway } from './motion.js';
import { makeGang, sweep, cutterAt, cutTime, crop, edge, bunches, stooks, hillX } from './harvest.js';

test('every cycle closes without a jump, and nothing jerks inside it', () => {
  const near = (f, T, keys, max) => {
    for (let t = 0; t < T; t += 1 / 120) { const a = f(t), b = f(t + 1 / 120); for (const k of keys) assert.ok(Math.abs(a[k] - b[k]) < max, `${k} jumps ${Math.abs(a[k] - b[k])} at ${t}`); }
  };
  near(bounding, 2.2, ['shut', 'y', 'tilt'], 0.4);
});

test('wind stays in range, and gusts travel to the right', () => {
  let lo = 9, hi = -9;
  for (let x = 0; x < 2400; x += 17) for (let t = 0; t < 60; t += 0.7) { const w = wind(x, t); lo = Math.min(lo, w); hi = Math.max(hi, w); }
  assert.ok(lo > -0.2 && hi < 1.6, `${lo} ${hi}`);
  const corr = (dx) => { let s = 0; for (let x = 0; x < 2400; x += 9) for (let t = 0; t < 40; t += 2) s += (wind(x, t) - 0.4) * (wind(x + dx, t + 0.5) - 0.4); return s; };
  assert.ok(corr(33) > corr(-33));
});

test('the crop springs back after a push', () => {
  const s = makeSway();
  s.push(0.5, 6);
  s.step(0.016);
  assert.ok(s.at(0.5) > 0 && Math.abs(s.at(0.05)) < 1e-3);
  for (let i = 0; i < 400; i++) s.step(0.016);
  assert.ok(Math.abs(s.at(0.5)) < 0.01);
});

// A WebP's own size, read from its header (extended format, as sharp writes one with transparency).
const webpSize = (b) => { assert.equal(b.toString('latin1', 12, 16), 'VP8X'); return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]; };

test('every sheet of the harvest crew is there, and is the size crew.json says', () => {
  const crew = JSON.parse(readFileSync(new URL('./crew.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(crew), ['carrier', 'headload', 'cutter', 'cutwoman', 'carrier2', 'headload2', 'cutter2', 'cutter3', 'cutwoman2', 'boatman', 'helmsman', 'passenger', 'passenger2', 'child', 'kite', 'stook', 'laid', 'doyelfly', 'doyelperch']);
  for (const [who, c] of Object.entries(crew)) for (const size of ['l', 's']) {
    const f = new URL(`../../../../public/art/paddy/${who}-${size}.webp`, import.meta.url);
    assert.ok(existsSync(f), `${who}-${size} is missing`);
    assert.deepEqual(webpSize(readFileSync(f)), [c.cols * c[size].w, Math.ceil(c.n / c.cols) * c[size].h], `${who}-${size}`);
  }
  for (const who of ['carrier', 'headload', 'carrier2', 'headload2']) assert.ok(crew[who].speed > 0.6 && crew[who].speed < 1.4, `${who} walks at ${crew[who].speed} m/s`);
  for (const who of ['child', 'kite']) assert.equal(crew[who].string.length, crew[who].n, `${who} has no string`);
});

test('the country round them is there too, and wide enough for any window', () => {
  const land = JSON.parse(readFileSync(new URL('./land.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(land), ['bank', 'coco', 'coco2', 'tal', 'nouka', 'sail', 'egretfly', 'egret', 'hill', 'bund', 'cloud']);
  for (const [what, c] of Object.entries(land)) for (const size of ['l', 's']) {
    const f = new URL(`../../../../public/art/paddy/land-${what}-${size}.webp`, import.meta.url);
    assert.ok(existsSync(f), `${what}-${size} is missing`);
    assert.deepEqual(webpSize(readFileSync(f)), [c.cols * c[size].w, Math.ceil(c.n / c.cols) * c[size].h], `${what}-${size}`);
    assert.ok(Math.max(...webpSize(readFileSync(f))) < 8192, `${what}-${size} is larger than some phones can draw`);
  }
  for (const [, kind] of land.bank.palms) assert.ok(land[kind], `no palm called ${kind}`);
});

test('the second carrier and the others keep the pace of the first, so nobody catches up', () => {
  const crew = JSON.parse(readFileSync(new URL('./crew.json', import.meta.url), 'utf8'));
  for (const [a, b] of ['cutter2', 'cutter3', 'cutwoman', 'cutwoman2'].map((b) => ['cutter', b])) { assert.equal(crew[a].T, crew[b].T); assert.equal(crew[a].step, crew[b].step); }
});

// ---------- the cutting ----------
const REAP = JSON.parse(readFileSync(new URL('./crew.json', import.meta.url), 'utf8'));
const gang = () => makeGang({ W: 1447, m: 65, from: 500, at: 1010, reap: { cutter: REAP.cutter, cutwoman: REAP.cutwoman }, lanes: [{ who: 'cutwoman', y: 280, m: 58, lead: 190, late: 3.9 }, { who: 'cutter', y: 300, lead: 0, late: 0.2 }] });

test('a hill goes at the moment the sickle is on it, and where the hand is', () => {
  const G = gang();
  for (const l of G.lanes) for (let i = 0; i < 40; i++) {
    const x = hillX(G, G.at, l, i), s = cutTime(G, { n: 0, s: 0, a: 0, x0: G.at }, l, x), w = sweep(G, s + 1e-6), c = cutterAt(G, w, l), [, ahead] = l.cuts[i % 2];
    assert.ok(Math.abs(c.u - l.cuts[i % 2][0]) < 1e-3, `hill ${i} is cut at ${c.u} of the round`);
    assert.ok(Math.abs(c.x + ahead * l.m - x) < 2, `the hand is ${c.x + ahead * l.m - x} off hill ${i}`);
    assert.ok(crop(G, sweep(G, s - 0.01), l, x).age < 0 && crop(G, sweep(G, s + 0.01), l, x).age > 0);
  }
});

test('the cutters gain on the crop, leave stubble, bunches and stooks behind, and start again off screen', () => {
  const G = gang(), l = G.lanes[1];
  let last = -1e9;
  for (let t = 0; t < G.first; t += 0.5) { const w = sweep(G, t), x = edge(G, w, l); assert.ok(x >= last - 1e-6 && x - last < l.d || last < -1e8); last = x; }
  const w = sweep(G, 9);
  assert.equal(crop(G, w, l, G.from - 5).up, 1); assert.ok(crop(G, w, l, G.from - 5).age < 0, 'the next field stands');
  assert.ok(crop(G, w, l, G.at).age > 0 && crop(G, w, l, G.at + 200).age < 0);
  assert.ok(bunches(G, w, l).length > 5 && stooks(G, w, 78).length >= 2);
  for (const w1 of [sweep(G, G.first - 0.01), sweep(G, G.first + 0.01)]) for (const q of G.lanes) { const { x } = cutterAt(G, w1, q); assert.ok(x < -90 || x > G.W + 90, `someone is on screen at ${x} when the sweep turns`); }
  assert.ok(crop(G, sweep(G, G.first + 0.01), l, 1200).up < 0.05 && crop(G, sweep(G, G.first + 20), l, 1200).up === 1);
});

test('a cutter ends each round one step on, with no jump', () => {
  for (const who of ['cutter', 'cutwoman']) {
    const { go, step, n } = REAP[who]; assert.equal(go.length, n);
    for (let i = 1; i < n; i++) assert.ok(go[i] >= go[i - 1] && go[i] - go[i - 1] < 0.05);
    assert.ok(step - go[n - 1] < 0.02 && go[0] < 0.01);
  }
});
