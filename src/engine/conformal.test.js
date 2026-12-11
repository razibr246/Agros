// M1 unit tests: split-conformal 90% yield intervals, FTW 10m non-cadastral safeguard,
// Village/Block Agro-Polygon scale-mismatch helper, provenance KINDS, climate sentinel filtering,
// and deterministic VPD / 16-day forecast URL checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitConformalQuantile, conformalYieldInterval, evaluateConformalCoverage } from './conformal.js';
import { FTW_SAFEGUARD, ftwBoundaryMetadata, agroPolygonScaleMismatch, HARMONIZE } from './harmonize.js';
import { KINDS } from './provenance.js';
import { makeClimate, stationCorrect } from './climate.js';
import { computeVpdKpa, forecastUrl, fetchForecast } from './forecast.js';
import { CLIMATE_IN_APP } from '../../vite.config.js';

test('splitConformalQuantile computes exact finite-sample 90% rank ceil((n+1)*(1-alpha))', () => {
  const residuals = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  // n = 10, alpha = 0.10 -> ceil(11 * 0.9) = ceil(9.9) = 10 -> index 9 -> 1.0
  const q10 = splitConformalQuantile(residuals, 0.10);
  assert.equal(q10.n, 10);
  assert.equal(q10.exactFiniteSample, true);
  assert.equal(q10.q, 1.0);

  // n = 19 -> ceil(20 * 0.9) = 18 -> index 17
  const res19 = Array.from({ length: 19 }, (_, i) => (i + 1) * 0.1);
  const q19 = splitConformalQuantile(res19, 0.10);
  assert.equal(q19.index, 17);
  assert.ok(Math.abs(q19.q - 1.8) < 1e-9);

  assert.equal(splitConformalQuantile([], 0.10), null);
});

test('conformalYieldInterval builds distribution-free 90% interval & empirical coverage holds', () => {
  const calPairs = Array.from({ length: 50 }, (_, i) => ({
    pred: 4.5,
    actual: 4.5 + ((i % 2 === 0 ? 1 : -1) * ((i % 10) + 1) * 0.1),
  }));
  const iv = conformalYieldInterval({ prediction: 4.8, calibrationPairs: calPairs, alpha: 0.10 });
  assert.equal(iv.coveragePct, 90);
  assert.equal(iv.distributionFree, true);
  assert.equal(iv.method, 'split-conformal');
  assert.equal(iv.exactFiniteSample, true);
  assert.ok(iv.lower < 4.8 && iv.upper > 4.8);
  assert.ok(Math.abs(iv.halfWidth - 1.0) < 1e-6);

  // Clamped at minYield = 0
  const lowIv = conformalYieldInterval({ prediction: 0.4, residuals: [0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6], alpha: 0.10 });
  assert.equal(lowIv.lower, 0);

  // Empirical coverage on exchangeable synthetic holdout >= 90%
  const testPairs = Array.from({ length: 100 }, (_, i) => ({
    pred: 4.0,
    actual: 4.0 + ((i % 2 === 0 ? 1 : -1) * ((i % 10) + 1) * 0.1),
  }));
  const cov = evaluateConformalCoverage(testPairs, iv.halfWidth);
  assert.ok(cov.empiricalCoverage >= 0.90, `expected >= 0.90, got ${cov.empiricalCoverage}`);
});

test('FTW 10m non-cadastral safeguard metadata marks non-cadastral & non-ownership', () => {
  assert.equal(FTW_SAFEGUARD.resolutionM, 10);
  assert.equal(FTW_SAFEGUARD.isCadastral, false);
  assert.equal(FTW_SAFEGUARD.legalOwnershipProof, false);
  assert.equal(FTW_SAFEGUARD.requiresGroundVerification, true);
  assert.ok(HARMONIZE.ftw10m);

  const meta = ftwBoundaryMetadata({ parcelId: 'DHM-CH-0142', verified: true });
  assert.equal(meta.isCadastral, false);
  assert.equal(meta.legalOwnershipProof, false);
  assert.equal(meta.verified, false);
  assert.equal(meta.parcelId, 'DHM-CH-0142');
  assert.match(meta.caveat.en, /NOT cadastral/i);
});

test('50-500 ha Village/Block Agro-Polygon scale-mismatch helper flags <= 1 ha smallholder plots', () => {
  const mismatch = agroPolygonScaleMismatch({ polygonHa: 120, fieldHa: 0.4 });
  assert.equal(mismatch.mismatch, true);
  assert.equal(mismatch.severity, 'severe');
  assert.equal(mismatch.isSmallholder, true);
  assert.equal(mismatch.isVillageBlockPolygon, true);
  assert.equal(mismatch.allowFieldPrescription, false);
  assert.equal(mismatch.scaleRatio, 300);
  assert.match(mismatch.warning.en, /Scale mismatch/);

  // Using areaDec (e.g. 50 decimal = ~0.2023 ha <= 1 ha) and 50 ha block
  const byDec = agroPolygonScaleMismatch({ blockHa: 50, areaDec: 50 });
  assert.equal(byDec.mismatch, true);
  assert.equal(byDec.severity, 'severe');
  assert.equal(byDec.isSmallholder, true);

  // Field-scale polygon (e.g. 1.2 ha) on a 0.5 ha field -> no severe mismatch
  const fine = agroPolygonScaleMismatch({ polygonHa: 1.2, fieldHa: 0.5 });
  assert.equal(fine.mismatch, false);
  assert.equal(fine.severity, 'none');
  assert.equal(fine.allowFieldPrescription, true);
});

