import test from 'node:test';
import assert from 'node:assert/strict';
import { nightWatch, normalTmin, NIGHT } from './nightHeat.js';
import { ymd, iso } from './dates.js';

// A fake record: night low is 20 °C every day of every year.
const clim = { val: (v, t) => (v === 'tmin' && Number.isFinite(t) ? 20 : undefined) };
const days = (n, tmin) =>
  Array.from({ length: n }, (_, i) => ({ d: iso(ymd(2026, 4, 1 + i)), tmin }));

test('normal night low is the mean of the record on that calendar day', () => {
  assert.equal(normalTmin(clim, '2026-04-03'), 20);
  assert.equal(normalTmin({ val: () => null }, '2026-04-03'), null);
});

test('only rice, only with enough nights and a normal', () => {
  assert.equal(nightWatch({ crop: { id: 'wheat' }, forecast: days(10, 25), clim }), null);
  assert.equal(nightWatch({ crop: { id: 'boro' }, forecast: days(NIGHT.minNights - 1, 25), clim }), null);
  assert.equal(nightWatch({ crop: { id: 'boro' }, forecast: days(10, 25), clim: null }), null);
});

test('levels follow the anomaly against the normal, never a fixed night temperature', () => {
  assert.equal(nightWatch({ crop: { id: 'boro' }, forecast: days(10, 22.5), clim }).level, 'warm');
  assert.equal(nightWatch({ crop: { id: 'aus' }, forecast: days(10, 21.2), clim }).level, 'mild');
  const n = nightWatch({ crop: { id: 'aman' }, forecast: days(10, 20.4), clim });
  assert.equal(n.level, 'normal');
  assert.equal(n.meanAnom, 0.4);
  // 26 °C nights over a 26 °C normal are not "warm": no 25 °C cut-off
  const hotPlace = { val: (v) => (v === 'tmin' ? 26 : undefined) };
  assert.equal(nightWatch({ crop: { id: 'boro' }, forecast: days(10, 26), clim: hotPlace }).level, 'normal');
});

test('nights up to today are skipped; the source is cited, no yield loss is computed', () => {
  const r = nightWatch({ crop: { id: 'boro' }, forecast: days(12, 23), clim, today: ymd(2026, 4, 3) });
  assert.equal(r.nights.length, 9);
  assert.equal(r.warmNights, 9);
  assert.match(r.source.cite, /PNAS 101/);
  assert.equal('yieldLoss' in r, false);
});

test('nights before planting do not count', () => {
  const f = days(12, 23);
  assert.equal(nightWatch({ crop: { id: 'boro' }, forecast: f, clim, plantT: ymd(2026, 5, 1) }), null);
  assert.equal(nightWatch({ crop: { id: 'boro' }, forecast: f, clim, plantT: ymd(2026, 4, 6) }).nights.length, 7);
});
