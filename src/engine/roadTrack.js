// The line a truck follows on the 3D exchange map, and how the fine road shapes are packed. Pure functions.
// roads_bd.json keeps each road simplified to about 150 m, right for a country map but beside the road when the camera is
// close. roads_fine.bin holds the same edges, in the same order, to about 6 m (scripts/build/build_roads_fine.mjs):
//   Uint32 edge count E · Uint16 points in each edge (E) · Int16 pairs: steps in 1e-5 degree from the edge's first node.
const UNIT = 1e5, R = 6371008.8, RAD = Math.PI / 180;

export function packShapes(nodes, edges, shapes) {
  const counts = new Uint16Array(edges.length), steps = [];
  edges.forEach(([a], e) => {
    const f = shapes[e]; let la = Math.round(nodes[a][0] * UNIT), lo = Math.round(nodes[a][1] * UNIT), n = 0;
    for (let i = 0; i < f.length; i += 2) {
      const tla = Math.round(f[i] * UNIT), tlo = Math.round(f[i + 1] * UNIT);
      do { // a step longer than 16 bits is cut in pieces on the same straight line
        const parts = Math.max(1, Math.ceil(Math.max(Math.abs(tla - la), Math.abs(tlo - lo)) / 32000));
        const dla = Math.round((tla - la) / parts), dlo = Math.round((tlo - lo) / parts);
        steps.push(dla, dlo); la += dla; lo += dlo; n++;
      } while (la !== tla || lo !== tlo);
    }
    counts[e] = n;
  });
  const head = 4 + counts.byteLength, pad = head % 2, buf = new ArrayBuffer(head + pad + steps.length * 2);
  new Uint32Array(buf, 0, 1)[0] = edges.length; new Uint16Array(buf, 4, edges.length).set(counts); new Int16Array(buf, head + pad).set(steps);
  return buf;
}

/** Edge → [lat, lon, lat, lon, …], decoded only when asked for. Returns null when the file does not belong to these roads. */
export function fineShapes(buf, roads) {
  const E = new Uint32Array(buf, 0, 1)[0];
  if (E !== roads.edges.length) return null;
  const counts = new Uint16Array(buf, 4, E), steps = new Int16Array(buf, 4 + E * 2), from = new Uint32Array(E + 1);
  for (let e = 0; e < E; e++) from[e + 1] = from[e] + counts[e];
  if (from[E] * 2 !== steps.length) return null;
  return (e) => {
    const [a] = roads.edges[e], out = new Array(counts[e] * 2);
    let la = Math.round(roads.nodes[a][0] * UNIT), lo = Math.round(roads.nodes[a][1] * UNIT);
    for (let i = 0, p = from[e] * 2; i < counts[e]; i++) { la += steps[p++]; lo += steps[p++]; out[i * 2] = la / UNIT; out[i * 2 + 1] = lo / UNIT; }
    return out;
  };
}

/** A path with its lengths worked out once, so a truck's place and heading cost a binary search, not a walk along it. */
export function makeTrack(path) {
  const pts = []; // repeated points (every junction is in two edges) are dropped, or the heading there is undefined
  for (const p of path) { const q = pts[pts.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p); }
  const cum = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + metres(pts[i - 1], pts[i]);
  const len = cum[pts.length - 1] ?? 0;
  const at = (m) => {
    const d = Math.max(0, Math.min(len, m)); let a = 0, b = pts.length - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (cum[c] <= d) a = c; else b = c; }
    const s = cum[b] - cum[a], k = s > 0 ? (d - cum[a]) / s : 0;
    return [pts[a][0] + (pts[b][0] - pts[a][0]) * k, pts[a][1] + (pts[b][1] - pts[a][1]) * k];
  };
  return {
    pts, len, at,
    /** Heading in degrees clockwise from north, over `span` metres about the point, so a bend turns the truck smoothly. */
    heading(m, span = 14) {
      let p = at(m - span / 2), q = at(m + span / 2);
      if (p[0] === q[0] && p[1] === q[1]) { p = pts[0]; q = pts[pts.length - 1]; }
      return (Math.atan2((q[1] - p[1]) * Math.cos(p[0] * RAD), q[0] - p[0]) / RAD + 360) % 360;
    },
  };
}

export function metres(a, b) {
  const x = Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}
/** The short way round from heading a to heading b, in degrees (-180…180). */
export const turn = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

/** Tons drawn as whole layers: one layer of sacks, or one storey of the empty rack, is LAYER_TONS; a part layer counts as one. */
export const LAYER_TONS = 4;
export const layersFor = (tons) => (tons > 0 ? Math.max(1, Math.ceil(tons / LAYER_TONS - 1e-9)) : 0);

/** The first moment of the replay with at least `want` trucks on the road (else the busiest), two hours after they left. */
export function livelyStart(replay, want = 14, step = 3600_000) {
  let best = { n: -1, at: replay.start };
  const end = replay.start + replay.days.length * 24 * step;
  for (let t = replay.start; t < end; t += step) {
    let n = 0; for (const x of replay.trips) if (x.dep <= t && t < Math.min(x.arr, x.done ?? x.arr)) n++;
    if (n > best.n) best = { n, at: t };
    if (n >= want) break;
  }
  return best.at;
}
