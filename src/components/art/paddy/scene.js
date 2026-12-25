// The paddy landscape at golden hour, composed back to front. makeScene() lays it out for a strip W×H scene units wide
// and paints what never moves; drawScene() draws one instant. H is fixed, so nothing is ever cropped on a wide screen:
// a wider strip simply shows more country.
import { hash, lerp, smooth, clamp } from '../../../engine/motion.js';
import { TAU, noise, wind, frac, bounding } from './motion.js';
import * as N from './nature.js';
import { figure, melt, straw, SHEETS } from './crew.js';
import { makeGang, sweep, cutterAt, hillX, edge, crop, bunches, stooks, nearestStook } from './harvest.js';

export const H = 340;
const HZ = 178, BUND = 247, STOOK = 102;
// One eye for everyone: scene units to a metre for whatever stands with its feet at y. The far bank (10 to a metre), the
// boats, the people beyond the path, on it and in front all lie on this one line, so nobody behind is taller than somebody nearer.
const metre = (y) => 0.61 * (y - 166);
const PATH = 58, KITE_SCALE = 40, CREW_SCALE = 65; // the path's own picture; the kite; the crew's size that spacings are measured by

// The far bank is one wide picture whose middle (0 m) stands under the sun. BANK: scene units to a metre there.
const BANK = 10, NOUKA = 20.5, SAIL = 15, FLYING = 27, SKY_W = 2700;

