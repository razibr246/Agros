// Every field of the signed-in farmer as Chakra is told about it (engine/myFields.js): the same readings My field shows, taken
// from the copy on this device with nothing fetched. Loaded only when a question needs it: the saved satellite file is large.
import { readField } from '../../engine/fieldwatch';
import { fieldStory } from '../../engine/fieldStory';
import { boundaryOf, measure } from '../../engine/landgeom';
import { applyTest } from '../../engine/soiltest';
import { IRRIGATION, cropName } from '../../engine/crops';
import { UNIONS } from '../../data/demo';
import { savedAround } from '../../data/fieldWatch';
import { seriesNow } from '../fields/useFieldWatch';
import { lastLeafAnswer } from '../fields/FieldStory';
import { fieldSoil, loadClimate } from '../../store';
import { fieldMemory, fertiliserSay, historySay, greenYears, weatherYears, askedYears, PAST_Q } from '../../engine/fieldHistory';
import { landSummary } from '../../engine/landsat';
import { decide } from '../../engine/decision';
import { iso } from '../../engine/dates';

export function fieldBook({ myParcels, activeParcel, s, farmer, today }) {
  const main = activeParcel ?? myParcels[0];
  return myParcels.map((p) => {
    const series = seriesNow(p), reading = series.length ? readField({ series }, { today }) : null, b = boundaryOf(p);
    const active = p.id === activeParcel?.id, dec = b ? measure(b).area.decimal : p.area_dec, u = UNIONS.find((x) => x.id === p.union), est = fieldSoil[p.id], test = s.soilTests?.[p.id];
    const story = reading ? fieldStory({ reading, areaDec: dec, around: savedAround(p), doctor: p.id === main?.id ? lastLeafAnswer(s.requests, farmer.id) : null }) : null;
    return {
      id: p.id, name: p.name ?? { bn: p.villageBn ?? p.village, en: p.village }, village: { bn: p.villageBn ?? p.village, en: p.village }, union: u ? { bn: u.bn, en: u.en } : { bn: p.union, en: p.union },
      crop: story?.crop ? story.title : null, active, dec, irrigation: IRRIGATION[p.irrigation] ? { bn: IRRIGATION[p.irrigation].bn, en: IRRIGATION[p.irrigation].en } : null,
      nowCrop: story?.crop ?? null, story, ageDays: reading?.ageDays ?? null, soil: est || test ? applyTest(est ?? {}, test) : null, lastCrop: p.last_crop ? { bn: cropName(p.last_crop, 'bn'), en: cropName(p.last_crop, 'en') } : null,
      boundary: b ? (b.source === 'sample' ? 'sample outline (demo), not measured' : `drawn by ${b.source}`) : null,
      requests: s.requests.filter((r) => r.farmerId === farmer.id && (r.parcel ? r.parcel === p.id : active)).slice(0, 3),
    };
  });
}

const fieldOf = (found, fields) => (found?.ask === 'one' ? found.field : found?.ask === 'which' || found?.ask === 'unknown' ? null : fields.find((f) => f.active) ?? fields[0] ?? null);

/** The long memory of the field a question is about (the season plan's field when it names none): engine/fieldHistory.js. */
export async function memoryOf(text, found, fields, c, lang) {
  const f = fieldOf(found, fields);
  if (!f) return null;
  const clim = await loadClimate(c.upazila.id).catch(() => null), p = c.myParcels.find((x) => x.id === f.id);
  let next = null;
  // the season plan is worked out for one field; for another one the same engine is run on that field's own land and water
  if (!f.active && p && c.decisionArgs?.clim) {
    try {
      const d = decide({ ...c.decisionArgs, soil: { ...c.decisionArgs.soil, ...(f.soil ?? {}) }, plot: { ...c.farmer, lat: p.lat, lon: p.lon, area_dec: f.dec, irrigation: p.irrigation, last_crop: p.last_crop ?? c.farmer.last_crop } });
      const seen = new Set();
      next = { how: 'the season planner run for this field: soil, water, 25 years of weather and price risk', crops: d.options.filter((o) => !seen.has(o.crop.id) && seen.add(o.crop.id)).slice(0, 3).map((o) => ({ crop: o.crop.name[lang], plant_on: iso(o.t0), seasons_the_weather_suited_it: o.bt.now.safe, of_seasons: o.bt.now.n })) };
    } catch (e) { console.warn('Chakra next crops', e); }
  }
  return fieldMemory(text, { f: { id: f.id, name: f.name, dec: f.dec, tested: !!f.soil?.tested, lastCrop: f.lastCrop }, upazilaId: c.upazila.id, clim, plan: f.active && c.chosen ? { crop: c.chosen.crop.id, plant: c.chosen.t0 } : null, now: f.nowCrop, next, thisYear: +iso(c.today).slice(0, 4), lang });
}
/** The fertiliser of a field said without any AI; null when it is not asked. */
export const fertSay = async (text, found, fields, c, lang) => fertiliserSay(text, await memoryOf(text, found, fields, c, lang), lang);
/** The past of a field said without any AI; null when the question is not about the past. */
export async function pastSay(text, found, fields, c) {
  const f = PAST_Q.test(text) ? fieldOf(found, fields) : null;
  if (!f) return null;
  const years = askedYears(text, +iso(c.today).slice(0, 4)), clim = await loadClimate(c.upazila.id).catch(() => null);
  return historySay({ name: f.name, green: greenYears(f.id, c.upazila.id, { years }), weather: weatherYears(clim, { years }), lastCrop: f.lastCrop, years });
}

/** The officer's upazila over the years, and the fields of the farmers a question names. */
export async function officeHistory(text, named, c) {
  const id = c.officerUpazila.id, thisYear = +iso(c.today).slice(0, 4), years = askedYears(text, thisYear), full = PAST_Q.test(text) && !years.length, g = landSummary(id);
  const clim = await loadClimate(id).catch(() => null);
  const fieldsOf = Object.fromEntries(named.slice(0, 3).map((f) => [f.id, fieldBook({ myParcels: (c.parcels ?? []).filter((p) => p.owner === f.id).slice(0, 4), activeParcel: null, s: c.s, farmer: f, today: c.today })
    .map((b) => ({ ...b, greenYears: greenYears(b.id, id, { years, full }) }))]));
  return { fieldsOf, weather: weatherYears(clim, { years, full }), land: g ? { source: 'NASA MODIS, about 5 km round the upazila centre', from: g.years[0], to: g.years[1], weakest_winters: g.stressYears, greenness_change_in_ten_years: Math.round(g.greening * 100) / 100, greenest_month: g.green.greenest, barest_months: g.green.lean } : null };
}
