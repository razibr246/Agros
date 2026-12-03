// Warm nights ahead for rice: the live 16-day forecast's night lows (Open-Meteo daily minimum) set against the same
// calendar days' normal night low at this place (NASA POWER, station-corrected, harvest years 2001–2025). [FORECAST,
// MODEL normal, RULE]
//
// Why nights: Peng et al. (2004), PNAS 101(27): 9971–9975, found at the IRRI farm (dry-season irrigated rice,
// 1992–2003) that grain yield fell about 10% for each 1 °C rise in the growing-season mean MINIMUM temperature, while
// the maximum had no significant effect. That is a slope over a whole season at one place in the Philippines, not a
// cut-off night temperature, and it is not a Bangladesh trial; so this engine never turns a two-week forecast into a
// yield loss. It only says how much warmer than normal the coming nights are. The PDF figure "nights above 25 °C" has
// no source we could open, so it is not used.
//
// The forecast and the normal come from two different products; differences under about 1 °C can be the products,
// not the weather. Hence the display levels (assumptions, docs/THRESHOLDS.md):
//   warm   - forecast nights average 2 °C or more above normal
//   mild   - 1 to 2 °C above normal
//   normal - under 1 °C above normal (or cooler)

import { parseISO, ymd } from './dates.js';
import { SEASONS } from './climate.js';

export const RICE = ['boro', 'aus', 'aman'];
export const NIGHT = { warm: 2, mild: 1, minNights: 5 };
export const PENG_2004 = {
  cite: 'Peng S. et al. (2004) Rice yields decline with higher night temperature from global warming. PNAS 101(27): 9971–9975',
  url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC454199',
  pctPerDeg: 10,
};

/** Normal night low for a calendar day: mean of the record's minimum on that month/day over `years`. */
export function normalTmin(clim, d, years = SEASONS) {
  const t = new Date(parseISO(d));
  const m = t.getUTCMonth() + 1, day = t.getUTCDate();
  let s = 0, n = 0;
  for (const y of years) {
    if (m === 2 && day === 29 && y % 4) continue;
    const x = clim?.val?.('tmin', ymd(y, m, day));
    if (x != null) { s += x; n++; }
  }
  return n ? s / n : null;
}

/**
 * crop: { id }, plantT: planting day (ms) or null, forecast: [{ d, tmin }], today: ms or null, clim: makeClimate().
 * Only nights from planting on count: before it there is no crop in the field to be hurt.
 * Returns null when it does not apply (not rice, too few nights in the crop's season, no normal).
 */
export function nightWatch({ crop, plantT = null, forecast, today = null, clim, years = SEASONS }) {
  if (!crop || !RICE.includes(crop.id) || !forecast?.length || !clim) return null;
  const nights = forecast
    .filter((x) => x.tmin != null && (today == null || parseISO(x.d) > today) && (plantT == null || parseISO(x.d) >= plantT))
    .map((x) => {
      const normal = normalTmin(clim, x.d, years);
      return normal == null ? null : { d: x.d, tmin: x.tmin, normal: +normal.toFixed(1), anom: +(x.tmin - normal).toFixed(1) };
    })
    .filter(Boolean);
  if (nights.length < NIGHT.minNights) return null;
  const meanAnom = +(nights.reduce((a, x) => a + x.anom, 0) / nights.length).toFixed(1);
  const level = meanAnom >= NIGHT.warm ? 'warm' : meanAnom >= NIGHT.mild ? 'mild' : 'normal';
  const warmest = nights.reduce((a, x) => (x.anom > a.anom ? x : a), nights[0]);
  return {
    crop: crop.id, nights, meanAnom, level, warmest,
    meanTmin: +(nights.reduce((a, x) => a + x.tmin, 0) / nights.length).toFixed(1),
    warmNights: nights.filter((x) => x.anom >= NIGHT.warm).length,
    source: PENG_2004,
    tags: ['MODEL', 'RULE'],
  };
}