// land: the rendered country (crew.js loadLand).
export function makeScene(W, k, land = {}) {
  const S = { W, k, sunX: W * (W < 900 ? 0.7 : 0.745), sunY: 118, hz: HZ, H };
  const narrow = W < 900;
  // Two gangs at work: one near, one across the bund. rows: which rows of crop (below) each lane takes; edges: the clumps
  // in front, which the nearest cutter fells as well.
  const reap = { cutter: SHEETS.cutter, cutwoman: SHEETS.cutwoman, cutter2: SHEETS.cutter2 ?? SHEETS.cutter, cutter3: SHEETS.cutter3 ?? SHEETS.cutter, cutwoman2: SHEETS.cutwoman2 ?? SHEETS.cutwoman }, gang = (o) => { const lanes = o.lanes.map((l) => ({ ...l, m: metre(l.y) })); return makeGang({ W, reap, m: lanes[0].m, ...o, lanes }); };
  S.near = gang(narrow
    ? { from: W * 0.3, at: W * 0.66, lanes: [{ who: 'cutwoman', y: 284, lead: 96, late: 2.6, rows: [5, 6] }, { who: 'cutter', y: 300, lead: 0, late: 0.2, rows: [7] }] }
    : { from: W * 0.35, at: W * 0.7, lanes: [{ who: 'cutter2', y: 279, lead: 224, late: 3.9, rows: [5] }, { who: 'cutwoman', y: 289, lead: 108, late: 1.7, rows: [6] }, { who: 'cutter', y: 301, lead: 0, late: 0.2, rows: [7] }] });
  S.far = gang(narrow
    ? { from: W * 0.2, at: W * 0.4, lanes: [{ who: 'cutter3', y: 236, lead: 0, late: 1.1, rows: [1, 2, 3, 4] }] }
    : { from: W * 0.29, at: W * 0.485, lanes: [{ who: 'cutwoman2', y: 227, lead: 74, late: 0.6, rows: [1, 2] }, { who: 'cutter3', y: 238, lead: 0, late: 3.2, rows: [3, 4] }] });
  // Wide enough for any window: past the ends of the picture, all of it is drawn a little larger.
  const bank = land.bank, reach = (px) => px / bank.l.ppm * BANK;
  S.land3 = land; S.bankScale = bank ? BANK * Math.max(1, (S.sunX + 30) / reach(bank.l.ox), (W - S.sunX + 30) / reach(bank.l.w - bank.l.ox)) : BANK;
  const on = (m) => S.sunX + m * S.bankScale;
  S.homes = (bank?.homes ?? []).filter((_, i) => i % 3 !== 1).map(on).filter((x) => x > -40 && x < W + 40);
  S.palms = (bank?.palms ?? []).map(([m, kind], i) => ({ x: on(m), kind, off: hash(i + 3) * 5 })).filter((p) => p.x > -60 && p.x < W + 60);

  const layer = (paint) => { const c = document.createElement('canvas'); c.width = Math.ceil((W + 40) * k); c.height = Math.ceil(H * k); const g = c.getContext('2d'); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round'; paint(g); return c; };
  // The country is redrawn in three sheets (far, middle, near), a sheet or two at a time, while the people are drawn
  // afresh every frame: half the work, at full sharpness.
  S.sheets = ['far', 'mid', 'near'].map(() => { const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); return c; });
  S.sky = layer((g) => N.paintSky(g, { ...S, W: W + 40, sunX: S.sunX + 20 }));
  const country = (g) => { g.imageSmoothingQuality = 'high'; figure(g, land.bank, 0, S.sunX, HZ + 5, S.bankScale, { shadow: false }); };
  S.land = layer((g) => { g.translate(20, 0); country(g); });
  // The same bank upside down in the river: flattened, softened and darker, to be drawn in wavering strips.
  S.mirror = layer((g) => {
    g.translate(20, 0); g.save(); g.filter = `blur(${0.5 * k}px)`; g.scale(1, -0.34); g.translate(0, -(HZ + 5)); country(g); for (const p of S.palms) figure(g, land[p.kind], 0, p.x, HZ + 3, S.bankScale, { shadow: false }); g.restore();
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(120,118,72,.34)'; g.fillRect(-20, 0, W + 40, H);
    g.globalCompositeOperation = 'destination-in'; const f = g.createLinearGradient(0, 0, 0, 27); f.addColorStop(0, 'rgba(0,0,0,.86)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(-20, 0, W + 40, 27);
  });
  S.ground = layer((g) => { g.translate(20, 0); paintGround(g, S); });
  // The cut ground, painted whole and uncovered as the cutters go.
  S.stubble = [[S.far, 213, 246, 0.36, 0.6], [S.near, 255, 330, 0.72, 1.2]].map(([G, y0, y1, s0, s1]) => ({ G, y0, y1, c: N.sprite(W + 40, y1 - y0, k, 20, -y0, (g) => paintStubble(g, W, y0, y1, s0, s1)) }));
  S.smoke = N.puff(k, '#efe6d2');
  S.shade = N.puff(1, '#10240f');
  // Rows of standing crop, far to near. Each has its own sprites, hazier with distance, and a sunlit twin that fades
  // in where a gust turns the ears to the light.
  S.rows = [[211, 0.27, 0.42], [217, 0.33, 0.33], [224, 0.4, 0.25], [232, 0.48, 0.18], [240, 0.55, 0.12], [274, 0.8, 0.07], [287, 0.94, 0.03], [299, 1.05, 0]].map(([y, s, haze], j) => {
    const at = k * s * 1.15, kinds = [0, 1, 2, 3, 4, 5].map((i) => N.hillSprite(land, at, i, { haze, dark: j > 4 ? 0.06 : 0 })), lit = kinds.map((_, i) => N.hillSprite(land, at, i, { haze, light: 0.8 }));
    const near = j > 4, G = near ? S.near : S.far, lane = G.lanes.find((l) => l.rows.includes(j)), items = [];
    // The near rows are planted where the sickle will come: one hill to each cut.
    const dx = near ? lane.d / 2 : 24 * s, x0 = near ? hillX(G, G.at, lane, 0) : -40, i0 = near ? Math.floor((-40 - x0) / dx) : 0;
    for (let i = 0, x = x0 + i0 * dx; x < W + 40; i++, x += dx) {
      const px = x + (hash(j * 900 + i) - 0.5) * dx * (near ? 0.4 : 0.8);
      items.push({ x: px, y: y + (hash(j * 700 + i) - 0.5) * 4, s: 0.86 + hash(j * 500 + i) * 0.3, v: Math.floor(hash(j * 410 + i) * 6), ragged: hash(j * 60 + i) * 24 - 2 });
    }
    return { y, s, kinds, lit, items, near, G, lane };
  });
  const front = (y, s, dx, seed, dark) => {
    const kinds = [0, 1, 2, 3, 4, 5].map((i) => N.hillSprite(land, k * s * 1.2, i, { dark, m: 64 })), out = [];
    for (let i = 0, x = -30; x < W + 30; i++, x += dx) { const px = x + (hash(seed + i) - 0.5) * dx * 0.7, side = smooth((Math.abs(px - W / 2) / (W / 2) - 0.72) / 0.28); out.push({ x: px, y: y + hash(seed + i * 3) * 5, s: s * (0.84 + hash(seed + i * 5) * 0.3 + side * 0.34), pic: kinds[Math.floor(hash(seed + i * 19) * 6)] }); }
    return out;
  };
  S.frontA = front(320, 0.84, 17, 2000, 0.04);
  S.frontB = front(347, 1.08, 25, 5000, 0.26);
  S.post = narrow ? W * 0.15 : W * 0.305;
  return S;
}

function paintGround(g, S) {
  const { W, sunX } = S;
  const riv = g.createLinearGradient(0, HZ + 3, 0, 212); riv.addColorStop(0, '#f6d695'); riv.addColorStop(0.5, '#dccf9b'); riv.addColorStop(1, '#b9b583');
  g.fillStyle = riv; g.fillRect(-20, HZ + 4, W + 40, 36);
  const refl = g.createLinearGradient(0, HZ + 4, 0, HZ + 17); refl.addColorStop(0, 'rgba(62,86,58,.55)'); refl.addColorStop(1, 'rgba(62,86,58,0)');
  g.fillStyle = refl; g.fillRect(-20, HZ + 4, W + 40, 13);
  const gl = g.createRadialGradient(sunX, HZ + 10, 0, sunX, HZ + 10, 150); gl.addColorStop(0, 'rgba(255,240,186,.95)'); gl.addColorStop(1, 'rgba(255,216,136,0)');
  g.save(); g.beginPath(); g.rect(-20, HZ + 4, W + 40, 34); g.clip(); g.fillStyle = gl; g.fillRect(sunX - 150, HZ - 30, 300, 80); g.restore();
  const f = g.createLinearGradient(0, 203, 0, H); f.addColorStop(0, '#c0a850'); f.addColorStop(0.13, '#8f8f3e'); f.addColorStop(0.32, '#757538'); f.addColorStop(0.62, '#66602f'); f.addColorStop(1, '#0c1c13');
  g.fillStyle = f; g.beginPath(); g.moveTo(-20, H); for (let x = -20; x <= W + 20; x += 6) g.lineTo(x, 206 + noise(x * 0.012) * 4 - noise(x * 0.09) * 1.4); g.lineTo(W + 20, H); g.fill();
  // Between the hills of rice: shade, weeds and fallen blades, so no bare colour shows where the crop is thin.
  const weeds = ['#5c6426', '#7f8434', '#a49a48', '#494f20'].map((c) => ({ c, p: new Path2D() }));
  for (let i = 0; i < W * 5; i++) { const v = hash(i * 3 + 7), y = 210 + v * v * 98, s = metre(y) / 65, x = hash(i * 7 + 1) * (W + 40) - 20, l = (3 + hash(i + 3) * 7) * s, a = (hash(i + 11) - 0.5) * 1.5, q = weeds[i % 4].p; q.moveTo(x, y); q.quadraticCurveTo(x + a * l * 0.3, y - l * 0.7, x + a * l, y - l); }
  g.save(); g.globalAlpha = 0.62; g.lineWidth = 0.8; for (const { c, p } of weeds) { g.strokeStyle = c; g.stroke(p); } g.restore();
  // The bund: a trodden earth path between the plots, grass at its edges. On a very wide strip it is laid end to end.
  if (S.land3.bund) { const b = S.land3.bund, half = (b.w / b.ppm) * PATH / 2; for (let x = half - 20; x - half < W + 20; x += half * 2 - 2) figure(g, b, 0, x, BUND + 2, PATH, { shadow: false }); }
}

// Cut ground: pale earth and straw litter, and the hills left standing a hand high, in their rows, brighter at the cut.
function paintStubble(g, W, y0, y1, s0, s1) {
  const h = y1 - y0, f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, 'rgba(206,172,98,0)'); f.addColorStop(0.12, 'rgba(204,168,94,.95)'); f.addColorStop(0.55, 'rgba(176,138,70,.96)'); f.addColorStop(1, 'rgba(104,84,42,.96)');
  g.fillStyle = f; g.fillRect(-20, y0, W + 40, h);
  for (let i = 0; i < W / 9; i++) { const x = hash(i + 810) * (W + 40) - 20, y = y0 + h * (0.2 + hash(i + 820) * 0.8), r = 5 + hash(i + 830) * 14; g.fillStyle = i % 2 ? 'rgba(92,70,34,.16)' : 'rgba(255,228,158,.16)'; g.beginPath(); g.ellipse(x, y, r, r * 0.17, 0, 0, TAU); g.fill(); }
  const stalks = ['#6f5226', '#9a7436', '#c49a50', '#dcb86c', '#77803a'].map((c) => ({ c, p: new Path2D() })), tops = new Path2D(), dark = new Path2D(), litter = [0, 1, 2].map((i) => ({ c: straw(i * 31 + 4), p: new Path2D() }));
  for (let y = y0 + h * 0.1, r = 0; y < y1; r++) {
    const s = lerp(s0, s1, (y - y0) / h), dx = 7.4 * s, slip = hash(r * 17) * dx;
    for (let i = 0, x = -20 + slip; x < W + 20; i++, x += dx) {
      const z = r * 911 + i; if (hash(z + 5) > 0.86) continue; // a hill missing here and there
      const hx = x + (hash(z) - 0.5) * dx * 0.95, hy = y + (hash(z * 3 + 1) - 0.5) * 6 * s, n = 3 + Math.floor(hash(z + 9) * 4), tall = (2.6 + hash(z + 13) * 3.4) * s, lean = (hash(z + 17) - 0.5) * 1.6;
      dark.moveTo(hx - 1.6 * s, hy + 0.3 * s); dark.lineTo(hx + 2.2 * s, hy + 0.3 * s);
      for (let j = 0; j < n; j++) { const o = (j - (n - 1) / 2) * 0.72 * s, top = tall * (0.72 + hash(z * 5 + j) * 0.5), tx = hx + o * 1.9 + lean * s, q = stalks[Math.floor(hash(z * 7 + j) * 5)].p; q.moveTo(hx + o, hy); q.lineTo(tx, hy - top); if (hash(z + j * 3) > 0.62) { tops.moveTo(tx - 0.1 * s, hy - top + 0.7 * s); tops.lineTo(tx, hy - top); } }
      if (hash(z + 21) > 0.7) { const a = (hash(z + 23) - 0.5) * 1.3, l = (5 + hash(z + 29) * 8) * s, q = litter[i % 3].p; q.moveTo(hx, hy + 1.2 * s); q.quadraticCurveTo(hx + Math.cos(a) * l * 0.5, hy + Math.sin(a) * l * 0.16, hx + Math.cos(a) * l, hy + 1.2 * s + Math.sin(a) * l * 0.4); }
    }
    y += (4.2 + hash(r + 60) * 1.6) * s;
  }
  g.strokeStyle = 'rgba(62,44,18,.34)'; g.lineWidth = 1.1 * s1; g.stroke(dark);
  for (const { c, p } of litter) { g.globalAlpha = 0.8; g.strokeStyle = c; g.lineWidth = 0.42 * s1; g.stroke(p); } g.globalAlpha = 1;
  for (const { c, p } of stalks) { g.strokeStyle = c; g.lineWidth = 0.6 * s1; g.stroke(p); }
  g.strokeStyle = 'rgba(255,238,184,.75)'; g.lineWidth = 0.6 * s1; g.stroke(tops);
}

