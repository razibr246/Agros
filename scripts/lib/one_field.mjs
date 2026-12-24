// "One field, in numbers" for docs/SUBMISSION.md: Rahim's field in Godagari (a sample farmer on a real place), Aman–Boro as
// now against the best ten-year rotation, worked out by the engine behind /farmer/future with the inputs the store gives it
// (src/store.jsx: station-corrected NASA POWER, the field's own soil cell, SRDI landform, radar Aman day, prices and costs).
// Model estimates, never measured in a field. Written into docs/EVIDENCE.md by npm run evidence.
import { readFileSync } from 'node:fs';
import { makeClimate, stationCorrect, PLAN_SEASON } from '../../src/engine/climate.js';
import { climateChange, fieldContext, fieldFuture, modelTest, cropOf, WATER_M3_PER_MM_BIGHA, YEARS } from '../../src/engine/soilfuture.js';
import { srdiUnionOf, has } from '../../src/engine/soil.js';
import { buildDemo, upazilaOfUnion } from '../../src/data/demo.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url)));
const nameOf = (rot) => rot.cycle.map((y) => [y.rabi, y.k1, 'aman'].filter((id) => id !== 'fallow').map((id) => cropOf(id).name.en).join(' → ')).join(' | next year ') + (rot.residue === 'retain' ? ', straw kept' : '');

export function oneField(farmerId = 'RAHIM', scenario = 'ssp245') {
  const farmer = buildDemo().farmers.find((f) => f.id === farmerId), upz = upazilaOfUnion(farmer.union).id;
  const clim = makeClimate(stationCorrect(read(`climate/climate_${upz}.json`), read('climate/station_normals.json').stations[upz]));
  const srdiUnion = srdiUnionOf(read('soil/srdi_frs.json'), farmer.union), phys = (srdiUnion?.physiography ?? []).filter(Boolean);
  const landform = upz === 'godagari' && phys.some((x) => has(x, 'খিয়ার')) ? 'barind' : phys.length ? 'floodplain' : null;
  const own = Object.values(read('soil/soil_fields.json').fields).find((f) => Math.abs(f.at?.[0] - farmer.lat) < 0.0005 && Math.abs(f.at?.[1] - farmer.lon) < 0.0005);
  const soil = { ...read(`soil/soil_${upz}.json`).unions[farmer.union], ...(own ?? {}), landform, physiography: phys };
  const doy = read('radar/aman_normals.json').transplantNormal[upz];
  const econ = { prices: read('market/price_seasons.json'), costs: read('market/crop_economics.json'), srdiUnion, landform };
  const base = { clim, soil, plot: farmer, amanT: doy ? Date.UTC(PLAN_SEASON, 0, doy) : null, econ }, deltas = read('climate/cmip6_deltas.json');
  const ctx = fieldContext({ ...base, change: climateChange(deltas, upz, scenario) });
  const ff = fieldFuture({ ctx, lastCrop: farmer.last_crop, plan: null, priorities: [] });
  const mt = modelTest({ base, deltas, upazilaId: upz, scenario, rots: [ff.best.rot, ff.habit.rot], habit: ff.habit.rot, cal: ff.cal, priorities: [], range: ff.range });
  const best = mt.list.find((x) => JSON.stringify(x.rot) === JSON.stringify(ff.best.rot));
  const row = (e) => ({ rotation: nameOf(e.rot), waterM3: Math.round(e.sNow.waterMm * WATER_M3_PER_MM_BIGHA), bareDays: Math.round(365 - e.sNow.cover), profitTk: Math.round(e.sNow.money), dSocPct: Math.round(e.sNow.dSoc * 10) / 10, unpriced: e.sNow.unpriced });
  return { farmer: farmerId, upazila: upz, scenario, years: YEARS, soilScope: own ? 'field' : 'union', compared: ff.count, now: row(ff.habit), best: row(ff.best), futures: { runs: mt.runs, beatsNow: Math.round(best.pBeat * mt.runs), keepsCarbon: Math.round(best.pKeep * mt.runs) } };
}
