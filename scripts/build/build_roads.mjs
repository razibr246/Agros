// Bangladesh main-road network for the national exchange's routing (engine/exchange.js).
//   node scripts/build/build_roads.mjs <dir with t*.geojson tiles> [bangladesh adm0 boundary .geojson]
// Input: OpenStreetMap highways (motorway, trunk, primary, secondary and their links) exported in tiles by the HOT raw-data API
// (https://api-prod.raw-data.hotosm.org/v1/snapshot/, the export behind HDX "Roads of Bangladesh"); the tiles are not
// committed. © OpenStreetMap contributors, ODbL 1.0: the generated file must keep that notice.
// Output: src/data/region/roads_bd.json = { nodes: [[lat, lon]], edges: [[a, b, km, ref|null]], shapes: [[lat, lon,
// lat, lon, …]] } — nodes are junctions only; each edge's shape is simplified to ~150 m for drawing, its km is measured
// on the full geometry. Only the largest connected network is kept (islands without a road bridge cannot be routed
// to by truck), and with a boundary file, only roads inside Bangladesh.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [dir, boundaryFile] = process.argv.slice(2);
if (!dir) { console.error('usage: node scripts/build/build_roads.mjs <tileDir> [adm0.geojson]'); process.exit(1); }
const OUT = new URL('../../src/data/region/roads_bd.json', import.meta.url);

const R = 6371.0088, rad = (d) => (d * Math.PI) / 180;
const hav = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); };
const key = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`; // ~1 m: joins ways cut at the same tile edge

// --- boundary (optional): point-in-polygon on the national outline --------------------------------------------------
let inside = () => true;
if (boundaryFile) {
  const gj = JSON.parse(readFileSync(boundaryFile, 'utf8'));
  const polys = [];
  for (const f of gj.features ?? [gj]) {
    const g = f.geometry ?? f;
    if (g.type === 'Polygon') polys.push(g.coordinates);
    if (g.type === 'MultiPolygon') polys.push(...g.coordinates);
  }
  const inRing = (lat, lon, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c; } return c; };
  // the outline simplified to ~300 m (rings are [lon, lat]); each piece with its bounding box so most are skipped
  // a closed ring starts and ends on the same point, so it is simplified in two halves (one line would collapse)
  const simpRing = (ring) => {
    const pts = ring.map(([lo, la]) => [la, lo]), m = Math.floor(pts.length / 2);
    if (pts.length < 8) return ring;
    const half = [...simplify(pts.slice(0, m + 1), 0.3), ...simplify(pts.slice(m), 0.3).slice(1)];
    return half.map(([la, lo]) => [lo, la]);
  };
  const pieces = polys.map((poly) => {
    const rings = poly.map(simpRing).filter((r) => r.length >= 4);
    const xs = poly[0].map((q) => q[0]), ys = poly[0].map((q) => q[1]);
    return { rings, box: [Math.min(...ys), Math.max(...ys), Math.min(...xs), Math.max(...xs)] };
  }).filter((q) => q.rings.length);
  // answers cached per ~1 km square: accurate to about a kilometre at the border, enough to keep India's roads out
  const memo = new Map();
  inside = (p) => {
    const k = `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
    if (memo.has(k)) return memo.get(k);
    const [lat, lon] = [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
    const v = pieces.some(({ rings, box }) => lat >= box[0] && lat <= box[1] && lon >= box[2] && lon <= box[3] && inRing(lat, lon, rings[0]) && !rings.slice(1).some((h) => inRing(lat, lon, h)));
    memo.set(k, v); return v;
  };
}

// --- read ways ------------------------------------------------------------------------------------------------------
const ways = [];
for (const f of readdirSync(dir).filter((n) => /^t\d+\.geojson$/.test(n))) {
  const gj = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  for (const ft of gj.features) {
    const g = ft.geometry; if (!g) continue;
    const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    for (const l of lines) {
      const pts = l.map(([lon, lat]) => [lat, lon]);
      if (pts.length < 2) continue;
      ways.push({ pts, ref: ft.properties?.ref ? String(ft.properties.ref).split(';')[0].trim() : null, hw: ft.properties?.highway });
    }
  }
}
// drop ways wholly outside Bangladesh; cut ways that cross the border at the border
const clipped = [];
for (const w of ways) {
  let run = [];
  for (const p of w.pts) { if (inside(p)) run.push(p); else { if (run.length > 1) clipped.push({ ...w, pts: run }); run = []; } }
  if (run.length > 1) clipped.push({ ...w, pts: run });
}
// The tiles overlap by ~10 km so that a road crossing a tile edge is whole in at least one tile. A stretch exported in
// two tiles is kept once: a segment (two consecutive points) already seen is dropped, splitting the way there.
const seenSeg = new Set(), kept = [];
for (const w of clipped) {
  let run = [w.pts[0]];
  for (let i = 1; i < w.pts.length; i++) {
    const a = key(w.pts[i - 1]), b = key(w.pts[i]), s = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seenSeg.has(s)) { if (run.length > 1) kept.push({ ...w, pts: run }); run = [w.pts[i]]; continue; }
    seenSeg.add(s); run.push(w.pts[i]);
  }
  if (run.length > 1) kept.push({ ...w, pts: run });
}