// Uncovers the cut ground of one field: each lane as far as its cutter has got, and all of it, fading, when a new crop comes up.
function drawStubble(g, { G, y0, y1, c }, t, dx) {
  const w = sweep(G, t), n = G.lanes.length, bands = G.lanes.map((l, i) => [i ? G.lanes[i - 1].y + 1 : y0, i < n - 1 ? l.y + 1 : y1, edge(G, w, l)]); // a lane's ground reaches back to the feet of the crop behind it
  const left = (y) => Math.max(-20, w.a) - 4 + noise(y * 0.31 + y0) * 26 * (y1 - y0 > 50 ? 1 : 0.7);
  const old = w.n ? clamp(1 - w.s / 8) : 0;
  g.save(); g.translate(dx, 0);
  if (old > 0) { g.save(); if (w.n === 1) { g.beginPath(); g.rect(G.from, y0, G.W, y1 - y0); g.clip(); } g.globalAlpha = old; N.stamp(g, c); g.restore(); }
  g.beginPath(); g.moveTo(left(y0), y0);
  for (const [a, b, x] of bands) for (let y = a; y < b; y += 1.5) g.lineTo(x - 5 + noise(y * 0.9 + x * 0.3) * 9, y);
  for (let y = y1; y >= y0; y -= 2) g.lineTo(left(y), y);
  g.clip(); N.stamp(g, c); g.restore();
}

