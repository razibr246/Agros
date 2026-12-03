// The three demo places of the public home (redesign step 5): Godagari on the Barind tract, a haor field in
// Gowainghat and coastal Dacope. Each strip entry runs the live forecast (and the river forecast where the check
// applies) through the same hazard list a farmer sees (hazards.js). Pure.
//
//   DEMO_PLACES: [{ id (upazila), farmerId (sample farmer to open), field }]
//   seasonPlantT(crop, today) → this season's usual planting date of the crop (crops.js plant)
//   placeBrief({ wx, river, riverCell, today, crop, plantT, field }) → { hz, maxT, rain16, heavyDays }
//   simulateFloweringHeat({ wx, crop, plantT }) → a SIMULATED forecast that puts "today" just before the crop's
//     heat-sensitive window (Boro: days 75–95, mid-April) and lifts three days above its limit. Every number it changes
//     is listed in `changed`, so the page can mark each one SIMULATED. It is a demonstration, never a forecast.
import { fieldHazards } from './hazards.js';
import { ymd, addDays, iso, parseISO, monthOf, yearOf } from './dates.js';
import { BMD } from './weatherRisk.js';

export const DEMO_PLACES = [
  { id: 'godagari', farmerId: 'RAHIM', field: null, kind: { bn: 'বরেন্দ্র (খরা-প্রবণ)', en: 'Barind tract (drought-prone)' } },
  { id: 'gowainghat', farmerId: 'RAHIMA', field: { landform: 'haor' }, kind: { bn: 'হাওর (আগাম বন্যা)', en: 'Haor (early flash floods)' } },
  { id: 'dacope', farmerId: 'PRAHLAD', field: null, kind: { bn: 'উপকূল (লবণাক্ততা, জোয়ার)', en: 'Coast (salinity, tides)' } },
];

export function seasonPlantT(crop, today) {
  if (!crop?.plant) return null;
  const endYear = monthOf(today) >= 7 ? yearOf(today) + 1 : yearOf(today); // the Rabi season ends in this year
  return ymd(crop.plant.prevYear ? endYear - 1 : endYear, crop.plant.m, crop.plant.d);
}

export function placeBrief({ wx, river = null, riverCell = null, today, crop, plantT = null, field = null }) {
  const ahead = (wx?.days ?? []).filter((x) => parseISO(x.d) > today);
  const hz = fieldHazards({ crop, plantT, today, wx, field, river, riverCell });
  return {
    hz,
    maxT: ahead.length ? Math.max(...ahead.map((x) => x.tmax ?? -Infinity)) : null,
    rain16: ahead.length ? Math.round(ahead.reduce((a, x) => a + (x.rain ?? 0), 0)) : null,
    heavyDays: ahead.filter((x) => (x.rain ?? 0) >= BMD.heavyRain).length,
  };
}

export function simulateFloweringHeat({ wx, crop, plantT }) {
  const rule = crop?.rules?.find((r) => r.v === 'tmax' && r.type === 'count');
  if (!rule || plantT == null || !wx?.days?.length) return null;
  const today = addDays(plantT, rule.from - 3); // three days before the window opens
  const src = wx.days.filter((x, i) => i > (wx.today ?? -1)).slice(0, 16);
  if (!src.length) return null;
  const lift = [0.5, 1.2, 2.0]; // degrees above the limit on window days 1–3
  const changed = [{ field: 'today', value: iso(today) }];
  const days = src.map((x, i) => {
    const d = iso(addDays(today, i + 1));
    const k = i - 3; // i = 3 is the first day inside the window
    const tmax = k >= 0 && k < lift.length ? rule.thr + lift[k] : Math.min(x.tmax ?? rule.thr - 2, rule.thr - 1);
    changed.push({ field: 'tmax', d, value: tmax });
    return { ...x, d, tmax };
  });
  return { wx: { ...wx, days, today: -1, simulated: true }, today, rule, changed };
}
