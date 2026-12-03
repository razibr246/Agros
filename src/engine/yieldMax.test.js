import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { yieldForecast, sowingScenarios, hindcastAdvice, MODELS, RECORD_OF } from './yieldMax.js';
import { makeClimate } from './climate.js';
import { RABI_CROPS } from './crops.js';

const records = JSON.parse(readFileSync(new URL('../data/harvest/harvest_records.json', import.meta.url)));
const clim = makeClimate(JSON.parse(readFileSync(new URL('../data/climate/climate_dhamrai.json', import.meta.url))));

test('models only see the years before the target', () => {
  const ys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  assert.equal(MODELS.persistence.f(ys), 16);
  assert.ok(Math.abs(MODELS.trend.f(ys) - 17) < 1e-9);
  assert.ok(Math.abs(MODELS.holt.f(ys) - 17) < 0.05);
});

test('a steady trend is forecast close, with a narrow range that holds', () => {
  const series = Array.from({ length: 50 }, (_, i) => ({ year: 1975 + i, yieldTHa: 2 + 0.05 * i + 0.03 * Math.sin(i * 1.7) }));
  const f = yieldForecast(series);
  assert.notEqual(f.best, 'persistence');
  assert.ok(f.skill > 0.3, `skill ${f.skill}`);
  assert.equal(f.forecast.year, 2025);
  assert.ok(f.forecast.low < f.forecast.yieldTHa && f.forecast.yieldTHa < f.forecast.high);
  assert.ok(f.coverage.rate > 0.6);
  assert.equal(yieldForecast(series.slice(0, 10)), null);
});

test('real FAOSTAT rice: forecast for 2025, scored on 2001–2024 only, model scores reported for all three', () => {
  const f = yieldForecast(records.crops[RECORD_OF.boro].records);
  assert.equal(f.forecast.year, 2025);
  assert.equal(f.history[0].year, 2001);
  assert.equal(f.history.at(-1).year, 2024);
  assert.deepEqual(Object.keys(f.scores).sort(), ['holt', 'persistence', 'trend']);
  assert.ok(f.scores[f.best].mape <= f.scores.persistence.mape);
  assert.ok(f.forecast.yieldTHa > 3 && f.forecast.yieldTHa < 8);
  assert.ok(f.coverage.tried >= 10);
});

test('scenarios: every crop × sowing day through the real seasons', () => {
  const sc = sowingScenarios(clim, [RABI_CROPS.boro, RABI_CROPS.wheat]);
  assert.equal(sc.length, 2);
  assert.equal(sc[0].rows.length, 5);
  for (const r of sc[0].rows) assert.ok(r.all.n >= 20 && r.all.safe <= r.all.n);
  assert.deepEqual(sowingScenarios(null, [RABI_CROPS.boro]), []);
});

test('hindcast: picks use earlier seasons only; outcomes add up', () => {
  const h = hindcastAdvice(clim, RABI_CROPS.boro);
  assert.ok(h.n >= 15);
  assert.equal(h.saved + h.cost + h.bothSafe + h.bothCrossed, h.n);
  assert.equal(h.advisedSafe - h.usualSafe, h.net);
  assert.equal(h.seasons[0].season, 2007); // six earlier seasons needed first
  assert.equal(hindcastAdvice(null, RABI_CROPS.boro), null);
});