test('provenance KINDS includes PROJECTION, ASSUMPTION, SIMULATED, and AI alongside existing kinds', () => {
  for (const k of ['SAT', 'STATION', 'MODEL', 'RECORD', 'RULE', 'DEMO', 'PROJECTION', 'ASSUMPTION', 'SIMULATED', 'AI']) {
    assert.ok(KINDS[k]?.bn && KINDS[k]?.en, `missing bilingual label for ${k}`);
  }
});

test('climate.js filters <= -998 (including -999) sentinel values to null in makeClimate and stationCorrect', () => {
  const raw = {
    provenance: { status: 'REAL' },
    start: '2025-01-01',
    tmax: [30, -999, -998, 32],
    tmin: [15, 16, -999, 18],
    prec: [0, -998.5, 5, 0],
    rh: [70, -999, 75, 80],
    srad: [15, 16, -999, 18],
  };
  const clim = makeClimate(raw);
  assert.equal(clim.val('tmax', Date.parse('2025-01-01T00:00:00Z')), 30);
  assert.equal(clim.val('tmax', Date.parse('2025-01-02T00:00:00Z')), null);
  assert.equal(clim.val('tmax', Date.parse('2025-01-03T00:00:00Z')), null);
  assert.equal(clim.val('tmin', Date.parse('2025-01-03T00:00:00Z')), null);
  assert.equal(clim.val('prec', Date.parse('2025-01-02T00:00:00Z')), null);
  assert.equal(clim.val('rh', Date.parse('2025-01-02T00:00:00Z')), null);
  assert.equal(clim.val('srad', Date.parse('2025-01-03T00:00:00Z')), null);
  assert.equal(clim.raw.tmax[1], null);
  assert.equal(clim.raw.tmax[2], null);

  // stationCorrect also ignores -999
  const corrected = stationCorrect(
    { start: '2010-01-01', tmax: [-999, 25], tmin: [12, -999], provenance: {} },
    { name: 'test', km: 5, urban: false, tmax: new Array(12).fill(24), tmin: new Array(12).fill(12) },
  );
  assert.equal(corrected.tmax[0], null);
  assert.equal(corrected.tmin[1], null);
});

test('forecast.js computes deterministic VPD (kPa), builds 16-day VPD URL, and parses VPD cleanly', async () => {
  // At 30°C and 50% RH: es = 0.6108 * exp(17.27*30/267.3) = 4.243 kPa -> VPD ≈ 2.12 kPa
  const vpd = computeVpdKpa(30, 50);
  assert.ok(vpd > 2.1 && vpd < 2.15, `unexpected VPD ${vpd}`);
  assert.equal(computeVpdKpa(25, 100), 0);
  assert.equal(computeVpdKpa(null, 50), null);

  const url = forecastUrl(24.47, 88.32);
  assert.match(url, /forecast_days=16/);
  assert.match(url, /vapour_pressure_deficit/);

  assert.ok(CLIMATE_IN_APP.has('rh') && CLIMATE_IN_APP.has('srad') && CLIMATE_IN_APP.has('tmax'));

  // Mock fetch to verify fetchForecast parsing of 16-day hourly vapour_pressure_deficit
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      current: { time: '2026-04-01T12:00', temperature_2m: 34, relative_humidity_2m: 45, precipitation: 0, weather_code: 0, wind_speed_10m: 8, wind_direction_10m: 180, is_day: 1 },
      hourly: {
        time: ['2026-04-01T12:00', '2026-04-01T13:00'],
        temperature_2m: [34, 35],
        precipitation_probability: [10, 15],
        relative_humidity_2m: [45, 40],
        vapour_pressure_deficit: [2.93, null],
        wind_speed_10m: [8, 9],
        wind_direction_10m: [180, 185],
        weather_code: [0, 0],
        is_day: [1, 1],
      },
      daily: {
        time: ['2026-04-01'],
        weather_code: [0],
        temperature_2m_max: [35],
        temperature_2m_min: [24],
        precipitation_probability_max: [15],
        precipitation_sum: [0],
        wind_speed_10m_max: [9],
      },
    }),
  });
  try {
    const fc = await fetchForecast(24.47, 88.32);
    assert.equal(fc.hours[0].vpd, 2.93);
    assert.ok(fc.hours[1].vpd > 3.3 && fc.hours[1].vpd < 3.4, 'falls back to computeVpdKpa when API null');
    assert.equal(fc.current.vpd, 2.93);
    assert.ok(fc.days[0].vpdMax >= 3.3);
  } finally {
    globalThis.fetch = origFetch;
  }
});
