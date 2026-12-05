// The per-upazila harvest test (scripts/build/train_upazila_yield.py): GDHY cell yields 1981-2016 and NASA POWER
// weather, every forecast from earlier years only, methods chosen on 1991-2003 and scored once on 2004-2016.
// It is evidence, not an app forecast: no method came near 95% within ±10%, so the app keeps its national forecast
// (engine/yieldForecast.js) and must not show these as per-upazila numbers. Rerun the script and update if data changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const model = read('../data/models/upazila_yield_model.json');
const gdhy = read('../data/harvest/gdhy_upazila.json');

test('the per-upazila yields are labelled as model estimates with their source and licence', () => {
  assert.equal(gdhy.status, 'MODEL');
  assert.equal(gdhy.license, 'CC BY 4.0');
  assert.equal(Object.keys(gdhy.crops.rice_major.upazilas).length, 7);
  assert.equal(model.provenance.test, '2004-2016');
});

test('scores are exact counts on the held-out years, and the chosen method was picked on the earlier years', () => {
  for (const [crop, c] of Object.entries(model.crops)) {
    for (const k of ['preseason', 'inseason']) {
      const m = c.chosen[k], t = c.results[m].test;
      assert.equal(t.within10, Math.round(t.share10 * t.n) || t.within10, crop);
      const others = Object.entries(c.results).filter(([n]) => (k === 'preseason') === ['last', 'trend', 'holt'].includes(n));
      assert.ok(others.every(([, r]) => r.select.share10 <= c.results[m].select.share10), `${crop} ${k}: chosen on 1991-2003`);
    }
    assert.ok(c.test.preseason.share10 < 0.95, `${crop}: measured below 95%, so not shown as a forecast`);
  }
});
