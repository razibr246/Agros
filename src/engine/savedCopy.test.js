// The offline saved copy: live data is saved and passed through; when the fetch fails, the saved copy comes back
// marked with its date, never as live; too old or unreadable copies are dropped; a saved forecast is re-centred on today.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveCopy, readCopy, withSavedCopy, rebaseWeather, daysLeftAhead, MAX_AGE_DAYS } from './savedCopy.js';
import { ymd, addDays, iso, DAY } from './dates.js';

const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, m }; };
const T0 = Date.UTC(2027, 2, 20, 6);

test('live result is saved and returned as it is', async () => {
  const st = mem();
  const r = await withSavedCopy(async () => ({ v: 1 }), st, 'k', { now: T0 });
  assert.deepEqual(r, { v: 1 });
  assert.equal(readCopy(st, 'k', { now: T0 }).data.v, 1);
});

test('offline: the saved copy is returned, marked with when it was saved', async () => {
  const st = mem();
  saveCopy(st, 'k', { v: 2 }, T0);
  const r = await withSavedCopy(async () => null, st, 'k', { now: T0 + 2.5 * DAY });
  assert.equal(r.v, 2);
  assert.deepEqual(r.saved, { at: T0, ageDays: 2 });
  const thrown = await withSavedCopy(async () => { throw new Error('offline'); }, st, 'k', { now: T0 + DAY });
  assert.equal(thrown.saved.at, T0);
});

test('a copy older than the limit, from the future or unreadable is not used', async () => {
  const st = mem();
  saveCopy(st, 'k', { v: 3 }, T0);
  assert.equal(readCopy(st, 'k', { now: T0 + (MAX_AGE_DAYS + 1) * DAY }), null);
  assert.equal(readCopy(st, 'k', { now: T0 - DAY }), null);
  st.setItem('bad', '{not json');
  assert.equal(readCopy(st, 'bad', { now: T0 }), null);
  assert.equal(await withSavedCopy(async () => null, mem(), 'none', { now: T0 }), null);
  assert.equal(saveCopy(null, 'k', {}), false);
  assert.equal(saveCopy({ setItem: () => { throw new Error('full'); } }, 'k', {}), false);
});

test('a saved forecast is re-centred on today, or dropped when today is not in it', () => {
  const t = ymd(2027, 3, 20);
  const days = Array.from({ length: 24 }, (_, i) => ({ d: iso(addDays(t, i - 7)), rain: i === 9 ? 10 : 1, tmax: 30 + (i % 3) }));
  const w = { days, today: 7, date: iso(t), rain7: 7, rainNext3: 3, tmax: 31 };
  const two = iso(addDays(t, 2));
  const r = rebaseWeather(w, two);
  assert.equal(r.today, 9);
  assert.equal(r.date, two);
  assert.equal(r.tmax, days[9].tmax);
  assert.equal(r.rain7, 7);
  assert.equal(r.rainNext3, 3);
  assert.equal(daysLeftAhead(r, addDays(t, 2)), 14);
  assert.equal(rebaseWeather(w, iso(addDays(t, 30))), null);
  assert.equal(rebaseWeather(null, two), null);
});

test('withSavedCopy applies the rebase to the saved copy only', async () => {
  const st = mem();
  saveCopy(st, 'w', { days: [{ d: '2027-03-20' }], today: 0 }, T0);
  const r = await withSavedCopy(async () => null, st, 'w', { now: T0 + DAY, rebase: () => null });
  assert.equal(r, null); // nothing useful left: say offline, not show old weather
});
