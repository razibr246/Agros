// The road a booked truck takes, at full detail, and what the driver does at each junction. Pure functions.
// The way is the shortest on the OpenStreetMap main-road graph (exchange.js); its line is the fine one in roads_fine.bin
// (roadTrack.js fineShapes), so the truck stays on the road one sees. A turn is told only at a junction of that graph
// where the road really bends or its number changes: small lanes are not in the graph, so the page says "follow the
// signs". The first and last stretch, from a village to the main road, has no road in the graph: it is drawn dashed.
import { routeBetween, haversineKm } from './exchange.js';
import { turn } from './roadTrack.js';

const RAD = Math.PI / 180, km = (a, b) => haversineKm(a, b);
const head = (a, b) => (Math.atan2((b[1] - a[1]) * Math.cos(a[0] * RAD), b[0] - a[0]) / RAD + 360) % 360;

/** { path, km, start, end, turns } — `start`/`end`: km where the main road begins and ends; null without a road. */
export function roadTrip({ graph, roads, shapeOf }, from, to) {
  const r = graph && routeBetween(graph, from, to); if (!r?.edges?.length) return null;
  const path = [from], cum = [0], joints = []; let at = r.path[1];
  const add = (p) => { const q = path[path.length - 1], d = km(q, p); if (d < 0.0005) return; path.push(p); cum.push(cum[cum.length - 1] + d); };
  add(at); const start = cum[cum.length - 1];
  r.edges.forEach((e, i) => {
    const f = (shapeOf ?? ((k) => roads?.shapes?.[k]))(e), [a, b] = graph.edges[e]; let pts = [];
    if (f?.length >= 4) for (let j = 0; j < f.length; j += 2) pts.push([f[j], f[j + 1]]); else pts = [graph.nodes[a], graph.nodes[b]];
    if (km(pts[pts.length - 1], at) < km(pts[0], at)) pts.reverse();
    if (i) joints.push({ km: cum[cum.length - 1], ways: graph.adj[km(graph.nodes[a], at) < km(graph.nodes[b], at) ? a : b].length, from: graph.refs[r.edges[i - 1]], to: graph.refs[e] });
    pts.forEach(add); at = pts[pts.length - 1];
  });
  const end = cum[cum.length - 1]; add(to);
  return { path, cum, km: cum[cum.length - 1], start, end, turns: turnsOf(path, cum, joints), refs: r.refs };
}

const pointAt = (path, cum, d) => {
  const x = Math.max(0, Math.min(cum[cum.length - 1], d)); let a = 0, b = cum.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (cum[c] <= x) a = c; else b = c; }
  const s = cum[b] - cum[a], k = s ? (x - cum[a]) / s : 0; return [path[a][0] + (path[b][0] - path[a][0]) * k, path[a][1] + (path[b][1] - path[a][1]) * k];
};

/** Turns worth telling: a real junction (three ways or more) where the way bends 35° or more, or the road's number changes. */
export function turnsOf(path, cum, joints) {
  const out = [];
  for (const j of joints) {
    if (j.ways < 3) continue;
    const p = pointAt(path, cum, j.km), bend = turn(head(pointAt(path, cum, j.km - 0.07), p), head(p, pointAt(path, cum, j.km + 0.07))), big = Math.abs(bend) >= 35, ref = j.to && j.to !== j.from ? j.to : null;
    if (!big && !ref) continue;
    const kind = !big ? 'straight' : Math.abs(bend) > 150 ? 'back' : `${Math.abs(bend) > 110 ? 'sharp_' : Math.abs(bend) < 55 ? 'slight_' : ''}${bend > 0 ? 'right' : 'left'}`;
    const last = out[out.length - 1]; if (last && j.km - last.km < 0.12) { if (big) out[out.length - 1] = { km: j.km, kind, ref: ref ?? last.ref }; continue; }
    out.push({ km: j.km, kind, ref });
  }
  return out;
}

/**
 * One trip from what is known: the main roads (roadTrip) with the village roads at each end (localRoads.js), or village
 * roads alone when the two places are near. `spans`: [{ to: km, kind }] says how each stretch is drawn.
 */
export function joinTrip({ from, to, main, first, last, only }) {
  const parts = only ? [only] : main ? [first ?? bare(from, main.path[1]), { path: main.path.slice(1, -1), kinds: main.path.slice(2, -1).map(() => 0) }, last ?? bare(main.path[main.path.length - 2], to)] : [bare(from, to)];
  const path = [], cum = [], spans = []; let shift = 0;
  parts.forEach((p, k) => {
    if (main && !only && k === 1) shift = (cum[cum.length - 1] ?? 0) - main.start;
    p.path.forEach((q, i) => {
      const prev = path[path.length - 1], d = prev ? km(prev, q) : 0; if (prev && d < 0.0004) return;
      path.push(q); cum.push((cum[cum.length - 1] ?? 0) + d); if (!prev) return; const kind = i ? p.kinds[i - 1] : 3, s = spans[spans.length - 1]; if (s && s.kind === kind) s.to = cum[cum.length - 1]; else spans.push({ to: cum[cum.length - 1], kind });
    });
  });
  if (path.length < 2) return null; const total = cum[cum.length - 1], a = spans[0], z = spans[spans.length - 1];
  return { path, cum, km: total, spans, onRoad: spans.some((s) => s.kind !== 3), start: a.kind === 3 ? Math.min(a.to, total) : 0, end: z.kind === 3 && spans.length > 1 ? spans[spans.length - 2].to : total, turns: main && !only ? main.turns.map((t) => ({ ...t, km: t.km + shift })) : [], refs: main?.refs ?? [] };
}
const bare = (a, b) => ({ path: [a, b], kinds: [3] });
export const kindAt = (spans, at) => spans?.find((s) => at <= s.to)?.kind ?? 3;

/** What is next for a truck `at` km along: the next turn, else the end of the way. */
export function nextTurn(trip, at) {
  const t = trip.turns.find((x) => x.km > at + 0.015); return t ? { ...t, inKm: t.km - at } : { kind: 'arrive', km: trip.km, ref: null, inKm: Math.max(0, trip.km - at) };
}
export const TURN_WORD = {
  left: { bn: 'বাঁয়ে ঘুরুন', en: 'Turn left' }, right: { bn: 'ডানে ঘুরুন', en: 'Turn right' }, slight_left: { bn: 'হালকা বাঁয়ে', en: 'Keep left' }, slight_right: { bn: 'হালকা ডানে', en: 'Keep right' },
  sharp_left: { bn: 'তীক্ষ্ণ বাঁয়ে ঘুরুন', en: 'Sharp left' }, sharp_right: { bn: 'তীক্ষ্ণ ডানে ঘুরুন', en: 'Sharp right' }, back: { bn: 'ঘুরে পেছনে যান', en: 'Turn back' }, straight: { bn: 'সোজা যান', en: 'Go straight' }, arrive: { bn: 'গন্তব্যে পৌঁছাবেন', en: 'You arrive' },
};
