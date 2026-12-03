// A saved copy of live data for when the phone is offline. Pure apart from the storage passed in (localStorage in the
// app, a plain object in the tests), so the farmer pages can say "saved copy from …" and never pass old data as live.
//
//   saveCopy(storage, key, data, now)        → keeps { at, data } under the key (silently skips when storage is full)
//   readCopy(storage, key, { now, maxAgeDays }) → { at, data, ageDays } or null when missing, unreadable or too old
//   withSavedCopy(fetchFn, storage, key, opts)  → the live result (and saves it), else the saved copy marked
//                                                  { ...data, saved: { at, ageDays } }, else null
//   rebaseWeather(w, todayISO) → the saved 16-day forecast re-centred on today: `today` index, rain7, rainNext3 and
//                                tmax read again for today's date; null when today is not inside the saved days.
import { parseISO, daysBetween, DAY } from './dates.js';

export const MAX_AGE_DAYS = 7; // a forecast older than this has too few days left ahead to be worth showing

export function saveCopy(storage, key, data, now = Date.now()) {
  if (!storage || data == null) return false;
  try { storage.setItem(key, JSON.stringify({ at: now, data })); return true; } catch { return false; }
}

export function readCopy(storage, key, { now = Date.now(), maxAgeDays = MAX_AGE_DAYS } = {}) {
  if (!storage) return null;
  let raw;
  try { raw = JSON.parse(storage.getItem(key) || 'null'); } catch { return null; }
  if (!raw || typeof raw.at !== 'number' || raw.data == null) return null;
  const ageDays = (now - raw.at) / DAY;
  if (ageDays < 0 || ageDays > maxAgeDays) return null;
  return { at: raw.at, data: raw.data, ageDays: Math.floor(ageDays) };
}

export async function withSavedCopy(fetchFn, storage, key, { now = Date.now(), maxAgeDays = MAX_AGE_DAYS, rebase = null } = {}) {
  let live = null;
  try { live = await fetchFn(); } catch { live = null; }
  if (live) { saveCopy(storage, key, live, now); return live; }
  const copy = readCopy(storage, key, { now, maxAgeDays });
  if (!copy) return null;
  const data = rebase ? rebase(copy.data) : copy.data;
  return data ? { ...data, saved: { at: copy.at, ageDays: copy.ageDays } } : null;
}

export function rebaseWeather(w, todayISO) {
  if (!w?.days?.length || !todayISO) return null;
  const k = w.days.findIndex((x) => x.d === todayISO);
  if (k < 0) return null;
  const p = w.days.map((x) => x.rain);
  const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
  // rain7 is the week before today; with fewer saved past days it covers only what is saved
  return { ...w, today: k, date: todayISO, tmax: w.days[k].tmax, rain7: sum(p.slice(Math.max(0, k - 7), k)), rainNext3: sum(p.slice(k + 1, k + 4)) };
}

// Days of forecast still ahead of today in a saved copy (0 when today is the last saved day).
export const daysLeftAhead = (w, today) => (w?.days ?? []).filter((x) => daysBetween(today, parseISO(x.d)) > 0).length;
