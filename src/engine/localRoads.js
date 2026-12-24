// The small roads between a village and the main road, read from the map's own vector tiles (OpenMapTiles schema, made from
// OpenStreetMap) and joined into a network a truck can be led along. Pure functions; supply/tripRoads.js fetches the tiles.
// Footpaths are left out. An earth track counts double and a service lane a little more, so a made road is preferred.
const DRIVE = { motorway: 1, trunk: 1, primary: 1, secondary: 1, tertiary: 1, minor: 1.1, service: 1.4, track: 2, busway: 1 }, KX = 111.32, KY = 110.574;
export const KIND = { main: 0, paved: 1, earth: 2, none: 3 }; // how a stretch is drawn; `none`: no road known, only a dashed line

// --- a small reader of vector tiles: the layers asked for ------------------------------------------------------------
function reader(u8, i = 0, end = u8.length) {
  const v = () => { let r = 0, m = 1, b; do { b = u8[i++]; r += (b & 127) * m; m *= 128; } while (b > 127); return r; };
  return { more: () => i < end, tag() { const t = v(); return [Math.floor(t / 8), t & 7]; }, v, sub() { const n = v(), r = reader(u8, i, i + n); i += n; return r; }, text() { const n = v(), s = new TextDecoder().decode(u8.subarray(i, i + n)); i += n; return s; }, skip(w) { if (w === 0) v(); else if (w === 1) i += 8; else if (w === 5) i += 4; else { const n = v(); i += n; } } };
}
const zig = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
/** Features of the wanted layers of a vector tile: { layer, type, tags, lines: [[[lat, lon], …], …] }. */
export function* features(buf, z, x, y, wanted, cutEdges = false) {
  const tile = reader(new Uint8Array(buf));
  while (tile.more()) {
    const [f, w] = tile.tag(); if (f !== 3 || w !== 2) { tile.skip(w); continue; }
    const l = tile.sub(), keys = [], vals = [], feats = []; let name = '', extent = 4096;
    while (l.more()) { const [g, k] = l.tag(); if (g === 1) name = l.text(); else if (g === 2) feats.push(l.sub()); else if (g === 3) keys.push(l.text()); else if (g === 4) { const q = l.sub(); let val = null; while (q.more()) { const [a, b] = q.tag(); if (a === 1) val = q.text(); else if (b === 0) val = q.v(); else q.skip(b); } vals.push(val); } else if (g === 5) extent = l.v(); else l.skip(k); }
    if (!wanted.includes(name)) continue;
    const n = 2 ** z, place = ([px, py]) => [(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / extent)) / n))) * 180) / Math.PI, ((x + px / extent) / n) * 360 - 180];
    for (const q of feats) {
      const tags = Object.create(null); let type = 0, geo = null;
      while (q.more()) { const [a, b] = q.tag(); if (a === 2) { const t = q.sub(); while (t.more()) { const k = t.v(), v = t.v(); tags[keys[k]] = vals[v]; } } else if (a === 3) type = q.v(); else if (a === 4) geo = q.sub(); else q.skip(b); }
      if (!geo) continue; const lines = []; let cx = 0, cy = 0, run = [];
      const done = () => { if (run.length) lines.push(...(cutEdges ? clip(run, extent) : [run])); run = []; };
      while (geo.more()) { const c = geo.v(), op = c & 7, m = c >> 3; if (op === 7) continue; for (let i = 0; i < m; i++) { cx += zig(geo.v()); cy += zig(geo.v()); if (op === 1) { done(); run = [[cx, cy]]; } else run.push([cx, cy]); } }
      done(); if (lines.length) yield { layer: name, type, tags, lines: lines.map((r) => r.map(place)) };
    }
  }
}
/** Roads in one tile, cut at its edges: [{ cost, kind, pts: [[lat, lon], …] }]. */
export function readTile(buf, z, x, y) {
  const out = [];
  for (const { type, tags, lines } of features(buf, z, x, y, ['transportation'], true)) {
    const cost = Object.hasOwn(DRIVE, tags.class) ? DRIVE[tags.class] : 0; if (type !== 2 || !cost) continue;
    const kind = tags.class === 'track' || tags.surface === 'unpaved' ? KIND.earth : ['minor', 'service'].includes(tags.class) ? KIND.paved : KIND.main;
    for (const pts of lines) if (pts.length > 1) out.push({ cost: cost * (kind === KIND.earth && tags.class !== 'track' ? 1.4 : 1), kind, pts });
  }
  return out;
}
// Tiles overlap a little; cut exactly at the edge, both sides of it end at the same place.
function clip(run, E) {
  const parts = []; let cur = [];
  for (let i = 1; i < run.length; i++) {
    const [ax, ay] = run[i - 1], [bx, by] = run[i], dx = bx - ax, dy = by - ay; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax], [dx, E - ax], [-dy, ay], [dy, E - ay]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } }
    if (!ok || t0 > t1) { if (cur.length) parts.push(cur); cur = []; continue; }
    if (!cur.length || t0 > 0) { if (cur.length) parts.push(cur); cur = [[ax + dx * t0, ay + dy * t0]]; }
    cur.push([ax + dx * t1, ay + dy * t1]); if (t1 < 1) { parts.push(cur); cur = []; }
  }
  if (cur.length) parts.push(cur); return parts;
}

