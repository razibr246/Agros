// What a truck passes on its way, by its real name: towns, rivers it crosses, and the petrol pumps, hospitals and police
// stations at the roadside. All of it is read from the map's own vector tiles (OpenStreetMap); nothing is made up, and a
// place without a name is left out. Pure functions; supply/tripRoads.js fetches the tiles.
import { features } from './localRoads.js';

const KX = 111.32, KY = 110.574, BN = /[\u0980-\u09ff]/, LATIN = /[a-z]/i;
export const STOPS = ['fuel', 'hospital', 'police'], NEAR = { town: 2.5, fuel: 0.25, hospital: 0.4, police: 0.4 }, AHEAD_KM = 12; // km from the road
export const STOP_WORD = { town: { bn: 'শহর', en: 'Town' }, river: { bn: 'নদী পার', en: 'River crossing' }, fuel: { bn: 'তেলের পাম্প', en: 'Petrol pump' }, hospital: { bn: 'হাসপাতাল', en: 'Hospital' }, police: { bn: 'পুলিশ', en: 'Police' } };

/** A name in both scripts as far as the map has them: { bn, en }; null without one. */
export function nameOf(t) {
  const all = [t['name:bn'], t.name, t['name:en']].filter((x) => typeof x === 'string' && x.trim() && !/^bangladesh$/i.test(x.trim())).map((x) => x.trim().slice(0, 90)); if (!all.length) return null;
  // some signs carry both scripts in one name: each language gets its own part
  const both = all.find((x) => BN.test(x) && /[a-z]{3}/i.test(x)), part = (r) => both?.match(r)?.map((x) => x.replace(/^[\s,.()\-/|]+|[\s,(\-/|]+$/g, '')).sort((a, b) => b.length - a.length)[0];
  const pure = all.filter((x) => x !== both), bn = pure.find((x) => BN.test(x)) ?? part(/[\u0980-\u09ff][\u0980-\u09ff\s.,()-]*/g), en = [t['name:en'], t.name].find((x) => all.includes(x?.trim?.()) && LATIN.test(x) && !BN.test(x)); return { bn: bn ?? all[0], en: en?.trim() ?? part(/[a-z][a-z\s.,()&'/-]*/gi) ?? all[0] };
}
/** Named places of a tile: { towns: [{ kind, name, loc }], stops: […], rivers: [{ name, pts }] }. */
export function readNames(buf, z, x, y) {
  const out = { towns: [], stops: [], rivers: [] };
  for (const f of features(buf, z, x, y, ['place', 'poi', 'waterway'])) {
    const name = nameOf(f.tags), c = f.tags.class; if (!name) continue;
    if (f.layer === 'place' && f.type === 1 && ['city', 'town'].includes(c)) out.towns.push({ kind: 'town', name, loc: f.lines[0][0] });
    else if (f.layer === 'poi' && f.type === 1 && STOPS.includes(c) && !/eye|dental|চক্ষু|ডেন্টাল/i.test(`${name.bn} ${name.en}`)) out.stops.push({ kind: c, name, loc: f.lines[0][0] });
    else if (f.layer === 'waterway' && f.type === 2 && c === 'river') for (const pts of f.lines) out.rivers.push({ name, pts });
  }
  return out;
}

/** The nearest point of the way to a place: { km along the way, off: km from it }. */
export function besideWay(trip, p) {
  const kx = KX * Math.cos((p[0] * Math.PI) / 180); let best = { km: 0, off: Infinity };
  for (let i = 1; i < trip.path.length; i++) {
    const a = trip.path[i - 1], b = trip.path[i], ax = (a[1] - p[1]) * kx, ay = (a[0] - p[0]) * KY, dx = (b[1] - a[1]) * kx, dy = (b[0] - a[0]) * KY, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0, off = Math.hypot(ax + dx * t, ay + dy * t);
    if (off < best.off) best = { off, km: trip.cum[i - 1] + (trip.cum[i] - trip.cum[i - 1]) * t };
  }
  return best;
}
/** Where the way crosses a river's line, as km along the way. */
export function crossings(trip, pts) {
  const out = [], lo = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))], hi = [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  for (let i = 1; i < trip.path.length; i++) {
    const a = trip.path[i - 1], b = trip.path[i]; if (Math.max(a[0], b[0]) < lo[0] || Math.min(a[0], b[0]) > hi[0] || Math.max(a[1], b[1]) < lo[1] || Math.min(a[1], b[1]) > hi[1]) continue;
    for (let j = 1; j < pts.length; j++) { const c = pts[j - 1], d = pts[j], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (!den) continue; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) out.push(trip.cum[i - 1] + (trip.cum[i] - trip.cum[i - 1]) * t); }
  }
  return out;
}
/** Everything named on the way, in order: [{ kind, name, km, off, loc }]. The same place seen in two tiles counts once. */
export function alongWay(trip, tiles) {
  const out = [], add = (x) => { if (!out.some((o) => o.kind === x.kind && (o.name.bn === x.name.bn || o.name.en === x.name.en) && Math.abs(o.km - x.km) < 3)) out.push(x); };
  for (const t of tiles) {
    for (const p of [...t.towns, ...t.stops]) { const w = besideWay(trip, p.loc); if (w.off <= NEAR[p.kind]) add({ ...p, ...w }); }
    for (const r of t.rivers) for (const km of crossings(trip, r.pts)) add({ kind: 'river', name: r.name, km, off: 0, loc: null });
  }
  return out.sort((a, b) => a.km - b.km);
}
/** The tiles along a stretch of the way, in order. */
export function tilesAlong(trip, z, from = 0, to = Infinity, most = 24) {
  const seen = new Map(), n = 2 ** z; let last = null;
  const put = ([la, lo]) => { const x = Math.floor(((lo + 180) / 360) * n), y = Math.floor((0.5 - Math.asinh(Math.tan((la * Math.PI) / 180)) / (2 * Math.PI)) * n); seen.set(`${x}/${y}`, [z, x, y]); };
  for (let i = 0; i < trip.path.length && seen.size < most; i++) { if (trip.cum[i] < from || trip.cum[i] > to) { last = null; continue; } const p = trip.path[i]; if (last) for (let k = 1; k < 8; k++) put([last[0] + ((p[0] - last[0]) * k) / 8, last[1] + ((p[1] - last[1]) * k) / 8]); put(p); last = p; }
  return [...seen.values()].slice(0, most);
}
/** The number of the road the truck is on, as far as the way tells it: the last one named behind it. */
export const roadNow = (trip, km) => trip.turns?.filter((t) => t.ref && t.km <= km).at(-1)?.ref ?? null;
