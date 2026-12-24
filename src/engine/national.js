// The whole country in one view for the admin portal (/admin): each upazila office, its named officer, this year's
// monsoon and spring heat against its own recent normal, and what its crops yielded then and later. Pure and tested
// (national.test.js). Sources: agri_offices.json (DAE pages), national_crops.json (scripts/fetch/national.py),
// bangladesh_crops.json (BBS rice area by district). The cut-offs are Agros rules, listed in docs/THRESHOLDS.md.
// NASA POWER's own series steps in 2017 (country median June-September rain about 1,260 mm in 2001-2015, 1,750 mm in
// 2017-2025, and spring heat falls at the same year), so a year is compared only with the years from BASE_FROM on.
export const BASE_FROM = 2017;
export const RULES = { dry: 80, wet: 120, hot: 1.5, slowYield: 25 };
const m = (bn, en) => ({ bn, en });
export const PROBLEMS = {
  dry: m('বর্ষায় বৃষ্টি কম', 'Low monsoon rain'), wet: m('বর্ষায় বৃষ্টি বেশি', 'High monsoon rain'), hot: m('চৈত্র-বৈশাখে অতিরিক্ত গরম', 'Unusual spring heat'),
  slow: m('ধানের ফলন কম বেড়েছে', 'Rice yield grew slowly'), noOfficer: m('ওয়েবসাইটে কর্মকর্তার নাম নেই', 'No officer named on the website'), queue: m('অ্যাকাউন্ট ৩ দিনের বেশি অপেক্ষায়', 'Accounts waiting over 3 days'),
};
const mean = (a) => { const x = a.filter((v) => v != null); return x.length ? x.reduce((s, v) => s + v, 0) / x.length : null; };
const r = (v, d = 0) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

/** One series read as "then" (first ten years) and "later" (last ten years), with the change in percent. */
export function thenAndLater(series) {
  if (!series || series.length < 20) return null;
  const then = mean(series.slice(0, 10)), later = mean(series.slice(-10));
  // a percentage over almost nothing says nothing (some cells begin near 0.1 t/ha), so it is left out there
  return then && later ? { then: r(then, 2), later: r(later, 2), change: then >= 0.5 ? r(((later - then) / then) * 100) : null } : null;
}
export function weatherOf(w, first = 2001) {
  if (!w) return null;
  const from = Math.max(0, BASE_FROM - first), normal = mean(w.rain.slice(from, -1)), heatNormal = mean(w.heat.slice(from, -1)), rain = w.rain.at(-1), heat = w.heat.at(-1);
  return { rain, rainNormal: r(normal), rainPct: r((rain / normal) * 100), heat, heatNormal: r(heatNormal, 1), heatDiff: r(heat - heatNormal, 1) };
}

/** Every office with what is known about it. `live` is the server's count per upazila (admin only), or null. */
export function nationalRows({ units, offices, crops, live = null }) {
  const byId = new Map(offices.map((o) => [o.id, o]));
  return units.map((u) => {
    const o = byId.get(u.id), [w, ...cells] = crops.places[u.id] ?? [];
    const weather = weatherOf(crops.weather[w], crops.weatherYears[0]);
    const yields = Object.fromEntries(crops.crops.map((c, i) => {
      const key = cells[i], series = key && crops.yields[c]?.[key.replace('*', '')];
      return [c, series ? { series, own: !key.endsWith('*'), ...thenAndLater(series) } : null];
    }));
    const l = live?.[u.id] ?? null, problems = [];
    if (weather?.rainPct < RULES.dry) problems.push('dry');
    if (weather?.rainPct > RULES.wet) problems.push('wet');
    if (weather?.heatDiff >= RULES.hot) problems.push('hot');
    if (yields.rice_major?.change != null && yields.rice_major.change < RULES.slowYield) problems.push('slow');
    if (u.kind === 'upazila' && !o?.officer?.name) problems.push('noOfficer');
    if (l?.oldestDays > 3) problems.push('queue');
    return { id: u.id, en: u.en, bn: u.bn ?? u.en, kind: u.kind, district: u.district, division: u.division, hq: u.hq, areaKm2: u.areaKm2, officer: o?.officer ?? null, officeSource: o?.source ?? null, read: o?.read ?? null, weather, weatherCell: w, yields, live: l, problems };
  });
}
export function summary(rows) {
  const count = (f) => rows.filter(f).length, up = rows.filter((x) => x.kind === 'upazila');
  return {
    places: rows.length, upazilas: up.length, named: count((x) => x.officer?.name), reachable: count((x) => x.officer?.mobile || x.officer?.officePhone),
    problems: Object.fromEntries(Object.keys(PROBLEMS).map((k) => [k, count((x) => x.problems.includes(k))])),
    waiting: rows.reduce((s, x) => s + (x.live?.waiting ?? 0), 0), accounts: rows.reduce((s, x) => s + (x.live?.accounts ?? 0), 0),
  };
}
/** The mean of one measure for each division, largest first. */
export function byDivision(rows, value) {
  const g = new Map();
  for (const x of rows) { const v = value(x); if (v == null) continue; const k = x.division.en; if (!g.has(k)) g.set(k, { name: x.division, all: [] }); g.get(k).all.push(v); }
  return [...g.values()].map(({ name, all }) => ({ name, value: r(mean(all), 1), n: all.length })).sort((a, b) => b.value - a.value);
}
export function filterRows(rows, { division = '', district = '', problem = '', q = '' } = {}) {
  const t = q.trim().toLowerCase();
  return rows.filter((x) => (!division || x.division.en === division) && (!district || x.district.en === district) && (!problem || x.problems.includes(problem))
    && (!t || [x.en, x.bn, x.district.en, x.district.bn, x.officer?.name].some((s) => s && String(s).toLowerCase().includes(t))));
}

// The map file and the upazila list spell four districts differently.
const MAP_NAME = { Chapainababganj: 'Chapai Nawabganj', Jhalokati: 'Jhallokati', Khagrachhari: 'Khagrachari', Netrakona: 'Netrokona' };
export const mapDistrict = (en) => MAP_NAME[en] ?? en;
/** One value for each district: the mean over its upazilas, keyed by the map's own name. */
export function byDistrict(rows, value) {
  const g = {};
  for (const x of rows) { const v = value(x); if (v != null) (g[mapDistrict(x.district.en)] ??= []).push(v); }
  return Object.fromEntries(Object.entries(g).map(([k, a]) => [k, r(mean(a), 1)]));
}
// The same projection as scripts/build/build_bangladesh_crops.py, so office dots land on the district map.
const COS = Math.cos((23.7 * Math.PI) / 180), K = 600 / ((92.7 - 88) * COS);
export const mapPoint = ([lat, lon]) => [r((lon - 88) * COS * K, 1), r((26.65 - lat) * K, 1)];
/** The district map's own paths back as ground shapes (GeoJSON, [lon, lat]); each closed ring is its own polygon. */
export const districtShapes = (map) => map.districts.map((d) => ({
  type: 'Feature', properties: { en: d.en }, geometry: { type: 'MultiPolygon', coordinates: d.d.split('M').filter(Boolean).map((ring) => {
    const pts = ring.replace('Z', '').split('L').map((p) => { const [x, y] = p.split(',').map(Number); return [Math.round((88 + x / (COS * K)) * 1e5) / 1e5, Math.round((26.65 - y / K) * 1e5) / 1e5]; });
    const [a, z] = [pts[0], pts.at(-1)]; return [a[0] === z[0] && a[1] === z[1] ? pts : [...pts, a]];
  }) },
}));
