// Land, sky, plants and birds of the paddy landscape, painted on a 2D canvas. Anything that does not move is painted
// once into a sprite or a backdrop; anything that bends in the wind is drawn from the wind at its own place.
import { clamp, lerp, hash } from '../../../engine/motion.js';
import { TAU } from './motion.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, k) => { const p = hex(a), q = hex(b); return `#${p.map((v, i) => Math.round(lerp(v, q[i], clamp(k))).toString(16).padStart(2, '0')).join('')}`; };
export const alpha = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
export const HAZE = '#e9d9a6';

// A sprite: w×h scene units painted at k device pixels per unit, with its origin at (ox, oy).
export function sprite(w, h, k, ox, oy, paint) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k));
  const g = c.getContext('2d');
  g.scale(k, k); g.translate(ox, oy); g.lineCap = 'round'; g.lineJoin = 'round';
  paint(g);
  return { c, w, h, ox, oy };
}
export const stamp = (g, s) => g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);

// ---------- paddy ----------
// One long blade: rises, bows over under its own weight, and gives to the wind (dx at its tip).
export function blade(g, x, y, ang, len, w, droop, dx) {
  const mx = x + ang * len * 0.42 + dx * 0.35, my = y - len * 0.74;
  const tx = x + ang * len + dx, ty = y - len * (0.98 - droop) + Math.abs(dx) * 0.22;
  g.beginPath(); g.moveTo(x - w * 0.5, y);
  g.quadraticCurveTo(mx - w * 0.75, my, tx, ty);
  g.quadraticCurveTo(mx + w * 0.75, my + w * 1.1, x + w * 0.5, y);
  g.fill();
}

// A hill of ripe rice as it stands in one row: the rendered hill (land.json `hill`, frame i), greyed by distance, darkened
// near the foot of the picture, or lit where a gust turns its ears to the sun.
export const HILL = 50; // scene units to a metre of a hill at size 1
export function hillSprite(land, k, i, { haze = 0, dark = 0, light = 0, m = HILL } = {}) {
  const h = land?.hill; if (!h) return sprite(1, 1, k, 0, 0, () => {});
  const s = m / h.ppm, w = h.w * s, t = h.h * s, f = i % h.n;
  return sprite(w, t, k, h.ox * s, h.oy * s, (g) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(h.img, (f % h.cols) * h.w, Math.floor(f / h.cols) * h.h, h.w, h.h, -h.ox * s, -h.oy * s, w, t);
    g.globalCompositeOperation = 'source-atop';
    const wash = (c, a) => { if (a > 0) { g.globalAlpha = a; g.fillStyle = c; g.fillRect(-h.ox * s, -h.oy * s, w, t); } };
    wash(HAZE, haze); wash('#0a1d13', dark);
    if (light) { g.globalCompositeOperation = 'soft-light'; wash('#ffe9a8', light); g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(h.img, (f % h.cols) * h.w, Math.floor(f / h.cols) * h.h, h.w, h.h, -h.ox * s, -h.oy * s, w, t); }
  });
}
// The same hill bending in the wind: drawn in slices from the foot up, each leaning a little more than the one below; the
// ears follow a moment after the stems (wLate).
const SLICES = 7;
export function drawHill(g, s, x, y, size, w, wLate, grow) {
  if (grow <= 0.01) return;
  const kx = s.c.width / s.w, ky = s.c.height / s.h, foot = s.oy, H = foot, bend = (h) => (w + (wLate - w) * h) * H * 0.30 * h ** 1.8;
  g.save(); g.translate(x, y); g.scale(size, size * grow * (1 - Math.min(0.12, w * w * 0.05)));
  for (let i = -1; i < SLICES; i++) { // the first is what hangs below the foot
    const h0 = i < 0 ? 0 : i / SLICES, h1 = (i + 1) / SLICES, y0 = i < 0 ? 0 : -h0 * H, top = i < 0 ? 0 : -h1 * H, low = i < 0 ? s.h - foot : y0;
    const b0 = i < 0 ? 0 : bend(h0), b1 = i < 0 ? 0 : bend(h1), sh = i < 0 ? 0 : (b1 - b0) / (y0 - top), over = i < 0 ? 0 : 0.5;
    g.save(); g.transform(1, 0, -sh, 1, b0 + sh * y0, 0);
    g.drawImage(s.c, 0, (top + foot) * ky, s.c.width, (low - top + over) * ky, -s.ox, top, s.w, low - top + over); g.restore();
  }
  g.restore();
}

// ---------- backdrops ----------
export function paintSky(g, L) {
  const { W, H, hz, sunX, sunY } = L;
  // First the page's own pale tone, solid before the strip leaves the section it overlaps, so that edge never shows.
  const pale = g.createLinearGradient(0, 0, 0, 58); pale.addColorStop(0, 'rgba(238,243,235,0)'); pale.addColorStop(0.5, 'rgba(238,243,235,.6)'); pale.addColorStop(1, 'rgba(240,243,233,1)');
  g.fillStyle = pale; g.fillRect(0, 0, W, hz + 14);
  const s = g.createLinearGradient(0, 0, 0, hz + 10);
  s.addColorStop(0, 'rgba(246,238,210,0)'); s.addColorStop(0.4, 'rgba(248,229,178,.42)'); s.addColorStop(0.78, 'rgba(250,206,132,.78)'); s.addColorStop(1, 'rgba(246,184,108,.94)');
  g.fillStyle = s; g.fillRect(0, 0, W, hz + 14);
  const r = Math.min(W * 0.5, H * 1.5), glow = g.createRadialGradient(sunX, sunY, 4, sunX, sunY, r);
  glow.addColorStop(0, 'rgba(255,246,206,.98)'); glow.addColorStop(0.09, 'rgba(255,224,146,.72)'); glow.addColorStop(0.32, 'rgba(255,190,102,.27)'); glow.addColorStop(1, 'rgba(255,180,96,0)');
  // The glow is cut to the sky's own fade, so the strip has no hard upper edge on the page.
  g.save(); g.fillStyle = glow; g.fillRect(0, 0, W, hz + 14);
  g.globalCompositeOperation = 'destination-in';
  const cut = g.createLinearGradient(0, 0, 0, 58); cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, '#000');
  g.fillStyle = cut; g.fillRect(0, 0, W, H); g.restore();
  const d = g.createRadialGradient(sunX - 2, sunY - 3, 1, sunX, sunY, 19); d.addColorStop(0, '#fffdf0'); d.addColorStop(0.62, '#ffeaa8'); d.addColorStop(0.92, '#ffcb68'); d.addColorStop(1, 'rgba(255,196,96,0)');
  g.fillStyle = d; g.beginPath(); g.arc(sunX, sunY, 19, 0, TAU); g.fill();
}

export const puff = (k, color) => sprite(40, 40, k, 20, 20, (g) => { const f = g.createRadialGradient(0, 0, 0, 0, 0, 20); f.addColorStop(0, alpha(color, 0.55)); f.addColorStop(1, alpha(color, 0)); g.fillStyle = f; g.fillRect(-20, -20, 40, 40); });
