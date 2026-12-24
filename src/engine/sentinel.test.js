// M1 unit tests for Sentinel-2/1 harmonization, salinity indices (NDSI, VSSI, EC proxy),
// cloud-proof S1 SAR fallback, and DSR vs PTR / AWD vs Continuous Flooding SAR classification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOA_ADD_OFFSET,
  harmonizeS2Band,
  bandShares,
  bandPictures,
  LAND_BANDS,
  ndsi,
  vssi,
  estimateSalinityEcDsm,
  S1_SAR_FALLBACK,
  s1SarFallback,
  classifySarEstablishment,
  classifySarIrrigation,
  classifySarBackscatter,
} from './sentinel.js';
import { readField } from './fieldwatch.js';

test('harmonizeS2Band applies BOA_ADD_OFFSET = -1000 for baseline >= 4 or date >= 2022-01-25, clamped >= 0', () => {
  assert.equal(BOA_ADD_OFFSET, -1000);
  assert.equal(harmonizeS2Band(2450, { baseline: 4 }), 1450);
  assert.equal(harmonizeS2Band(2450, { baseline: '05.00', date: '2021-06-01' }), 1450);
  assert.equal(harmonizeS2Band(800, { baseline: 4 }), 0);
  assert.equal(harmonizeS2Band(1800, { date: '2022-01-25' }), 800);
  assert.equal(harmonizeS2Band(1800, { baseline: 3, date: '2022-01-24' }), 1800);
  assert.equal(harmonizeS2Band(-200, { baseline: 2, date: '2021-01-01' }), 0);
  assert.equal(harmonizeS2Band(null, { baseline: 5 }), null);
});

test('ndsi, vssi, and estimateSalinityEcDsm behave deterministically across non-saline to strongly saline', () => {
  const n = ndsi({ swir1: 0.36, swir2: 0.16 });
  assert.ok(Math.abs(n - 0.384615) < 1e-4);
  assert.equal(ndsi({ swir1: 0, swir2: 0 }), null);

  const v = vssi({ green: 0.12, red: 0.14, nir: 0.22 });
  // 2 * 0.12 - 5 * (0.14 + 0.22) = 0.24 - 1.80 = -1.56
  assert.ok(Math.abs(v - (-1.56)) < 1e-9);
  assert.equal(vssi({ green: 0.1, red: null, nir: 0.2 }), null);

  const ecHealthy = estimateSalinityEcDsm({ green: 0.08, red: 0.05, nir: 0.45, swir1: 0.16, swir2: 0.15 });
  const ecSaline = estimateSalinityEcDsm({ green: 0.15, red: 0.20, nir: 0.18, swir1: 0.36, swir2: 0.16 });
  assert.ok(ecHealthy < 4, `healthy EC should be < 4, got ${ecHealthy}`);
  assert.ok(ecSaline >= 8, `saline EC should be >= 8, got ${ecSaline}`);
});

test('S1_SAR_FALLBACK activates when optical Sentinel-2 is cloud-obscured', () => {
  assert.equal(S1_SAR_FALLBACK.cloudProof, true);
  const s1Series = [
    { d: '2026-07-01', vhDb: -16.0, vvDb: -11.0 },
    { d: '2026-07-13', vhDb: -19.2, vvDb: -14.8 },
    { d: '2026-07-25', vhDb: -18.5, vvDb: -14.2 },
  ];
  const active = s1SarFallback({ s2ClearCount: 0, s2CloudCoverPct: 95, s1Series });
  assert.equal(active.active, true);
  assert.equal(active.cloudProof, true);
  assert.equal(active.flooded, true);
  assert.ok(active.sarSaturation > 0.6);

  const clear = s1SarFallback({ s2ClearCount: 5, s2CloudCoverPct: 10, s1Series });
  assert.equal(clear.active, false);

  // readField integrates S1 fallback safely even when optical S2 series is empty under monsoon cloud
  const fw = readField({ series: [] }, { s1Series, s2CloudCoverPct: 95 });
  assert.equal(fw.sarFallback.active, true);
  assert.equal(fw.sarFallback.cloudProof, true);
});

