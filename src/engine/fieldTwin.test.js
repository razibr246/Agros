import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFieldTwin, clusterOutbreakAlerts } from './fieldTwin.js';

test('computeFieldTwin falls back safely to satellite-only when sensor is missing or stale', () => {
  const missing = computeFieldTwin({ satellite: { airT: 28, rh: 70, vwc: 30 }, sensor: null });
  assert.equal(missing.sensorMissing, true);
  assert.equal(missing.source, 'satellite');
  assert.equal(missing.status, 'satellite_only');
  assert.deepEqual(missing.flags, ['TWIN_SENSOR_MISSING']);

  const stale = computeFieldTwin({
    satellite: { airT: 28, rh: 70 },
    sensor: { airT: 32, rh: 90, ageS: 7200 },
    maxSensorAgeS: 3600,
  });
  assert.equal(stale.stale, true);
  assert.equal(stale.status, 'satellite_only');
  assert.deepEqual(stale.flags, ['TWIN_SENSOR_STALE']);
});

test('computeFieldTwin computes deltas, flags fungal/heat micro-climate risk, and labels source honestly', () => {
  const aligned = computeFieldTwin({
    satellite: { airT: 26, rh: 68, vwc: 32, waterCm: 2 },
    sensor: { airT: 26.5, rh: 70, vwc: 31, waterCm: 2.2, leafPct: 20, ageS: 60 },
    source: 'sensor',
  });
  assert.equal(aligned.source, 'sensor');
  assert.equal(aligned.status, 'aligned');
  assert.equal(aligned.deltas.airT, 0.5);
  assert.equal(aligned.deltas.rh, 2);
  assert.equal(aligned.fungalWatch, false);

  const fungal = computeFieldTwin({
    satellite: { airT: 24, rh: 76, vwc: 30 },
    sensor: { airT: 23, rh: 91, vwc: 33, leafPct: 80, ageS: 120 },
    source: 'simulated',
  });
  assert.equal(fungal.source, 'simulated');
  assert.equal(fungal.status, 'alert');
  assert.equal(fungal.fungalWatch, true);
  assert.ok(fungal.flags.includes('MICRO_MORE_HUMID'));
  assert.ok(fungal.flags.includes('TWIN_FUNGAL_WATCH'));

  const heat = computeFieldTwin({
    satellite: { airT: 32, rh: 55, vwc: 28 },
    sensor: { airT: 36, rh: 50, vwc: 18, ageS: 60 },
    source: 'simulated',
  });
  assert.equal(heat.heatWatch, true);
  assert.equal(heat.status, 'alert');
  assert.ok(heat.flags.includes('MICRO_WARMER'));
  assert.ok(heat.flags.includes('MICRO_DRIER_SOIL'));
});

test('clusterOutbreakAlerts groups fresh reports, excludes stale ones, and always requires officer approval', () => {
  const now = 1_800_000_000_000;
  const h = 3600 * 1000;
  const reports = [
    { upazilaId: 'dhaka-dhamrai', crop: 'boro', hazard: 'rice-blast', severity: 'medium', source: 'sample', at: now - 2 * h },
    { upazilaId: 'dhaka-dhamrai', crop: 'boro', hazard: 'rice-blast', severity: 'medium', source: 'sample', at: now - 6 * h },
    // Stale report (older than 72h) must be ignored
    { upazilaId: 'rajshahi-godagari', crop: 'potato', hazard: 'late-blight', severity: 'high', source: 'doctor', at: now - 90 * h },
    { upazilaId: 'rajshahi-godagari', crop: 'potato', hazard: 'late-blight', severity: 'medium', source: 'doctor', at: now - 3 * h },
    // Single report below minClusterCount must not alert
    { upazilaId: 'sylhet-gowainghat', crop: 'aman', hazard: 'flood', severity: 'low', source: 'sensor', at: now - 1 * h },
  ];

  const clusters = clusterOutbreakAlerts(reports, { minClusterCount: 2, maxAgeHours: 72, now });
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].upazilaId, 'dhaka-dhamrai');
  assert.equal(clusters[0].count, 2);
  assert.equal(clusters[0].level, 'watch');
  assert.equal(clusters[0].sampleOnly, true);
  assert.equal(clusters[0].needsOfficerApproval, true);

  // Adding a 3rd report escalates to high
  const high = clusterOutbreakAlerts([
    ...reports,
    { upazilaId: 'dhaka-dhamrai', crop: 'boro', hazard: 'rice-blast', severity: 'high', source: 'doctor', at: now - 1 * h },
  ], { minClusterCount: 2, maxAgeHours: 72, now });
  assert.equal(high[0].level, 'high');
  assert.equal(high[0].count, 3);
  assert.equal(high[0].sampleOnly, false);
  assert.equal(high[0].needsOfficerApproval, true);
});
