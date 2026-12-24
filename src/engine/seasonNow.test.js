import test from 'node:test';
import assert from 'node:assert/strict';
import { seasonNow, waterLight, weakMatch, forecastFrom } from './seasonNow.js';
import { RABI_CROPS } from './crops.js';

const day = (s) => Date.parse(`${s}T00:00:00Z`);
const today = day('2026-12-23');

test('a sowing day that has passed is never worded as something still to do', () => {
  const late = seasonNow({ crop: RABI_CROPS.lentil, t0: day('2026-11-19'), late: true }, today);
  assert.equal(late.state, 'late');
  assert.match(late.line.en, /last good day was 19 Nov/);
  assert.doesNotMatch(late.line.en, /sow 19 Nov/i);
  const field = seasonNow({ crop: RABI_CROPS.lentil, t0: day('2026-11-19'), planted: true }, today);
  assert.equal(field.state, 'field');
  assert.equal(field.days, 34);
  assert.match(field.line.en, /day 34/);
  const open = seasonNow({ crop: RABI_CROPS.boro, t0: day('2027-01-15') }, today);
  assert.equal(open.state, 'open');
  assert.equal(open.days, 23);
  assert.match(open.line.en, /transplant 15 Jan/);
  assert.equal(seasonNow({ crop: RABI_CROPS.boro, t0: today }, today).state, 'open', 'today still counts');
});

test('the water light follows the engine: orange and red both mean water today, and no data is never "fine"', () => {
  assert.equal(waterLight({ color: 'ORANGE' }), 'now');
  assert.equal(waterLight({ color: 'RED' }), 'now');
  assert.equal(waterLight({ color: 'YELLOW' }), 'check');
  assert.equal(waterLight({ color: 'GREEN' }), 'ok');
  assert.equal(waterLight(null), 'check');
  assert.equal(waterLight({ color: 'GREEN', fw: { mode: 'before' } }, 'open'), 'before');
});

test('the forecast starts today, not at the start of the 92-day history', () => {
  const days = Array.from({ length: 108 }, (_, i) => ({ d: `d${i}` }));
  assert.deepEqual(forecastFrom({ days, today: 92 }).map((x) => x.d), ['d92', 'd93', 'd94']);
  assert.deepEqual(forecastFrom({ days }), []);
  assert.deepEqual(forecastFrom(null), []);
});

test('a weak match says so and names the better crops that are too late to sow', () => {
  const boro = { crop: { id: 'boro', name: { bn: 'বোরো ধান', en: 'Boro rice' } }, score: 33 };
  const lentil = { crop: { id: 'lentil', name: { bn: 'মসুর ডাল', en: 'Lentil' } }, score: 74, late: true };
  assert.match(weakMatch(boro, [boro, lentil]).en, /lentil\) can no longer be sown on time/);
  assert.doesNotMatch(weakMatch(boro, [boro, { ...lentil, late: false }]).en, /no longer/);
  assert.equal(weakMatch({ ...boro, score: 71 }, [lentil]), null);
  assert.equal(weakMatch({ ...boro, planted: true }, [lentil]), null);
});
