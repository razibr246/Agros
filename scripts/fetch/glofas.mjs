#!/usr/bin/env node
// Download each upazila's river-flow history from GloFAS v4 (Copernicus Emergency Management Service) through the
// Open-Meteo flood API (no key), pick the river cell, and write:
//   src/data/water/glofas_history.json  daily discharge (m³/s) since 1997 at each upazila's river cell (tests, rebuilds)
//   src/data/water/glofas_cells.json    the cell, its levels (dischargeLevels) and whether the check applies (the app)
//
//   node scripts/fetch/glofas.mjs            daily: keep the saved cells, refetch the last 120 days (scripts/refresh-data.sh)
//   node scripts/fetch/glofas.mjs --search   look for each upazila's river cell again (expensive: many cells)
//   node scripts/fetch/glofas.mjs --full     download every cell's whole history again
// Open-Meteo's free tier limits requests by the minute and the hour; the script waits and resumes. Each upazila is
// written as soon as it is done, so a run that stops part-way keeps what it finished.
//
// The river cell: GloFAS cells are 0.05° (about 5 km), so the cell nearest the upazila centre is often a small stream or
// no river at all (Open-Meteo's docs warn the nearest river may be wrong). Every cell centre inside the upazila's box is
// read for 2021–2023 and the one with the largest median flow is kept: the main river where it leaves the box.
// GloFAS models river flow from rain and runoff; it has no tides or storm surge, so tidal places are marked
// `applies: false` with the reason, as are places where no cell carries a river. Docs: https://open-meteo.com/en/docs/flood-api
import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { UPAZILAS } from '../../src/data/upazilas.js';
import { dischargeLevels } from '../../src/engine/riverFlood.js';
import { parseISO, daysBetween, addDays, iso } from '../../src/engine/dates.js';

const API = 'https://flood-api.open-meteo.com/v1/flood';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_HIST = path.join(ROOT, 'src', 'data', 'water', 'glofas_history.json');
const OUT_CELLS = path.join(ROOT, 'src', 'data', 'water', 'glofas_cells.json');
const START = '1997-01-01'; // Open-Meteo returns no values before this for these cells, although its docs say 1984
const RECENT = 120; // days refetched on a daily run: the seamless series replaces forecast days with consolidated ones
const SEARCH = process.argv.includes('--search'), FULL = process.argv.includes('--full');
const MIN_MEDIAN = 25; // m³/s: below this the box has no river GloFAS resolves (assumption, docs/THRESHOLDS.md)
const SMALL_MEDIAN = 100; // m³/s: a small river at 5 km; checked, but flagged as less reliable (assumption)
// Tidal rivers: the flow there is set by the tide twice a day, which GloFAS does not model (hand-entered, with reason).
const TIDAL = {
  dacope: { bn: 'জোয়ার-ভাটার নদী: GloFAS জোয়ার বা জলোচ্ছ্বাস হিসাব করে না', en: 'Tidal rivers: GloFAS does not model tides or storm surge' },
  bakerganj: { bn: 'জোয়ার-ভাটার নদী: GloFAS জোয়ার বা জলোচ্ছ্বাস হিসাব করে না', en: 'Tidal rivers: GloFAS does not model tides or storm surge' },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const yesterday = () => new Date(Date.now() - 86400e3).toISOString().slice(0, 10);

// On "Minutely API request limit" wait a minute; on the hourly limit wait for the next hour (at most twice).
async function get(params) {
  const url = `${API}?${new URLSearchParams(params)}`;
  let hourly = 0;
  for (let attempt = 0; attempt < 10; attempt++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(180_000) });
    const j = await r.json().catch(() => ({ error: true, reason: `HTTP ${r.status}` }));
    if (!j.error) return { j, url };
    const why = j.reason ?? JSON.stringify(j).slice(0, 300);
    if (!/limit/i.test(why)) throw new Error(`Open-Meteo: ${why}`);
    if (/hour/i.test(why)) {
      if (++hourly > 2) break;
      const wait = 3600e3 - (Date.now() % 3600e3) + 60e3;
      console.error(`  hourly limit, waiting ${Math.round(wait / 60e3)} min`);
      await sleep(wait);
    } else {
      console.error('  minute limit, waiting 65 s');
      await sleep(65_000);
    }
  }
  throw new Error('Open-Meteo: still rate limited');
}

// Cell centres of the 0.05° grid (…x25, …x75) inside the box.
function cellsIn([[a, b], [c, d]]) {
  const snap = (x) => Math.floor(x / 0.05) * 0.05 + 0.025;
  const out = [];
  for (let la = snap(a); la <= c; la += 0.05) for (let lo = snap(b); lo <= d; lo += 0.05) {
    if (la >= a && lo >= b) out.push([+la.toFixed(3), +lo.toFixed(3)]);
  }
  return out;
}

const median = (v) => { const s = v.filter((x) => x != null).sort((p, q) => p - q); return s.length ? s[s.length >> 1] : null; };