const place = (g, x, y, sx, sy, fn) => { g.save(); g.translate(x, y); g.scale(sx, sy); fn(); g.restore(); };

// opts: sway(u) 0..1 → push from the pointer, par −1..1 parallax, grow 0..1 the crop rising when first seen, crew the
// rendered people (crew.js) once they have loaded, and redraw: which of the three sheets to paint again this time.
export function drawScene(g, S, t, { sway = () => 0, par = 0, grow = 1, crew = null, redraw = [true, true, true] } = {}) {
  const gust = (x) => wind(x, t) + sway(x / S.W) * 1.3, v = { sway, par, grow, crew, gust };
  [paintFar, paintMid, paintNear].forEach((paint, i) => {
    if (!redraw[i]) return;
    const q = S.sheets[i].getContext('2d');
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.clearRect(0, 0, S.sheets[i].width, S.sheets[i].height);
    q.setTransform(S.k, 0, 0, S.k, 0, 0); q.lineCap = 'round'; q.lineJoin = 'round'; q.imageSmoothingQuality = 'high';
    paint(q, S, t, v);
  });
  const lay = (i) => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(S.sheets[i], 0, 0); g.setTransform(S.k, 0, 0, S.k, 0, 0); };
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.lineCap = 'round'; g.lineJoin = 'round'; g.imageSmoothingQuality = 'high';
  lay(0); drawBund(g, S, t, v); lay(1); drawHarvest(g, S, t, v); lay(2); drawAir(g, S, t, crew);
}

// A painted sheet laid down on whole device pixels: a fraction of a pixel of parallax would blur it.
function backdrop(g, S, c, shift) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, Math.round((shift - 20) * S.k), 0); g.restore(); }

