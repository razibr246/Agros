import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWatch, makeWatch, addWatch, checkWatch, runWatches, pruneWatches, MAX_WATCHES, STALE_HOURS } from './chakraWatch.js';

const NOW = Date.parse('2026-12-04T06:00:00Z');
const day = (date, o = {}) => ({ date, max: 28, min: 16, pop: 10, rain: 0, ...o });
function hoursFor(date, o = {}) {
  return Array.from({ length: 24 }, (_, h) => ({
    time: `${date}T${String(h).padStart(2, '0')}:00`, date, hour: h, day: h >= 6 && h <= 18,
    temp: 28, rh: 60, wind: 8, pop: 0, ...o,
  }));
}
const fc = (hours, days, extra = {}) => ({ hours, days, fetchedAt: NOW - 3_600_000, now: hours[0]?.time, ...extra });

test('only a request to keep watch becomes a watch, in Bangla or English, with its number', () => {
  assert.deepEqual(parseWatch('স্প্রে করার নিরাপদ সময় হলে জানাবেন'), { kind: 'spray', params: {} });
  assert.deepEqual(parseWatch('৩০ মিমি এর বেশি বৃষ্টি হলে সতর্ক করো'), { kind: 'rain', params: { mm: 30 } });
  assert.deepEqual(parseWatch('Warn me if it gets hotter than 37'), { kind: 'heat', params: { c: 37 } });
  assert.equal(parseWatch('কাল কি বৃষ্টি হবে?'), null, 'a plain question is answered, not watched');
  assert.equal(parseWatch('tell me a story'), null);
});

test('watches are capped, never duplicated, and last at most two weeks', () => {
  let ws = [];
  ws = addWatch(ws, makeWatch({ kind: 'rain', now: NOW })).watches;
  assert.equal(addWatch(ws, makeWatch({ kind: 'rain', now: NOW })).refused, 'duplicate');
  for (let i = 0; i < 20; i++) ws = addWatch(ws, makeWatch({ kind: 'reply', target: `r${i}`, now: NOW })).watches;
  assert.equal(ws.filter((w) => w.status === 'active').length, MAX_WATCHES);
  const long = makeWatch({ kind: 'heat', days: 90, now: NOW });
  assert.equal((long.expires - NOW) / 86_400_000, 14);
});

test('a spray watch fires on the same window the spray card shows, and only once', () => {
  const w = makeWatch({ kind: 'spray', now: NOW });
  const windy = fc(hoursFor('2026-12-04', { wind: 25 }), [day('2026-12-04')]);
  assert.equal(checkWatch(w, { forecast: windy, now: NOW }).status, 'active');
  const calm = fc([...hoursFor('2026-12-04', { wind: 25 }), ...hoursFor('2026-12-05')], [day('2026-12-04'), day('2026-12-05')]);
  const r = runWatches([w], { forecast: calm, now: NOW });
  assert.equal(r.alerts.length, 1);
  assert.equal(r.alerts[0].evidence.date, '2026-12-05');
  assert.equal(r.alerts[0].tag, 'MODEL');
  assert.match(r.alerts[0].say.en, /label/);
  assert.equal(runWatches(r.watches, { forecast: calm, now: NOW }).alerts.length, 0, 'a fired watch stays quiet');
});

test('rain, heat and cold watches fire on the first forecast day past their limit', () => {
  const days = [day('2026-12-04'), day('2026-12-05', { rain: 42.4, pop: 80, max: 36, min: 10 })];
  const f = fc(hoursFor('2026-12-04'), days);
  const rain = checkWatch(makeWatch({ kind: 'rain', params: { mm: 30 }, now: NOW }), { forecast: f, now: NOW });
  assert.deepEqual(rain.alert.evidence, { date: '2026-12-05', mm: 42, chance: 80 });
  assert.equal(checkWatch(makeWatch({ kind: 'heat', params: { c: 35 }, now: NOW }), { forecast: f, now: NOW }).alert.evidence.c, 36);
  assert.equal(checkWatch(makeWatch({ kind: 'cold', params: { c: 12 }, now: NOW }), { forecast: f, now: NOW }).alert.evidence.c, 10);
  assert.equal(checkWatch(makeWatch({ kind: 'heat', params: { c: 40 }, now: NOW }), { forecast: f, now: NOW }).status, 'active');
});

test('a stale saved forecast never fires a watch; a fresh saved copy fires but says it is saved', () => {
  const days = [day('2026-12-04', { rain: 50, pop: 90 })];
  const old = fc(hoursFor('2026-12-04'), days, { fetchedAt: NOW - (STALE_HOURS + 1) * 3_600_000, saved: true });
  assert.equal(checkWatch(makeWatch({ kind: 'rain', now: NOW }), { forecast: old, now: NOW }).status, 'waiting');
  const fresh = fc(hoursFor('2026-12-04'), days, { saved: true });
  assert.equal(checkWatch(makeWatch({ kind: 'rain', now: NOW }), { forecast: fresh, now: NOW }).alert.saved, true);
});

test('a reply watch only proposes a follow-up after the wait, and ends when the office answers', () => {
  const w = makeWatch({ kind: 'reply', target: 'q1', params: { days: 3 }, now: NOW });
  const sent = new Date(NOW - 4 * 86_400_000).toISOString();
  const r = checkWatch(w, { requests: [{ id: 'q1', at: sent }], now: NOW });
  assert.equal(r.status, 'fired');
  assert.deepEqual(r.alert.proposal, { action: 'follow_up', target: 'q1' });
  assert.equal(r.alert.tag, 'RECORD');
  assert.equal(checkWatch(w, { requests: [{ id: 'q1', at: new Date(NOW - 86_400_000).toISOString() }], now: NOW }).status, 'active');
  assert.equal(checkWatch(w, { requests: [{ id: 'q1', at: sent, reply: 'ok' }], now: NOW }).status, 'expired');
});

test('watches expire, and old finished ones are pruned', () => {
  const w = makeWatch({ kind: 'heat', days: 1, now: NOW });
  const later = NOW + 2 * 86_400_000;
  const r = runWatches([w], { forecast: fc(hoursFor('2026-12-06'), [day('2026-12-06', { max: 40 })]), now: later });
  assert.equal(r.watches[0].status, 'expired');
  assert.equal(r.alerts.length, 0);
  assert.equal(pruneWatches(r.watches, later + 40 * 86_400_000).length, 0);
});
