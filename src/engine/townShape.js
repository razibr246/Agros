// Turns a building's outline on OpenStreetMap into a house one would meet in Bangladesh. Pure functions, no three.js.
// The outline and place are the map's; a height is the map's when it has one. Where it does not (most village homes), the
// house is drawn from its size: a small four-sided one as a tin-roofed home, a larger one as a flat-roofed brick building.
// Metres: x east, z south, y up. Every corner carries `look`: [bay or metres along, storey or metres up, kind, storeys + a
// fraction that is the house's own number], which the shader in components/exchange3d/town.js paints.
export const KIND = { wall: 0, tinWall: 1, tinRoof: 2, flatRoof: 3, plain: 4 };
const PAINT = [[0.83, 0.77, 0.64], [0.86, 0.83, 0.77], [0.79, 0.62, 0.5], [0.62, 0.72, 0.66], [0.84, 0.72, 0.44], [0.66, 0.73, 0.79], [0.6, 0.33, 0.25], [0.74, 0.7, 0.65]];
const TIN = [[0.63, 0.65, 0.66], [0.55, 0.56, 0.56], [0.5, 0.38, 0.31], [0.42, 0.24, 0.18], [0.36, 0.48, 0.55], [0.68, 0.69, 0.68]];
const SHED = [[0.6, 0.5, 0.39], [0.56, 0.57, 0.57], [0.58, 0.37, 0.28], [0.45, 0.55, 0.53], [0.7, 0.64, 0.52]];
const STOREY = 3.1, UNKNOWN = 5; // OpenMapTiles writes 5 m where OpenStreetMap has no height

const rnd = (n) => { const x = Math.sin(n * 91.7 + 47.3) * 15731.743; return x - Math.floor(x); };
export const areaOf = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };

/** An outline without its closing or repeated corners, always turning the same way. */
export function tidy(ring) {
  const out = []; for (const p of ring) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.15) out.push(p); }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.15) out.pop();
  return areaOf(out) < 0 ? out.reverse() : out;
}

/** The smallest turned rectangle around an outline: centre, unit direction of the long side, half lengths, share filled. */
export function boxAround(ring) {
  let best = null;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of ring) { const u = x * dx + z * dz, v = -x * dz + z * dx; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const size = (u1 - u0) * (v1 - v0); if (best && size >= best.size) continue;
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2, long = u1 - u0 >= v1 - v0;
    best = { size, x: u * dx - v * dz, z: u * dz + v * dx, dx: long ? dx : -dz, dz: long ? dz : dx, a: Math.max(u1 - u0, v1 - v0) / 2, b: Math.min(u1 - u0, v1 - v0) / 2 };
  }
  return { ...best, fill: Math.abs(areaOf(ring)) / best.size };
}

/** What sort of house stands on this outline. `dense` is true in a town, where small plots carry brick buildings. */
export function houseKind(ring, height, dense, seed) {
  const area = Math.abs(areaOf(ring)), box = boxAround(ring), known = height > 0 && Math.abs(height - UNKNOWN) > 0.01;
  const shed = box.fill > 0.8 && box.b > 1.2 && box.b < 9 && (known ? height < 5 : area < (dense ? 60 : 170) || rnd(seed + 3) < (dense ? 0.12 : 0.25));
  if (shed) return { shed, box, area, storeys: 1, height: known ? Math.max(2.3, height * 0.7) : 2.5 + 0.5 * rnd(seed + 1) };
  const storeys = known ? Math.max(1, Math.round(height / STOREY)) : 1 + Math.floor(rnd(seed + 2) * (dense ? 4 : 2.2));
  return { shed, box, area, storeys, height: known ? height : storeys * STOREY };
}