function paintFar(g, S, t, { par, grow, gust, crew }) {
  const { W } = S, back = (c, d) => backdrop(g, S, c, par * d);
  back(S.sky, 1.5);
  // The clouds drift, and their strip begins again where it ends.
  const L3 = S.land3, cl = L3.cloud;
  if (cl) { const cw = cl.w / cl.ppm * 10, sc = SKY_W / cw, x0 = ((t * 1.1 + S.sunX * 0.2) % SKY_W) - SKY_W; g.globalAlpha = 0.92; for (let x = x0; x < W; x += SKY_W) figure(g, cl, 0, x + par * 2, HZ + 4, 10 * sc, { shadow: false }); g.globalAlpha = 1; }

  // Egrets going home across the evening, in a loose, breathing line.
  const fx = W + 90 - (((t + 26) * 21) % (W + 320));
  for (let i = 0; i < 7; i++) { const side = i % 2 ? 1 : -1, n = Math.ceil(i / 2); figure(g, L3.egretfly, t * (0.94 + hash(i + 2) * 0.1) + i * 0.23, fx + n * 25 + Math.sin(t * 0.5 + i) * 3, 74 + n * side * 8 + Math.sin(t * 0.7 + i * 1.7) * 3.4, FLYING, { flip: true, shadow: false }); }

  back(S.land, 4);
  for (const h of S.homes) for (let i = 0; i < 7; i++) { const u = frac(t * 0.075 + i / 7), w = gust(h); g.globalAlpha = Math.sin(u * Math.PI) * 0.34; place(g, h + par * 4 + u * u * (30 + w * 34) + Math.sin(u * 9 + i) * 2, HZ - 34 - u * 52, 0.2 + u * 0.8, 0.2 + u * 0.62, () => N.stamp(g, S.smoke)); } g.globalAlpha = 1;
  // The palms' leaves stir in their own loop; a gust leans the whole tree.
  for (const p of S.palms) { const w = clamp(gust(p.x), -0.6, 1.5); g.save(); g.translate(p.x + par * 4, HZ + 3); g.transform(1, 0, -w * 0.022, 1, 0, 0); melt(g, L3[p.kind], t + p.off, 0, 0, S.bankScale); g.restore(); }

  back(S.ground, 5.5);
  drawRiver(g, S, t, par, crew);

  // The field behind the bund.
  drawStubble(g, S.stubble[0], t, par * 6);
  for (const r of S.rows) if (!r.near) drawRow(g, r, t, gust, grow, par * 6);

  // Egrets hunting in the wet margin.
  for (const [u, y, s, d, f] of W < 900 ? [[0.82, 235, 0.84, 3, -1]] : [[0.222, 236, 0.86, 0, 1], [0.262, 230, 0.8, 5.6, -1], [0.81, 237, 0.84, 8.2, -1]]) figure(g, L3.egret, t + d, W * u + par * 7, y, metre(y) * s, { flip: f < 0, lx: W * u < S.sunX ? 1 : -1 });
}

// The far gang, then the people on the bund: a child with a kite high in the wind, and the harvest going home.
function drawBund(g, S, t, { par, gust, crew }) {
  if (!crew) return;
  drawGang(g, S, S.far, t, par * 6, crew);
  const { W, sunX } = S, path = BUND + 1, size = metre(path);
  // The harvest goes home in single file, evenly spread along the bund. They all keep the carrier's pace, each with steps
  // quick enough for it, so nobody catches up with anybody and no foot slides.
  const who = ['carrier', 'headload', 'carrier2', 'headload2'].filter((w) => crew[w]), span = Math.max(W, 900) + 320, n = Math.min(who.length, Math.max(2, Math.round(span / 400))), pace = crew.carrier?.speed; // never the same person twice in one picture
  for (let i = 0; pace && i < n; i++) {
    const c = crew[who[i]];
    const start = (i + 0.35 + (hash(i + 40) - 0.5) * 0.3) / n * span, walked = (t * pace + hash(i + 9) * c.T * c.speed) * size;
    const x = ((start + walked) % span) - 160;
    if (x > -150 && x < W + 150) figure(g, c, (t * pace) / c.speed + hash(i + 9) * c.T, x + par * 7, path, size, { lx: x < sunX ? 1 : -1 });
  }
  // The child stands at the near edge of the path, so whoever passes goes behind.
  if (W > 620 && crew.child && crew.kite) {
    const cx = W * (W < 900 ? 0.24 : 0.165) + par * 7, kw = gust(cx + 90), a = t * 0.55;
    const kx = cx + (W < 900 ? 84 : 142) + Math.sin(a) * 15 + Math.sin(t * 1.7) * 2.4 + kw * 13, ky = 62 + Math.sin(a * 2) * 8 - kw * 9 + Math.sin(t * 2.3) * 1.3;
    // The kite climbs a moment after each pull on its line.
    const c = crew.child, pull = c.string[Math.floor(frac((t - 0.3) / c.T) * c.n) % c.n][1] - c.tall, [hx, hy] = figure(g, c, t, cx, path + 5, metre(path + 5), { lx: cx < sunX ? 1 : -1 });
    const [tx, ty] = figure(g, crew.kite, t, kx, ky + pull * 14, KITE_SCALE, { shadow: false });
    const thread = g.createLinearGradient(0, 120, 0, 190); thread.addColorStop(0, 'rgba(104,76,46,.85)'); thread.addColorStop(1, 'rgba(255,244,214,.95)'); // dark on the sky, pale on the trees
    g.strokeStyle = thread; g.lineWidth = 0.55; g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(lerp(hx, tx, 0.56), lerp(hy, ty, 0.42), tx, ty); g.stroke();
  }
}

function paintMid(g, S, t, { par, grow, gust }) {
  drawStubble(g, S.stubble[1], t, par * 9);
  for (const r of S.rows) if (r.near) drawRow(g, r, t, gust, grow, par * 9);
}

function drawHarvest(g, S, t, { par, crew }) { if (crew) drawGang(g, S, S.near, t, par * 9, crew); }

