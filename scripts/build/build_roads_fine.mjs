// The fine shapes of the roads in src/data/region/roads_bd.json, for the close camera of the 3D exchange map.
//   node scripts/build/build_roads_fine.mjs <dir with t*.geojson tiles>      (the same export as build_roads.mjs)
// It never changes roads_bd.json: the simulation and the replay were run on those edges. For every edge it finds the way in
// the full OpenStreetMap geometry between the edge's own two junctions with the edge's own length, simplifies it to 6 m,
// and keeps the 150 m shape where the two no longer agree. © OpenStreetMap contributors, ODbL 1.0.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { packShapes, metres } from '../../src/engine/roadTrack.js';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build/build_roads_fine.mjs <tileDir>'); process.exit(1); }
const roads = JSON.parse(readFileSync(new URL('../../src/data/region/roads_bd.json', import.meta.url)));
const id = new Map(), pts = [], adj = [];
const key = (la, lo) => Math.round(la * 1e5) * 1e8 + Math.round(lo * 1e5);
const point = (la, lo) => { const k = key(la, lo); let i = id.get(k); if (i === undefined) { i = pts.length; id.set(k, i); pts.push([la, lo]); adj.push([]); } return i; };
for (const f of readdirSync(dir).filter((n) => /^t.*\.geojson$/.test(n))) {
  for (const ft of JSON.parse(readFileSync(join(dir, f), 'utf8')).features) {
    const g = ft.geometry, lines = g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of lines) for (let i = 1, a = point(l[0][1], l[0][0]); i < l.length; i++) {
      const b = point(l[i][1], l[i][0]); if (a === b) continue;
      if (!adj[a].some(([v]) => v === b)) { const d = metres(pts[a], pts[b]); adj[a].push([b, d]); adj[b].push([a, d]); }
      a = b;
    }
  }
}
// Shortest way from s to t no longer than `max` metres; the areas are tiny, so a plain array is queue enough.
function way(s, t, max) {
  const dist = new Map([[s, 0]]), prev = new Map(), open = [[0, s]];
  while (open.length) {
    let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [d, u] = open[m]; open[m] = open[open.length - 1]; open.pop();
    if (u === t) { const out = [t]; for (let v = t; v !== s;) { v = prev.get(v); out.push(v); } return [out.reverse(), d]; }
    if (d > dist.get(u)) continue;
    for (const [v, w] of adj[u]) { const n = d + w; if (n <= max && n < (dist.get(v) ?? Infinity)) { dist.set(v, n); prev.set(v, u); open.push([n, v]); } }
  }
  return null;
}
function simplify(p, tol) {
  if (p.length <= 2) return p;
  const kx = 111320 * Math.cos((p[0][0] * Math.PI) / 180), xy = p.map(([la, lo]) => [lo * kx, la * 110570]), keep = new Uint8Array(p.length), st = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (st.length) {
    const [a, b] = st.pop(), [ax, ay] = xy[a], dx = xy[b][0] - ax, dy = xy[b][1] - ay, L = Math.hypot(dx, dy); let k = -1, m = tol;
    for (let i = a + 1; i < b; i++) { const ex = xy[i][0] - ax, ey = xy[i][1] - ay, d = L > 1e-6 ? Math.abs(dy * ex - dx * ey) / L : Math.hypot(ex, ey); if (d > m) { m = d; k = i; } }
    if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
let kept = 0;
const shapes = roads.edges.map(([a, b, km], e) => {
  const s = id.get(key(...roads.nodes[a])), t = id.get(key(...roads.nodes[b])), tol = Math.max(30, km * 30);
  const w = s !== undefined && t !== undefined && s !== t ? way(s, t, km * 1000 + tol) : null;
  if (!w || Math.abs(w[1] - km * 1000) > tol) { kept++; return roads.shapes[e].length >= 4 ? orient(roads.shapes[e], roads.nodes[a]) : [...roads.nodes[a], ...roads.nodes[b]]; }
  const f = simplify(w[0].map((i) => pts[i]), 6); f[0] = roads.nodes[a]; f[f.length - 1] = roads.nodes[b];
  return f.flat();
});
function orient(f, a) { const n = f.length; return metres([f[0], f[1]], a) <= metres([f[n - 2], f[n - 1]], a) ? f : Array.from({ length: n }, (_, i) => f[n - 2 - (i & ~1) + (i & 1)]); }
const buf = Buffer.from(packShapes(roads.nodes, roads.edges, shapes));
writeFileSync(new URL('../../public/geo/roads_fine.bin', import.meta.url), buf);
console.log(`${roads.edges.length} edges, ${shapes.reduce((n, f) => n + f.length / 2, 0)} points, ${kept} kept at 150 m, ${(buf.length / 1024).toFixed(0)} KB`);