// --- the network ------------------------------------------------------------------------------------------------------------
const gap = (a, b) => Math.hypot((a[1] - b[1]) * KX * Math.cos((a[0] * Math.PI) / 180), (a[0] - b[0]) * KY);
/** Joins the lines: ends within 4 m meet, and an end that stops at the side of another road is let onto it. */
export function network(lines) {
  const nodes = [], adj = [], cells = new Map(), C = 0.0001, key = (p, i = 0, j = 0) => `${Math.floor(p[0] / C) + i}/${Math.floor(p[1] / C) + j}`;
  const node = (p) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of cells.get(key(p, i, j)) ?? []) if (gap(nodes[n], p) < 0.004) return n; const n = nodes.push(p) - 1; adj.push([]); const k = key(p); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(n); return n; };
  const link = (a, b, cost, kind) => { if (a === b) return; const km = gap(nodes[a], nodes[b]); adj[a].push([b, km, cost, kind]); adj[b].push([a, km, cost, kind]); };
  const G = 0.002, grid = new Map(), segs = [], ends = [];
  for (const l of lines) { let last = node(l.pts[0]); ends.push(last); for (let i = 1; i < l.pts.length; i++) { const n = node(l.pts[i]); if (n !== last) { const s = segs.push([last, n, l.cost, l.kind]) - 1, [a, b] = [nodes[last], nodes[n]]; for (let u = Math.floor(Math.min(a[0], b[0]) / G); u <= Math.floor(Math.max(a[0], b[0]) / G); u++) for (let v = Math.floor(Math.min(a[1], b[1]) / G); v <= Math.floor(Math.max(a[1], b[1]) / G); v++) { const k = `${u}/${v}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); } } last = n; } ends.push(last); }
  /** The nearest road to a place within `reach` km; `but`: a node whose own segments do not count. */
  const near = (p, reach, but = -1) => {
    const kx = KX * Math.cos((p[0] * Math.PI) / 180), r = Math.ceil(reach / (G * KY)); let best = null;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const s of grid.get(`${Math.floor(p[0] / G) + i}/${Math.floor(p[1] / G) + j}`) ?? []) {
      const [a, b] = segs[s]; if (a === but || b === but) continue;
      const ax = (nodes[a][1] - p[1]) * kx, ay = (nodes[a][0] - p[0]) * KY, dx = (nodes[b][1] - nodes[a][1]) * kx, dy = (nodes[b][0] - nodes[a][0]) * KY, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0, d = Math.hypot(ax + dx * t, ay + dy * t);
      if (d < reach && (!best || d < best.d)) best = { d, s, t };
    }
    return best;
  };
  const cuts = new Map();
  for (const n of new Set(ends)) { const r = near(nodes[n], 0.005, n); if (r) { if (!cuts.has(r.s)) cuts.set(r.s, []); cuts.get(r.s).push([r.t, n]); } }
  segs.forEach(([a, b, cost, kind], s) => { let last = a; for (const [, n] of (cuts.get(s) ?? []).sort((p, q) => p[0] - q[0])) { link(last, n, cost, kind); last = n; } link(last, b, cost, kind); });
  return { nodes, adj, segs, near };
}

/** The way from a to b on small roads: { path, kinds, km } with the kind of each step, or null. Its ends may lie up to
 *  `reach` km from a road; those bits are `none`. */
export function localRoute(net, a, b, reach = 1) {
  const from = net.near(a, reach), to = net.near(b, reach); if (!from || !to) return null;
  const spot = (r) => { const [p, q] = net.segs[r.s].map((n) => net.nodes[n]); return [p[0] + (q[0] - p[0]) * r.t, p[1] + (q[1] - p[1]) * r.t]; }, A = spot(from), B = spot(to);
  const N = net.nodes.length, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), via = new Uint8Array(N), heap = [];
  const push = (d, n) => { let i = heap.push([d, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
  const [f0, f1, fc, fk] = net.segs[from.s], [t0, t1, tc, tk] = net.segs[to.s];
  if (from.s === to.s) return finish([a, A, B, b], [KIND.none, fk, KIND.none]);
  for (const n of [f0, f1]) { const d = gap(A, net.nodes[n]) * fc; if (d < dist[n]) { dist[n] = d; via[n] = fk; push(d, n); } }
  while (heap.length) { const [d, u] = pop(); if (d > dist[u]) continue; if (dist[t0] <= d && dist[t1] <= d) break; for (const [v, km, cost, kind] of net.adj[u]) { const e = d + km * cost; if (e < dist[v]) { dist[v] = e; prev[v] = u; via[v] = kind; push(e, v); } } }
  const last = dist[t0] + gap(B, net.nodes[t0]) * tc <= dist[t1] + gap(B, net.nodes[t1]) * tc ? t0 : t1; if (!Number.isFinite(dist[last])) return null;
  const mid = [], kinds = []; for (let n = last; n >= 0; n = prev[n]) { mid.push(net.nodes[n]); kinds.push(via[n]); }
  return finish([a, A, ...mid.reverse(), B, b], [KIND.none, ...kinds.reverse(), tk, KIND.none]);
}
function finish(path, kinds) { let km = 0; for (let i = 1; i < path.length; i++) km += gap(path[i - 1], path[i]); return { path, kinds, km }; }

/** The tiles that cover both places with a margin, or null when they are too many to fetch. */
export function tilesFor(a, b, z = 14, most = 42) {
  const X = (lon) => ((lon + 180) / 360) * 2 ** z, Y = (lat) => (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * 2 ** z, m = 0.6, out = [];
  for (let x = Math.floor(Math.min(X(a[1]), X(b[1])) - m); x <= Math.floor(Math.max(X(a[1]), X(b[1])) + m); x++) for (let y = Math.floor(Math.min(Y(a[0]), Y(b[0])) - m); y <= Math.floor(Math.max(Y(a[0]), Y(b[0])) + m); y++) out.push([z, x, y]);
  return out.length <= most ? out : null;
}