// A gang at work, far to near: the stooks behind them, then in each lane the cutter, the bunches laid down, and the bits of
// straw that fly when a hill comes away.
function drawGang(g, S, G, t, dx, crew) {
  const w = sweep(G, t), lx = (x) => (x < S.sunX ? 1 : -1), gap = STOOK * (G.m / CREW_SCALE), y0 = G.lanes[0].y, deep = 10 * (G.m / CREW_SCALE);
  g.save(); g.translate(dx, 0);
  const st = stooks(G, w, gap).map((o) => ({ ...o, y: y0 - deep * 0.7 + ((o.i % 2) + 2) % 2 * deep })).sort((a, b) => a.y - b.y);
  for (const { x, i, up, y } of st) { g.save(); g.globalAlpha = smooth(up * 1.6); g.translate(x, y); g.scale(1, 0.55 + 0.45 * smooth(up)); figure(g, crew.stook, (((i % 3) + 3) % 3) / 3 + 0.01, 0, 0, metre(y) * (0.82 + hash(i + 70) * 0.12), { lx: lx(x) }); g.restore(); }
  for (const l of G.lanes) {
    const at = cutterAt(G, w, l), c = crew[l.who] ?? crew[l.who.replace(/\d$/, '')], m = l.m;
    for (const b of bunches(G, w, l)) {
      const k = smooth(b.g), x = lerp(b.x, nearestStook(b.x, gap), k * 0.8), fall = clamp(b.age / 0.16);
      g.globalAlpha = 1 - k; figure(g, crew.laid, b.v / 3 + 0.01, x, l.y + 2 - (1 - fall * fall) * 0.115 * m - k * 5, m * 0.84, { shadow: false });
    }
    g.globalAlpha = 1;
    if (at.x > -120 && at.x < S.W + 90) {
      figure(g, c, at.u * G.T, at.x, l.y, m, { lx: lx(at.x) });
      l.cuts.forEach(([u, ahead], j) => { const age = (at.u - u) * G.T; if (age > 0 && age < 1) drawChaff(g, at.x + ahead * m, l.y - 0.2 * m, age, m / CREW_SCALE, at.n * 2 + j); });
    }
  }
  g.restore();
}

function drawChaff(g, x, y, age, s, seed) {
  for (let i = 0; i < 9; i++) {
    const a = -0.4 - hash(seed * 13 + i) * 2.3, v = (16 + hash(seed * 7 + i * 3) * 26) * s, px = x + Math.cos(a) * v * age + age * age * 7 * s, py = y + Math.sin(a) * v * age + 46 * s * age * age, r = age * 9 + i, q = (1.2 + hash(i + seed) * 1.6) * s;
    if (py > y + 0.22 * CREW_SCALE * s) continue;
    g.globalAlpha = 1 - smooth((age - 0.55) / 0.45); g.strokeStyle = straw(i + seed); g.lineWidth = 0.75 * s; g.beginPath(); g.moveTo(px - Math.cos(r) * q, py - Math.sin(r) * q); g.lineTo(px + Math.cos(r) * q, py + Math.sin(r) * q); g.stroke();
  }
  g.globalAlpha = 1;
}

function paintNear(g, S, t, { sway, par, grow, gust, crew }) {
  const { W } = S;
  // A cloud's shadow crossing the fields.
  for (let i = 0; i < 2; i++) { const x = frac(0.1 + i * 0.52 + t * 0.011) * (W + 700) - 350; g.globalAlpha = 0.42; place(g, x, 262, 13, 2.6, () => N.stamp(g, S.shade)); } g.globalAlpha = 1;
  // The clumps before the nearest lane go over as its cutter reaches them.
  const G = S.near, w = sweep(G, t), l = G.lanes.at(-1);
  for (const p of S.frontA) {
    const px = p.x, c = crop(G, w, l, px - 20), over = clamp(c.age / 0.75), up = c.up * rise(grow, px / W, 0.1); if (over >= 1 || up <= 0.02) continue;
    g.save(); g.translate(px + par * 13, p.y); g.rotate(over * over * 1.45); g.globalAlpha = (1 - smooth((over - 0.55) / 0.45)) * clamp(up * 3);
    N.drawHill(g, p.pic, 0, 0, p.s / 0.84, gust(px) * (1 - over), (wind(px, t - 0.22) + sway(px / W)) * (1 - over), up); g.restore();
  }

  // The magpie-robin on a bamboo stake.
  g.save(); g.translate(S.post + par * 14, 0);
  const pole = g.createLinearGradient(-2, 0, 2, 0); pole.addColorStop(0, '#5b4423'); pole.addColorStop(0.7, '#c49a55'); pole.addColorStop(1, '#f0cf8b');
  g.fillStyle = pole; g.fillRect(-1.9, 250, 3.8, 90); g.fillStyle = 'rgba(50,30,10,.7)'; for (const y of [262, 283, 303]) g.fillRect(-2.3, y, 4.6, 1.2);
  if (crew) figure(g, crew.doyelperch, t, 0, 250, 196, { shadow: false }); g.restore();

  for (const p of S.frontB) N.drawHill(g, p.pic, p.x + par * 19, p.y, p.s / 1.08, gust(p.x + 30), wind(p.x + 30, t - 0.25) + sway(p.x / W), rise(grow, p.x / W, 0.3));

  const foot = g.createLinearGradient(0, 296, 0, H); foot.addColorStop(0, 'rgba(11,25,19,0)'); foot.addColorStop(0.62, 'rgba(11,25,19,.72)'); foot.addColorStop(0.8, 'rgba(11,25,19,1)');
  g.fillStyle = foot; g.fillRect(0, 296, W, H - 296);
}

