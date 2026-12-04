import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildVisitQubo, anneal, exact, rng, planVisits } from './visitQubo.js';
import { loadVisitWasm, annealFast, unloadVisitWasm } from './visitQuboWasm.js';

const WASM = readFileSync(new URL('../../public/wasm/visit_anneal.wasm', import.meta.url));
const farms = (n, s) => { const r = rng(s); return Array.from({ length: n }, (_, i) => ({ id: i, checked: r() > 0.2, worst: r() > 0.5 ? 'high' : r() > 0.3 ? 'medium' : null, high: Math.floor(r() * 3), soonest: Math.floor(r() * 6), lat: 23.9 + r() * 0.08, lon: 90.1 + r() * 0.08 })); };

test('the WebAssembly annealer picks the same farms as the JavaScript one', async () => {
  assert.ok(await loadVisitWasm(WASM));
  for (let s = 1; s <= 30; s++) {
    const q = buildVisitQubo(farms(6 + (s % 9), s), { k: 3 + (s % 3) });
    const j = anneal(q, { seed: s }), w = annealFast(q, { seed: s });
    assert.equal(w.engine, 'wasm');
    assert.deepEqual([...w.x], [...j.x], `seed ${s}`);
    assert.ok(Math.abs(w.energy - j.energy) < 1e-9);
  }
});

test('it reaches the exact answer on 12-farm weeks as often as the JavaScript annealer', async () => {
  await loadVisitWasm(WASM);
  let w = 0, j = 0;
  for (let s = 1; s <= 20; s++) {
    const q = buildVisitQubo(farms(12, 100 + s), { k: 4 });
    const e = exact(q).energy;
    if (Math.abs(annealFast(q, { seed: s }).energy - e) < 1e-9) w++;
    if (Math.abs(anneal(q, { seed: s }).energy - e) < 1e-9) j++;
  }
  assert.equal(w, j);
  assert.ok(w >= 18, String(w));
});

test('without WebAssembly it falls back to JavaScript, and planVisits takes either', async () => {
  unloadVisitWasm();
  const q = buildVisitQubo(farms(8, 3), { k: 3 });
  assert.equal(annealFast(q, { seed: 1 }).engine, 'js');
  await loadVisitWasm(WASM);
  const rows = farms(10, 5);
  assert.deepEqual(planVisits(rows, { k: 3, annealer: annealFast }).picks.map((p) => p.id ?? p.row?.id ?? p),
    planVisits(rows, { k: 3 }).picks.map((p) => p.id ?? p.row?.id ?? p));
  assert.equal(await loadVisitWasm(new Uint8Array([0, 1, 2])), false);
});
