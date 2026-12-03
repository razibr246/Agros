import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVisitQubo, energy, anneal, exact, greedy, worth, planVisits, exportQubo, farmValue, rng } from './visitQubo.js';

const farm = (id, lat, lon, o = {}) => ({ id, lat, lon, checked: true, worst: 'medium', high: 0, soonest: 3, union: 'u', ...o });

// random instances around one upazila (about 20 km across)
function instance(n, seed) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => farm(`f${i}`, 24.45 + r() * 0.2, 88.25 + r() * 0.2, {
    worst: r() < 0.3 ? 'high' : r() < 0.7 ? 'medium' : null, high: Math.floor(r() * 3), soonest: Math.floor(r() * 7), checked: r() > 0.1,
  }));
}

test('energy of the QUBO equals −(value + pair bonus) whenever exactly K are chosen', () => {
  const rows = instance(8, 3);
  const q = buildVisitQubo(rows, { k: 3 });
  const x = Uint8Array.from([1, 0, 1, 0, 0, 1, 0, 0]);
  let direct = 0;
  const on = [0, 2, 5];
  for (const i of on) direct += q.v[i];
  for (const i of on) for (const j of on) if (i < j) direct += q.b[i][j];
  assert.ok(Math.abs(energy(q, x) + direct) < 1e-9);
});

test('the K rule always holds at the optimum (the penalty is large enough)', () => {
  for (let s = 1; s <= 6; s++) {
    const q = buildVisitQubo(instance(10, s), { k: 4 });
    const best = exact(q);
    assert.equal([...best.x].reduce((a, b) => a + b, 0), 4);
  }
});

test('simulated annealing finds the exact optimum on 30 random 12-farm weeks', () => {
  for (let s = 1; s <= 30; s++) {
    const q = buildVisitQubo(instance(12, s * 11), { k: 4 });
    const a = anneal(q, { seed: s });
    const e = exact(q);
    assert.ok(Math.abs(a.energy - e.energy) < 1e-9, `seed ${s}: ${a.energy} vs ${e.energy}`);
  }
});

test('never worse than taking the riskiest K, and better when a cheap neighbour shares the trip', () => {
  for (let s = 1; s <= 10; s++) {
    const q = buildVisitQubo(instance(14, s), { k: 5 });
    assert.ok(worth(q, anneal(q, { seed: s }).x) >= worth(q, greedy(q)) - 1e-9);
  }
  // A and B sit together; C is a little riskier but alone. With K = 2, A + B beats A + C because of the shared trip.
  const rows = [farm('A', 24.5, 88.3, { worst: 'high' }), farm('B', 24.5005, 88.3005, { worst: 'medium', soonest: 6 }), farm('C', 24.62, 88.45, { worst: 'medium', soonest: 2 })];
  const p = planVisits(rows, { k: 2 });
  assert.deepEqual(p.picks.map((x) => x.row.id).sort(), ['A', 'B']);
  assert.ok(p.gain > 0);
  assert.deepEqual(p.shared, [['A', 'B']]);
});

test('farms with no plan are worth a visit; clear farms are left out', () => {
  assert.ok(farmValue({ checked: false }) > farmValue({ checked: true, worst: null }));
  const p = planVisits([farm('ok', 24.5, 88.3, { worst: null }), farm('x', 24.6, 88.4)], { k: 3 });
  assert.deepEqual(p.picks.map((x) => x.row.id), ['x']);
  assert.equal(planVisits([], { k: 3 }).picks.length, 0);
});

test('exportQubo lists every term and reproduces the energy', () => {
  const rows = instance(6, 9);
  const q = buildVisitQubo(rows, { k: 2 });
  const ex = exportQubo(q, rows.map((r) => r.id));
  const x = { f0: 1, f3: 1 };
  let e = ex.offset;
  for (const [id, w] of Object.entries(ex.linear)) e += (x[id] ?? 0) * w;
  for (const [a, b, w] of ex.quadratic) e += (x[a] ?? 0) * (x[b] ?? 0) * w;
  assert.ok(Math.abs(e - energy(q, Uint8Array.from([1, 0, 0, 1, 0, 0]))) < 1e-9);
  assert.match(ex.note, /no quantum hardware/);
});