test('classifySarEstablishment distinguishes PTR (puddling trough + canopy rise) from DSR', () => {
  const ptrSeries = [
    { d: '2026-07-01', vhDb: -14.5 },
    { d: '2026-07-13', vhDb: -19.5 }, // puddling / standing water specular drop (5 dB)
    { d: '2026-08-06', vhDb: -16.0 },
    { d: '2026-08-30', vhDb: -12.5 }, // canopy growth rise (+7 dB)
  ];
  const ptr = classifySarEstablishment(ptrSeries);
  assert.equal(ptr.practice, 'PTR');
  assert.ok(ptr.metrics.vhDropDb >= 3);
  assert.ok(ptr.metrics.vhRiseDb >= 4);

  const dsrSeries = [
    { d: '2026-06-15', vhDb: -15.8 },
    { d: '2026-06-27', vhDb: -15.2 },
    { d: '2026-07-09', vhDb: -14.1 },
    { d: '2026-07-21', vhDb: -12.6 },
  ];
  const dsr = classifySarEstablishment(dsrSeries);
  assert.equal(dsr.practice, 'DSR');
  assert.ok(dsr.metrics.vhDropDb < 2.5);
});

test('classifySarIrrigation distinguishes AWD cyclic wet-dry oscillations from Continuous Flooding (CF)', () => {
  const awdSeries = [
    { d: '2026-02-01', vvDb: -15.2, vhDb: -19.0 }, // flooded
    { d: '2026-02-13', vvDb: -11.4, vhDb: -15.6 }, // dry-down (+3.8 dB)
    { d: '2026-02-25', vvDb: -14.9, vhDb: -18.7 }, // re-flooded
    { d: '2026-03-09', vvDb: -11.8, vhDb: -15.9 }, // dry-down
    { d: '2026-03-21', vvDb: -14.6, vhDb: -18.4 }, // re-flooded
  ];
  const awd = classifySarIrrigation(awdSeries);
  assert.equal(awd.regime, 'AWD');
  assert.ok(awd.cycles >= 2);

  const cfSeries = [
    { d: '2026-02-01', vvDb: -15.0, vhDb: -19.2 },
    { d: '2026-02-13', vvDb: -14.8, vhDb: -18.9 },
    { d: '2026-02-25', vvDb: -15.3, vhDb: -19.4 },
    { d: '2026-03-09', vvDb: -14.5, vhDb: -18.6 },
  ];
  const cf = classifySarIrrigation(cfSeries);
  assert.equal(cf.regime, 'CF');
  assert.equal(cf.cycles, 0);

  const both = classifySarBackscatter({ establishmentSeries: awdSeries, irrigationSeries: awdSeries });
  assert.equal(both.cloudProof, true);
  assert.equal(both.irrigation.regime, 'AWD');
});

test('band shares are this field\'s own means with the offset removed, and missing bands give nothing', () => {
  const st = Object.fromEntries(LAND_BANDS.map(([b], i) => [`${b}_b1`, { mean: 1500 + i * 300 }]));
  const rows = bandShares(st, '2026-12-21');
  assert.equal(rows.length, 10);
  assert.deepEqual(rows[0], { band: 'B02', nm: 490, pct: 5 });
  assert.equal(rows[9].pct, 32);
  assert.notDeepEqual(bandShares({ ...st, B08_b1: { mean: 4861 } }, '2026-12-21'), rows);
  const { B11_b1: _gone, ...less } = st;
  assert.equal(bandShares(less, '2026-12-21'), null);
  assert.equal(bandShares(null, '2026-12-21'), null);
});

test('band pictures ask for the pass by name and different bands for each view', () => {
  const p = bandPictures({ scene: 'S2C_X', date: '2026-12-21' }, { id: 'x', lat: 24, lon: 90, area_dec: 50 });
  const q = (u) => new URL(u).searchParams;
  assert.deepEqual(q(p.infrared).getAll('assets'), ['B08', 'B04', 'B03']);
  assert.deepEqual(q(p.infrared).getAll('rescale'), ['1000,6000', '1000,3500', '1000,3500']);
  assert.deepEqual(q(p.moisture).getAll('assets'), ['B11', 'B08', 'B02']);
  assert.equal(q(p.water).get('expression'), '(B03-B08)/(B03+B08-2000)');
  for (const u of Object.values(p)) assert.equal(q(u).get('item'), 'S2C_X');
});