// --- junctions: every way end, and every point shared by two ways or used twice ---------------------------------------
const uses = new Map();
for (const w of kept) for (const p of w.pts) { const k = key(p); uses.set(k, (uses.get(k) ?? 0) + 1); }
const nodeIndex = new Map(), nodes = [];
const nodeOf = (p) => { const k = key(p); if (!nodeIndex.has(k)) { nodeIndex.set(k, nodes.length); nodes.push([+p[0].toFixed(5), +p[1].toFixed(5)]); } return nodeIndex.get(k); };

// Douglas–Peucker on lat/lon scaled to km
function simplify(pts, tolKm) {
  if (pts.length <= 2) return pts;
  const lat0 = rad(pts[0][0]), kx = 111.32 * Math.cos(lat0), ky = 110.57;
  const xy = pts.map(([la, lo]) => [lo * kx, la * ky]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let best = -1, bd = 0;
    const [ax, ay] = xy[a], [bx, by] = xy[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * xy[i][0] - dx * xy[i][1] + bx * ay - by * ax) / L; if (d > bd) { bd = d; best = i; } }
    if (bd > tolKm && best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const edges = [], shapes = [];
for (const w of kept) {
  let start = 0, km = 0;
  for (let i = 1; i < w.pts.length; i++) {
    km += hav(w.pts[i - 1], w.pts[i]);
    const last = i === w.pts.length - 1;
    if (last || (uses.get(key(w.pts[i])) ?? 0) > 1) {
      const a = nodeOf(w.pts[start]), b = nodeOf(w.pts[i]);
      if (a !== b && km > 0) {
        edges.push([a, b, Math.round(km * 100) / 100, w.ref]);
        shapes.push(simplify(w.pts.slice(start, i + 1), 0.15).flatMap(([la, lo]) => [+la.toFixed(5), +lo.toFixed(5)]));
      }
      start = i; km = 0;
    }
  }
}

// --- join loose ends --------------------------------------------------------------------------------------------
// The exporter cuts each tile at its edge, so the two copies of a road in the overlap can end a few metres apart
// without sharing a point. A dead end within 50 m of another road's point is joined to it (no tile lines assumed).
{
  const degree = new Map(); for (const [a, b] of edges) { degree.set(a, (degree.get(a) ?? 0) + 1); degree.set(b, (degree.get(b) ?? 0) + 1); }
  const cell = 0.001, bucket = new Map();
  nodes.forEach((p, i) => { const k = `${Math.floor(p[0] / cell)}:${Math.floor(p[1] / cell)}`; if (!bucket.has(k)) bucket.set(k, []); bucket.get(k).push(i); });
  const linked = new Set(edges.map(([a, b]) => `${a}:${b}`));
  let joins = 0;
  nodes.forEach((p, i) => {
    if ((degree.get(i) ?? 0) !== 1) return;
    let best = -1, bd = 0.05;
    const ci = Math.floor(p[0] / cell), cj = Math.floor(p[1] / cell);
    for (let x = ci - 1; x <= ci + 1; x++) for (let y = cj - 1; y <= cj + 1; y++) for (const j of bucket.get(`${x}:${y}`) ?? []) {
      if (j === i || linked.has(`${i}:${j}`) || linked.has(`${j}:${i}`)) continue;
      const d = hav(p, nodes[j]); if (d < bd) { bd = d; best = j; }
    }
    if (best >= 0) { edges.push([i, best, Math.max(0.01, Math.round(bd * 100) / 100), null]); shapes.push([...p, ...nodes[best]]); linked.add(`${i}:${best}`); joins++; }
  });
  console.log('loose ends joined', joins);
}

// --- keep the largest connected network ------------------------------------------------------------------------------
const parent = nodes.map((_, i) => i);
const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
for (const [a, b] of edges) parent[find(a)] = find(b);
const size = new Map(); nodes.forEach((_, i) => { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1); });
const main = [...size.entries()].sort((a, b) => b[1] - a[1])[0][0];
const remap = new Map(), outNodes = [];
nodes.forEach((p, i) => { if (find(i) === main) { remap.set(i, outNodes.length); outNodes.push(p); } });
const outEdges = [], outShapes = [];
edges.forEach(([a, b, km, ref], i) => { if (remap.has(a) && remap.has(b)) { outEdges.push([remap.get(a), remap.get(b), km, ref]); outShapes.push(shapes[i]); } });

const totalKm = outEdges.reduce((s, e) => s + e[2], 0);
const out = {
  source: 'OpenStreetMap highways (motorway, trunk, primary, secondary and links) via the HOT raw-data API export, six overlapping tiles',
  licence: '© OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)',
  generated: new Date().toISOString().slice(0, 10),
  script: 'scripts/build/build_roads.mjs',
  note: 'Largest connected road network only; islands without a road bridge are not reachable by truck here.',
  stats: { ways: kept.length, nodes: outNodes.length, edges: outEdges.length, km: Math.round(totalKm), droppedComponents: size.size - 1 },
  nodes: outNodes, edges: outEdges, shapes: outShapes,
};
writeFileSync(OUT, JSON.stringify(out));
console.log(out.stats, 'bytes', JSON.stringify(out).length);