// Birds, the sun's bloom over everything near it, and motes adrift in the light.
function drawAir(g, S, t, crew) {
  const { W, sunX } = S;
  // Two magpie-robins crossing in bounding flight: a burst of beats, then the wings shut for a short dip.
  const bird = crew?.doyelfly;
  if (bird) for (const [y, m, v, u0] of [[108, 158, 44, 0.28], [88, 118, 37, 0.72]]) {
    const sp = W + 500, x = ((u0 * sp + t * v) % sp) - 120; if (x > W + 40) continue;
    const b = bounding(t + u0 * 5), shut = bird.n - bird.beat, i = b.shut > 0 ? bird.beat + Math.min(shut - 1, Math.floor(b.shut * shut)) : Math.floor(frac(b.ph) * bird.beat);
    g.save(); g.translate(x, y + Math.sin(t * 0.4 + u0 * 9) * 7 + b.y * (m / 160)); g.rotate(b.tilt); figure(g, bird, ((i + 0.5) / bird.n) * bird.T, 0, 0, m, { shadow: false }); g.restore();
  }

  g.save(); g.globalCompositeOperation = 'screen';
  const bl = g.createRadialGradient(sunX, S.sunY + 26, 10, sunX, S.sunY + 26, 162); const br = 0.3 + Math.sin(t * 0.35) * 0.035;
  bl.addColorStop(0, `rgba(255,206,122,${br})`); bl.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = bl; g.fillRect(sunX - 240, 0, 480, H);
  for (let i = 0; i < Math.min(46, W / 34); i++) { const u = frac(hash(i + 90) + t * (0.012 + hash(i) * 0.016)), x = frac(hash(i + 20) + t * 0.0035 * (1 + hash(i + 3))) * W + Math.sin(t * 0.8 + i) * 6, y = 318 - u * 130; g.globalAlpha = Math.sin(u * Math.PI) * (0.35 + 0.5 * Math.sin(t * 1.4 + i * 2) ** 2); g.fillStyle = '#ffe3a0'; g.beginPath(); g.arc(x, y, 0.6 + hash(i + 7) * 0.8, 0, TAU); g.fill(); }
  g.restore();
  // The last few units dissolve, so the footer lying under the strip shows through with no line between them.
  g.save(); g.globalCompositeOperation = 'destination-out'; const out = g.createLinearGradient(0, H - 16, 0, H); out.addColorStop(0, 'rgba(0,0,0,0)'); out.addColorStop(1, '#000'); g.fillStyle = out; g.fillRect(0, H - 16, W, 16); g.restore();
}

const rise = (grow, u, d) => (grow >= 1 ? 1 : (() => { const x = clamp((grow * 1.9 - d - u * 0.55) / 0.65); return 1 - (1 - x) ** 3; })());

function drawRow(g, r, t, gust, grow, dx) {
  const { s, G, lane } = r, W = r.items.length ? r.items.at(-1).x : 1, sw = lane && sweep(G, t);
  for (const it of r.items) {
    const c = sw ? crop(G, sw, lane, it.x, it.ragged) : null; if (c && c.age > 0.16) continue;
    const gr = rise(grow, it.x / W, 0) * (c ? c.up : 1); if (gr <= 0.02) continue;
    const hold = c ? c.hold : 0, w = gust(it.x) * (1 - hold * 0.8), a = it.s * s;
    // In the hand: the hill is drawn together, leans to the cutter and shakes with the blade; then it is gone.
    const sh = -w * 0.3 + hold * (0.1 + Math.sin(t * 46) * 0.035), off = c && c.age > 0 ? c.age / 0.16 : 0;
    g.save(); g.transform(a * (1 - hold * 0.34), 0, sh * a, a * gr * (1 - w * w * 0.03), it.x + dx, it.y - off * 7 * s); g.globalAlpha = (1 - off) * clamp(gr * 3);
    N.stamp(g, r.kinds[it.v]);
    const lit = clamp((w - 0.46) * 1.35); if (lit > 0.04) { g.globalAlpha *= lit * 0.8; N.stamp(g, r.lit[it.v]); }
    g.restore();
  }
}

