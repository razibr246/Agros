// The harvest crew: real rigged people (MakeHuman bodies, CC0) posed, dressed and lit in Blender and rendered to loops
// of frames by `npm run paddy:crew` (scripts/build/paddy_crew.*). Each loop is one sheet in public/art/paddy/, listed
// with its size, timing and walking speed in crew.json. Here they are only loaded and drawn.
import { hash } from '../../../engine/motion.js';
import { frac } from './motion.js';
import { mix } from './nature.js';
import SHEETS from './crew.json';
import LAND from './land.json';
export { SHEETS };

// Loads the sheets for a screen that shows `k` device pixels to a scene unit. Resolves to { carrier: {...}, ... }; a
// sheet that cannot be had leaves out only that person, never the others.
// On a narrow strip there is no room for the second carrier, head load and cutters.
export const loadCrew = (k, { narrow = false } = {}) => load(narrow ? Object.fromEntries(Object.entries(SHEETS).filter(([w]) => !/^(carrier|headload|cutter|cutwoman)2$/.test(w))) : SHEETS, '', k);
// The country itself, from the same light: the far bank, palms, boats, egrets, hills of rice, clouds (npm run paddy:land).
export const loadLand = (k) => load(LAND, 'land-', k);

function load(sheets, prefix, k, base = import.meta.env?.BASE_URL ?? './') {
  const size = k > 1.4 && !navigator.connection?.saveData ? 'l' : 's';
  return Promise.allSettled(Object.entries(sheets).map(async ([name, c]) => {
    const img = new Image(); img.decoding = 'async'; img.src = `${base}art/paddy/${prefix}${name}-${size}.webp`;
    await img.decode();
    // Kept as a bitmap: left as images, there is more here than the browser keeps unpacked, and it unpacked them again every frame (3 frames a second).
    return [name, { ...c, ...c[size], img: window.createImageBitmap ? await createImageBitmap(img) : img }];
  })).then((all) => Object.fromEntries(all.filter((r) => r.status === 'fulfilled').map((r) => r.value)));
}

// Gives the memory of a set of sheets back.
export const release = (set) => { for (const c of Object.values(set ?? {})) c.img.close?.(); };

// Draws one person with their feet at (x, y), `m` scene units to the metre, and returns where their hand is (for a kite
// string). The low sun throws their shadow away from itself: lx is +1 when it is to the right.
export function figure(g, c, t, x, y, m, { flip = false, lx = 1, shadow = true } = {}) {
  if (!c) return null;
  const i = Math.floor(frac(t / c.T) * c.n) % c.n, s = m / c.ppm;
  if (c.go) x += c.go[i] * m * (flip ? -1 : 1); // a cutter steps on during the round
  g.save(); g.translate(x, y);
  if (shadow) {
    const w = m * (c.wide ?? 0.3), f = g.createLinearGradient(lx * w * 0.6, 0, -lx * w * 3.6, 0);
    f.addColorStop(0, 'rgba(30,30,12,.42)'); f.addColorStop(0.3, 'rgba(30,30,12,.3)'); f.addColorStop(1, 'rgba(30,30,12,0)');
    g.fillStyle = f; g.beginPath(); g.ellipse(-lx * w * 1.3, 1.1, w * 2.2, 2.5, 0, 0, Math.PI * 2); g.fill();
  }
  g.save(); if (flip) g.scale(-1, 1);
  g.drawImage(c.img, (i % c.cols) * c.w, Math.floor(i / c.cols) * c.h, c.w, c.h, -c.ox * s, -c.oy * s, c.w * s, c.h * s);
  g.restore(); g.restore();
  const h = c.string?.[i];
  return h ? [x + h[0] * m * (flip ? -1 : 1), y - h[1] * m] : null;
}

// A slow loop with few frames (a palm in the wind): each frame melts into the next, so it never ticks.
export function melt(g, c, t, x, y, m) {
  if (!c) return;
  const step = c.T / c.n, f = frac(t / step), a = g.globalAlpha;
  figure(g, c, t, x, y, m, { shadow: false }); g.globalAlpha = a * f; figure(g, c, t + step, x, y, m, { shadow: false }); g.globalAlpha = a;
}

export const straw = (i) => mix('#a87a2e', '#ffe7a6', hash(i));
