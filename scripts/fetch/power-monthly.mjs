#!/usr/bin/env node
// NASA POWER monthly weather and soil wetness at the seven upazila centres, 1981 onward, for the per-upazila harvest
// model (scripts/build/train_upazila_yield.py). [REAL data, MODEL: POWER is a reanalysis/satellite product, not a station]
// Parameters (community AG, monthly means, month 13 = the year): T2M_MAX, T2M_MIN (°C), PRECTOTCORR (mm/day),
// RH2M (%), ALLSKY_SFC_SW_DWN (MJ/m²/day), GWETROOT (root-zone soil wetness, 0-1, from MERRA-2).
// Writes src/data/climate/power_monthly.json.   Run: node scripts/fetch/power-monthly.mjs [--end 2025]
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const API = 'https://power.larc.nasa.gov/api/temporal/monthly/point';
const PARAMS = ['T2M_MAX', 'T2M_MIN', 'PRECTOTCORR', 'RH2M', 'ALLSKY_SFC_SW_DWN', 'GWETROOT'];
const i = process.argv.indexOf('--end');
const end = i > 0 ? +process.argv[i + 1] : new Date().getFullYear() - 1;
const src = readFileSync(new URL('src/data/upazilas.js', ROOT), 'utf8');
const places = [...src.matchAll(/id: '([a-z]+)',[\s\S]*?center: \[([\d.]+), ([\d.]+)\]/g)].map((m) => ({ id: m[1], lat: +m[2], lon: +m[3] }));

const out = {};
for (const p of places) {
  const q = new URLSearchParams({ parameters: PARAMS.join(','), community: 'AG', latitude: p.lat, longitude: p.lon, start: 1981, end, format: 'JSON' });
  const r = await fetch(`${API}?${q}`, { signal: AbortSignal.timeout(180_000) });
  if (!r.ok) throw new Error(`${p.id}: HTTP ${r.status}`);
  const par = (await r.json()).properties.parameter;
  const months = {};
  for (const [k, series] of Object.entries(par)) {
    for (const [ym, v] of Object.entries(series)) {
      if (ym.endsWith('13') || v <= -998) continue;
      (months[ym] ??= {})[k] = v;
    }
  }
  out[p.id] = { lat: p.lat, lon: p.lon, months };
  console.log(p.id, Object.keys(months).length, 'months');
}
writeFileSync(new URL('src/data/climate/power_monthly.json', ROOT), JSON.stringify({
  provenance: { status: 'REAL', dataset: 'NASA POWER monthly point (community AG)', endpoint: API, parameters: PARAMS, start: 1981, end,
    fetched: new Date().toISOString().slice(0, 10), note: 'reanalysis and satellite estimates at the upazila centre, not station readings' },
  upazilas: out,
}));
console.log('wrote src/data/climate/power_monthly.json');