function drawRiver(g, S, t, par, crew) {
  const { W, sunX } = S; g.save(); g.beginPath(); g.rect(0, HZ - 90, W, 120); g.clip();
  // The bank in the water, in strips that slide to and fro, more the nearer they are.
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const mh = S.mirror.height, step = Math.max(2, Math.round(1.3 * S.k));
  for (let y = 0; y < Math.min(mh, 27 * S.k); y += step) { const v = y / (27 * S.k), dx = (Math.sin(t * 1.5 + y * 0.42) * 0.9 + Math.sin(t * 0.8 - y * 0.17 + 2) * 1.5) * (0.25 + v * 1.7); g.drawImage(S.mirror, 0, y, S.mirror.width, step, Math.round((par * 4 - 20 + dx) * S.k), Math.round((HZ + 5) * S.k) + y, S.mirror.width, step); }
  g.restore();
  // Ripples, running glitter under the sun.
  for (let i = 0; i < W / 13; i++) { const y = HZ + 7 + (i % 9) * 2.7, x = frac(hash(i) + t * 0.004 * (1 + (i % 3))) * (W + 40) - 20, l = 5 + hash(i + 4) * 13 * ((y - HZ) / 18), a = 0.1 + 0.26 * (0.5 + 0.5 * Math.sin(t * 1.6 + i * 2.1)); g.strokeStyle = i % 3 ? `rgba(255,246,214,${a})` : `rgba(70,96,76,${a * 0.8})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 0.7, x + l, y); g.stroke(); }
  for (let i = 0; i < 120; i++) { const v = hash(i + 8), y = HZ + 5 + v * 23, sp = 12 + v * 34, x = sunX + (hash(i + 50) - 0.5) * 2 * sp + Math.sin(t * 1.3 + i) * 2, a = Math.max(0, Math.sin(t * (2.2 + hash(i) * 2.6) + i * 2.4)); if (a < 0.1) continue; g.strokeStyle = `rgba(255,250,222,${a * 0.9})`; g.lineWidth = 0.35 + v * 0.35; g.beginPath(); g.moveTo(x - 1 - v * 2.4, y); g.lineTo(x + 1 + v * 2.4, y); g.stroke(); }
  // The sailing boat, before the wind like everything here: a man at the steering oar, a woman going home, sacks of paddy round the mast.
  const sx = ((W * (W < 900 ? 0.2 : 0.6) + t * 4.4) % (W + 170)) - 85 + par * 4, sy = HZ + 12 + Math.sin(t * 1.1 + 1) * 0.3, roll = Math.sin(t * 0.9) * 0.010 + 0.006;
  const sailer = (gg) => {
    gg.save(); gg.rotate(roll); const on = { shadow: false }, m = SAIL * 1.1; // the hull hides their legs
    if (crew) { figure(gg, crew.helmsman, t, -3.0 * SAIL, -0.34 * SAIL, m, on); figure(gg, crew.passenger, t, -1.75 * SAIL, -0.14 * SAIL, m, on); }
    melt(gg, S.land3.sail, t, 0, 0, SAIL); gg.restore();
  };
  g.save(); g.beginPath(); g.rect(0, sy + 1, W, 18); g.clip(); g.globalAlpha = 0.26; place(g, sx + Math.sin(t * 1.7) * 0.7, sy + 1.6, 1, -0.4, () => sailer(g)); g.restore();
  g.save(); g.beginPath(); g.rect(0, 0, W, sy + 2.2); g.clip(); place(g, sx, sy, 1, 1, () => sailer(g)); g.restore(); // the oar goes into the water, not over it
  g.strokeStyle = 'rgba(255,246,214,.55)'; g.lineWidth = 0.55; for (let i = 0; i < 3; i++) { const u = frac(t * 0.2 + i / 3); g.globalAlpha = (1 - u) * 0.7; g.beginPath(); g.moveTo(sx - 40 - u * 44, sy + 2.4 + u * 2); g.quadraticCurveTo(sx - 26 - u * 34, sy + 3.2 + u * 2, sx + 30 - u * 22, sy + 2.8 + u); g.stroke(); } g.globalAlpha = 1;
  // The nouka: hull, man, their broken reflection and a wake.
  const span = W + 260, base = ((W * (W < 900 ? 0.72 : 0.36) + t * 5.4) % span) - 90, bob = Math.sin(t * 1.25) * 0.5, y = HZ + 21;
  const boat = (gg) => { gg.save(); gg.rotate(Math.sin(t * 1.25 + 0.6) * 0.008); if (crew) figure(gg, crew.boatman, t, -2.35 * NOUKA, -0.16 * NOUKA, NOUKA * 1.04, { shadow: false }); if (crew) figure(gg, crew.passenger2, t + 1.3, 1.75 * NOUKA, -0.13 * NOUKA, NOUKA * 1.04, { shadow: false }); figure(gg, S.land3.nouka, 0, 0, 0, NOUKA, { shadow: false }); gg.restore(); };
  const surge = Math.sin(TAU * (frac(t / 5.2) - 0.34)) * 2.6, x = base + surge + par * 5;
  g.save(); g.beginPath(); g.rect(0, y + 3, W, 14); g.clip(); g.globalAlpha = 0.3; place(g, x + Math.sin(t * 2) * 0.6, y + 4, 1, -0.42, () => boat(g)); g.restore();
  g.strokeStyle = 'rgba(255,246,214,.6)'; g.lineWidth = 0.7; for (let i = 0; i < 4; i++) { const u = frac(t * 0.22 + i / 4); g.globalAlpha = (1 - u) * 0.8; g.beginPath(); g.moveTo(x - 38 - u * 60, y + 5.4 + u * 4); g.quadraticCurveTo(x - 20 - u * 44, y + 7 + u * 3.6, x + 30 - u * 24, y + 6.4 + u * 1.4); g.stroke(); } g.globalAlpha = 1;
  place(g, x, y + bob, 1, 1, () => boat(g));
  g.restore();
}
