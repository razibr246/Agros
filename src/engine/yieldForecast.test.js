import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { holtForecast, pastErrors, forecastYield } from './yieldForecast.js';

const REC = JSON.parse(readFileSync(new URL('../data/harvest/harvest_records.json', import.meta.url)));

test('holt follows a straight trend', () => {
  const f = holtForecast([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(f > 8 && f < 9.2, String(f));
});

test('forecast uses only the records it is given (no peeking)', () => {
  const recs = REC.crops.rice.records.filter((r) => r.year <= 2015);
  const f = forecastYield(recs);
  assert.equal(f.year, 2016);
  assert.ok(f.low < f.forecast && f.forecast < f.high);
  assert.ok(f.halfWidth >= 0.23);
});

test('walk-forward hit rate on 2013-2024 matches the measured 85.9% (same method as run_yield.py)', () => {
  let n = 0, hit = 0, inRange = 0;
  for (const c of Object.values(REC.crops)) {
    for (const e of pastErrors(c.records)) if (e.year >= 2013 && e.year <= 2024) { n++; if (Math.abs(e.err) <= 0.1) hit++; }
  }
  assert.ok(n >= 300, String(n));
  assert.ok(Math.abs(hit / n - 0.859) < 0.01, `${hit}/${n}`);
});

test('too short a record gives no forecast', () => {
  assert.equal(forecastYield([{ year: 2020, yieldTHa: 1 }, { year: 2021, yieldTHa: 1.1 }]), null);
});
