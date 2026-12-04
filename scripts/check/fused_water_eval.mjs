// Twin experiment for src/engine/fusedWater.js: 200 synthetic seasons per case, each with a known true root-zone
// depletion, ETc and rain the model only estimates, and half the irrigations unrecorded. Scores the water balance
// alone against the balance fused with a probe (calibrated, generic, every 3 days, stuck half-way, with spikes).
// The cases and noise levels were fixed before the first run. Writes src/data/models/colab/fused_water_results.json.
//   node scripts/check/fused_water_eval.mjs
import { writeFileSync } from 'node:fs';
import { fuseWater, modelOnly, twinSeason, scoreRun, NOISE } from '../../src/engine/fusedWater.js';

const SEASONS = 200;
const CASES = [
  ['probe calibrated, daily', { probe: 'calibrated' }],
  ['probe generic calibration, daily', { probe: 'generic' }],
  ['probe calibrated, every 3 days', { probe: 'calibrated', everyDays: 3 }],
  ['probe stuck from mid-season', { probe: 'calibrated', fault: 'stuck' }],
  ['probe with wild readings (8% of days)', { probe: 'calibrated', fault: 'spike' }],
];
const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
const t0 = Date.now();
const rows = [];
for (const [name, opt] of CASES) {
  const m = [], f = [], naive = [], refused = [];
  for (let s = 1; s <= SEASONS; s++) {
    const tw = twinSeason({ seed: s, ...opt });
    // As in the app, engine/sensors.js drops a probe value that has not changed (S2_STUCK) before the filter sees it.
    let prevV = null;
    for (const d of tw.days) { if (!Number.isFinite(d.vwc)) continue; const same = d.vwc === prevV; prevV = d.vwc; if (same) { delete d.vwc; } }
    m.push(scoreRun(modelOnly(tw.days), tw.truths, tw.soil));
    const fused = fuseWater(tw.days);
    f.push(scoreRun(fused, tw.truths, tw.soil));
    refused.push(fused.filter((x) => x.refused).length / Math.max(1, fused.filter((x) => x.innovation != null).length));
    // the probe alone, no physics (what a dashboard showing the raw sensor would say)
    const raw = tw.days.map((d, i) => ({ dr: Number.isFinite(d.vwc) ? Math.min(tw.soil.taw, Math.max(0, (tw.soil.fc - d.vwc) * tw.soil.rootM * 10)) : null }));
    let last = tw.soil.raw / 2;
    const rawRows = raw.map((x) => { if (x.dr != null) last = x.dr; return { dr: last, pStress: last > tw.soil.raw ? 1 : 0 }; });
    naive.push(scoreRun(rawRows, tw.truths, tw.soil));
  }
  const row = {
    case: name,
    modelOnly: { rmse: mean(m.map((x) => x.rmse)), stressRight: mean(m.map((x) => x.stressRight)) },
    sensorOnly: { rmse: mean(naive.map((x) => x.rmse)), stressRight: mean(naive.map((x) => x.stressRight)) },
    fused: { rmse: mean(f.map((x) => x.rmse)), stressRight: mean(f.map((x) => x.stressRight)) },
    refusedShare: mean(refused),
    fusedBetterSeasons: f.filter((x, i) => x.rmse < m[i].rmse).length / SEASONS,
  };
  rows.push(row);
  console.log(`${name.padEnd(40)} RMSE mm: model ${row.modelOnly.rmse.toFixed(1)}  sensor ${row.sensorOnly.rmse.toFixed(1)}  fused ${row.fused.rmse.toFixed(1)} | stress right: model ${(row.modelOnly.stressRight * 100).toFixed(1)}%  sensor ${(row.sensorOnly.stressRight * 100).toFixed(1)}%  fused ${(row.fused.stressRight * 100).toFixed(1)}% | readings refused ${(row.refusedShare * 100).toFixed(1)}% | fused better in ${(row.fusedBetterSeasons * 100).toFixed(0)}% of seasons`);
}
writeFileSync(new URL('../../src/data/models/colab/fused_water_results.json', import.meta.url), JSON.stringify({
  status: 'MODEL', kind: 'twin experiment (synthetic seasons, not field data)', generated: new Date().toISOString(),
  seasons: SEASONS, days: 90, noise: NOISE, unrecordedIrrigationShare: 0.5, cases: rows, seconds: (Date.now() - t0) / 1000,
}, null, 1));