const load = async (f) => JSON.parse(await readFile(f, 'utf8').catch(() => 'null')) ?? { provenance: null, upazilas: {} };
const hist = await load(OUT_HIST);
const cells = await load(OUT_CELLS);
const end = yesterday();
const provenance = () => ({
  status: 'REAL', kind: 'MODEL', dataset: 'GloFAS v4 river discharge (seamless: consolidated reanalysis 1997–, then forecast), daily, m³/s',
  source: 'Copernicus Emergency Management Service GloFAS, via the Open-Meteo flood API', endpoint: API,
  docs: 'https://open-meteo.com/en/docs/flood-api', licence: 'Open-Meteo data CC BY 4.0; GloFAS © Copernicus EMS',
  cellRule: `largest 2022 median flow among the 0.05° cells inside the upazila box; under ${MIN_MEDIAN} m³/s = no river, under ${SMALL_MEDIAN} m³/s = small river (less reliable)`,
  retrieved: new Date().toISOString().slice(0, 10), start: START, end,
});
async function save() {
  hist.provenance = provenance(); cells.provenance = provenance();
  await writeFile(OUT_HIST, JSON.stringify(hist) + '\n');
  await writeFile(OUT_CELLS, JSON.stringify(cells, null, 2) + '\n');
}
const round = (q) => (q == null ? null : q >= 100 ? Math.round(q) : Math.round(q * 10) / 10);

// The 40-year history once, then only the recent days on top of the saved series.
async function history(id, at) {
  const old = hist.upazilas[id];
  if (!FULL && old?.values?.length && old.cell?.join() === at.join()) {
    const from = iso(addDays(parseISO(old.end), -RECENT));
    const { j } = await get({ latitude: at[0], longitude: at[1], daily: 'river_discharge', start_date: from, end_date: end, cell_selection: 'nearest' });
    const keep = old.values.slice(0, daysBetween(parseISO(START), parseISO(from)));
    return { cell: at, start: START, end, url: old.url, values: [...keep, ...j.daily.river_discharge.map(round)] };
  }
  const { j, url } = await get({ latitude: at[0], longitude: at[1], daily: 'river_discharge', start_date: START, end_date: end, cell_selection: 'nearest' });
  return { cell: at, start: START, end, url, values: j.daily.river_discharge.map(round) };
}

for (const u of Object.values(UPAZILAS)) {
  const saved = cells.upazilas[u.id];
  if (!SEARCH && saved?.searched) {
    if (!saved.applies || !saved.cell || !saved.levels) { console.log(`${u.id}: not applied (saved)`); continue; }
    hist.upazilas[u.id] = await history(u.id, saved.cell);
    saved.levels = dischargeLevels(hist.upazilas[u.id]);
    console.log(`${u.id}: ${saved.cell} updated to ${end}`);
    await save();
    await sleep(15_000);
    continue;
  }
  const grid = cellsIn(u.bounds);
  console.log(`${u.id}: searching ${grid.length} cells`);
  const rows = [];
  for (let k = 0; k < grid.length; k += 25) { // 25 cells a request keeps each call under the API's size limit
    const part = grid.slice(k, k + 25);
    const { j } = await get({ latitude: part.map((g) => g[0]).join(','), longitude: part.map((g) => g[1]).join(','), daily: 'river_discharge', start_date: '2022-01-01', end_date: '2022-12-31', cell_selection: 'nearest' });
    (Array.isArray(j) ? j : [j]).forEach((x, i) => { const med = median(x.daily?.river_discharge ?? []); if (med != null) rows.push({ at: part[i], med }); });
    if (k + 25 < grid.length) await sleep(20_000);
  }
  rows.sort((p, q) => q.med - p.med);
  const best = rows[0];
  const base = { center: u.center, searched: grid.length, retrieved: new Date().toISOString().slice(0, 10) };
  if (!best || best.med < MIN_MEDIAN) {
    cells.upazilas[u.id] = { ...base, applies: false, cell: best?.at ?? null, reason: { bn: 'এই এলাকায় GloFAS কোনো বড় নদী ধরে না', en: 'GloFAS resolves no river here' } };
    console.log(`  no river (best median ${best?.med ?? '—'} m³/s)`);
    await save();
    await sleep(20_000);
    continue;
  }
  if (TIDAL[u.id]) { // the check never runs on tidal rivers, so their 40-year history is not downloaded
    cells.upazilas[u.id] = { ...base, applies: false, cell: best.at, median2022: Math.round(best.med), reason: TIDAL[u.id] };
    console.log(`  cell ${best.at} median ${Math.round(best.med)} (tidal: not applied)`);
    await save();
    await sleep(20_000);
    continue;
  }
  await sleep(20_000);
  hist.upazilas[u.id] = await history(u.id, best.at);
  const levels = dischargeLevels(hist.upazilas[u.id]);
  cells.upazilas[u.id] = {
    ...base, cell: best.at, median2022: Math.round(best.med), levels,
    small: best.med < SMALL_MEDIAN, // a small river: GloFAS at 5 km resolves it less well
    applies: !!levels, reason: levels ? null : { bn: 'যথেষ্ট বছরের তথ্য নেই', en: 'Not enough years of data' },
  };
  console.log(`  cell ${best.at} median ${Math.round(best.med)} → p90 ${levels?.p90} ret2 ${levels?.ret2}${best.med < SMALL_MEDIAN ? ' (small river)' : ''}`);
  await save();
  await sleep(20_000);
}
await save();
for (const id of Object.keys(hist.upazilas)) if (!cells.upazilas[id]?.applies) delete hist.upazilas[id];
await save();
console.log(`wrote ${path.relative(ROOT, OUT_HIST)} and ${path.relative(ROOT, OUT_CELLS)}`);