/** Adds one house to `out` ({ pos, nor, col, look, idx }). `triangulate(ring)` gives corner numbers of the flat roof. */
export function addHouse(out, ring, { height = 0, base = 0, dense = false, seed = 1, x: ox = 0, z: oz = 0 }, triangulate) {
  const k = houseKind(ring, height, dense, seed), own = rnd(seed + 5) * 0.98, tag = k.storeys + own, pick = (list, s) => list[Math.floor(rnd(seed + s) * list.length)];
  const put = (x, y, z, n, c, u, v, kind) => { out.pos.push(x + ox, y, z + oz); out.nor.push(...n); out.col.push(c[0] ** 2.1, c[1] ** 2.1, c[2] ** 2.1); out.look.push(u, v, kind, tag); return out.pos.length / 3 - 1; };
  const quad = (p, n, c, uv, kind) => { const i = p.map((q, j) => put(...q, n, c, ...uv[j], kind)); out.idx.push(i[0], i[2], i[1], i[0], i[3], i[2]); };
  const tone = 0.9 + 0.2 * rnd(seed + 9), wall = pick(k.shed ? SHED : PAINT, 6).map((v) => v * tone), H = k.height, top = k.shed ? H : H + 0.9;
  const walls = (r, y0, y1, c, kind, per, up) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue;
      const bays = l < per * 0.6 ? 0 : Math.max(1, Math.round(l / per)), n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l];
      quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], n, c, [[0, 0], [bays, 0], [bays, up], [0, up]], bays ? kind : KIND.plain);
    }
  };
  if (k.shed) {
    const { x, z, dx, dz, a, b } = k.box, at = (u, v) => [x + u * dx - v * dz, z + u * dz + v * dx], rise = b * (0.42 + 0.14 * rnd(seed + 7)), E = 0.45, roof = pick(TIN, 8).map((v) => v * tone);
    const r = tidy([at(-a, -b), at(a, -b), at(a, b), at(-a, b)]); walls(r, base, base + H, wall, KIND.tinWall, 3.4, 1);
    for (const e of [-1, 1]) { // the triangle under each end of the roof
      const p = at(e * a, -b), q = at(e * a, b), t = at(e * a, 0), n = [e * dx, 0, e * dz], i = [put(p[0], base + H, p[1], n, wall, 0, 0, KIND.plain), put(q[0], base + H, q[1], n, wall, 0, 0, KIND.plain), put(t[0], base + H + rise, t[1], n, wall, 0, 0, KIND.plain)];
      out.idx.push(...(e > 0 ? [i[0], i[2], i[1]] : i));
    }
    for (const e of [-1, 1]) { // the two slopes, a little past the walls
      const l = Math.hypot(rise, b), n = [(-dz * e * rise) / l, b / l, (dx * e * rise) / l], lo = base + H - (rise * E) / b, hi = base + H + rise + 0.03, A = a + E, B = b + E;
      const p = at(-A, e * B), q = at(A, e * B), s = at(A, 0), t = at(-A, 0), four = [[p[0], lo, p[1]], [q[0], lo, q[1]], [s[0], hi, s[1]], [t[0], hi, t[1]]], uv = [[0, l + E], [2 * A, l + E], [2 * A, 0], [0, 0]];
      if (e > 0) quad([four[1], four[0], four[3], four[2]], n, roof, [uv[1], uv[0], uv[3], uv[2]], KIND.tinRoof); else quad(four, n, roof, uv, KIND.tinRoof);
    }
    return { ...k, top: base + H + rise };
  }
  walls(ring, base, base + top, wall, KIND.wall, 2.9, (k.storeys * top) / H);
  const deck = [0.52, 0.5, 0.46].map((v) => v * tone), up = [0, 1, 0], first = out.pos.length / 3; for (const [x, z] of ring) put(x, base + H, z, up, deck, x, z, KIND.flatRoof);
  for (const [a, b, c] of triangulate(ring)) { const s = areaOf([ring[a], ring[b], ring[c]]); out.idx.push(first + a, first + (s > 0 ? c : b), first + (s > 0 ? b : c)); }
  if (k.area > 65 && k.box.fill > 0.62) { // the stair room and the water tank that stand on a roof here
    const { x, z, dx, dz, a, b } = k.box, at = (u, v) => [x + u * dx - v * dz, z + u * dz + v * dx], block = (u, v, w, d, y0, y1, c) => {
      const r = tidy([at(u - w, v - d), at(u + w, v - d), at(u + w, v + d), at(u - w, v + d)]); walls(r, y0, y1, c, KIND.plain, 99, 1);
      const f = r.map((p) => put(p[0], y1, p[1], up, c, 0, 0, KIND.plain)); out.idx.push(f[0], f[2], f[1], f[0], f[3], f[2]);
    };
    const side = rnd(seed + 11) < 0.5 ? -1 : 1; block(side * a * 0.45, b * 0.3, Math.min(1.7, a * 0.3), Math.min(1.4, b * 0.4), base + H, base + H + 2.4, wall);
    const [tx, tz] = at(-side * a * 0.4, -b * 0.3), R = 0.62, c = rnd(seed + 12) < 0.6 ? [0.05, 0.05, 0.055] : [0.16, 0.3, 0.42], r = []; for (let i = 0; i < 8; i++) r.push([tx + R * Math.cos((i * Math.PI) / 4), tz + R * Math.sin((i * Math.PI) / 4)]);
    walls(r, base + H + 0.5, base + H + 1.9, c, KIND.plain, 99, 1); const f = r.map((p) => put(p[0], base + H + 1.9, p[1], up, c, 0, 0, KIND.plain)); for (let i = 1; i < 7; i++) out.idx.push(f[0], f[i + 1], f[i]);
  }
  return { ...k, top: base + top };
}

/** Where trees stand about a village home: beside its walls, clear of the neighbours. Drawn, not surveyed. */
export function yardTrees(homes, most = 60) {
  const out = [];
  homes.forEach((h, i) => {
    if (!h.shed) return;
    for (let k = 0; k < 2 && out.length < most; k++) {
      const s = h.seed * 3.1 + k * 17; if (rnd(s) < 0.35) continue;
      const a = rnd(s + 1) * Math.PI * 2, d = Math.hypot(h.box.a, h.box.b) + 1.5 + 4 * rnd(s + 2), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      if (homes.some((o, j) => j !== i && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.box.a, o.box.b) + 1.2)) continue;
      out.push({ x, z, yaw: a * 7, s: 0.55 + 0.6 * rnd(s + 4) });
    }
  });
  return out;
}
