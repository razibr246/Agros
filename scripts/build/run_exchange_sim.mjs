// The national exchange simulated for every upazila (495, the 12 city corporations left out: no farm offices) over
// two years, with the old page's logic (v1), the engine's office-by-office matching (v2) and the national morning
// plan (v3), on one seeded world. SIMULATED: the upazila headquarters and roads are real (OCHA COD-AB, OpenStreetMap);
// listings, prices, absences and mistakes come from SIM_ASSUMPTIONS in src/engine/exchangeSim.js.
//   node scripts/build/run_exchange_sim.mjs [days=730] [seed=42] [--replay-only]
import { readFileSync, writeFileSync } from 'node:fs';
import { buildGraph } from '../../src/engine/exchange.js';
import { simulateExchange, SIM_ASSUMPTIONS } from '../../src/engine/exchangeSim.js';

const days = +(process.argv[2] ?? 730), seed = +(process.argv[3] ?? 42);
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const roads = read('../../src/data/region/roads_bd.json');
const offices = read('../../src/data/region/upazilas_bd.json').upazilas.filter((u) => u.kind === 'upazila').map((u) => ({ id: u.id, hq: u.hq, division: u.division.en }));
const graph = buildGraph(roads);
const runs = {};
const replayOnly = process.argv.includes('--replay-only');
for (const policy of replayOnly ? [] : ['v1', 'v2', 'v3']) {
  const t = Date.now();
  runs[policy] = simulateExchange({ offices, graph, days, seed, policy });
  console.log(policy, `${Math.round((Date.now() - t) / 1000)} s`, JSON.stringify(runs[policy].metrics));
}
const out = {
  tags: ['SIMULATED'], generated: new Date().toISOString().slice(0, 10), script: 'scripts/build/run_exchange_sim.mjs',
  offices: offices.length, days, seed, start: '2026-12-01', roads: roads.stats, assumptions: SIM_ASSUMPTIONS,
  policies: { v1: 'the page before: straight-line distance, flat cost, no reservation, unfiltered crop list', v2: 'engine/exchange.js, each officer takes their own best match', v3: 'engine/exchange.js planMatches: one national plan each morning (max tons, then max money left)' },
  runs: Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, { metrics: r.metrics, refused: r.refused }])),
};
if (!replayOnly) writeFileSync(new URL('../../src/data/region/exchange_sim.json', import.meta.url), JSON.stringify(out, null, 1));

// a replay for the page: the national plan (v3) over the first 120 days (December to March: tomato, potato, mustard)
const record = {};
simulateExchange({ offices, graph, days: Math.min(120, days), seed, policy: 'v3', record });
writeFileSync(new URL('../../src/data/region/exchange_replay.json', import.meta.url), JSON.stringify({ tags: ['SIMULATED'], seed, policy: 'v3', ...record }));
console.log('replay trips', record.trips.length);
