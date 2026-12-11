import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph } from './exchange.js';
import { simulateExchange, mulberry32 } from './exchangeSim.js';

// a 6 x 6 grid of roads ~11 km apart, with an office at every other crossing
const nodes = [], edges = [];
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) nodes.push([23 + i * 0.1, 89 + j * 0.1]);
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
  const k = i * 6 + j;
  if (j < 5) edges.push([k, k + 1, 10.2]);
  if (i < 5) edges.push([k, k + 6, 11.1]);
}
const graph = buildGraph({ nodes, edges });
const offices = nodes.filter((_, k) => k % 2 === 0).map((hq, k) => ({ id: `U${k}`, hq, division: k < 9 ? 'North' : 'South' }));

test('the random stream is seeded and repeatable', () => {
  const a = mulberry32(7), b = mulberry32(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('same seed, same season; the engine never over-promises, mixes crops or makes duplicate ids', () => {
  const run = (policy) => simulateExchange({ offices, graph, days: 120, seed: 3, policy });
  const v1 = run('v1'), v2 = run('v2'), v3 = run('v3');
  assert.deepEqual(run('v2').metrics, v2.metrics);                  // deterministic
  assert.equal(v1.metrics.deficitTons, v2.metrics.deficitTons);    // both face the same posts
  assert.equal(v2.metrics.deficitTons, v3.metrics.deficitTons);
  for (const r of [v2, v3]) {
    assert.equal(r.metrics.overAllocatedTons, 0);
    assert.equal(r.metrics.ghostTrips, 0);
    assert.equal(r.metrics.wrongCropTons, 0);
    assert.equal(r.metrics.idCollisions, 0);
    assert.ok(r.metrics.costErrMedianPct <= 2);                    // same road km as the trip; quotes are rounded to the paisa
  }
  assert.ok(v2.metrics.fillPct > v1.metrics.fillPct);
  assert.deepEqual(v2.tags, ['SIMULATED']);
});
