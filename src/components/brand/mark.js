// The Agros mark: a Bangladesh harvest. On the flag's bottle-green field, the flag's red sun rises (set towards the
// hoist, as on the flag) behind three ripe paddy ears (ধান) bending under their grain over a golden field, while two
// doyel (দোয়েল, the national bird) fly across. No letterform.
//
// One source for every copy of the mark: BrandMark.jsx renders it, and scripts/build/brand/write_mark.mjs writes it into
// public/icon.svg, the boot splash in index.html and scripts/build/brand/icons.html (PNG icons, og-image.png).
// Plain JS on a 64-unit grid so the browser and Node both run it. Class names (lg-*) drive the motion in mark.css.

export const COLORS = {
  green: '#006a4e', greenDeep: '#00412f', greenNight: '#002a1f', // Bangladesh flag green and two darker steps
  red: '#f42a41', redDeep: '#c41a31', redLight: '#ff5b68', // flag red
  gold: '#f6c445', goldLight: '#ffe38f', goldDeep: '#d89412', goldEdge: '#9c6a05', // ripe paddy
  leaf: '#8fd46b', cream: '#fff7e6', ink: '#14110d',
};

const r1 = (n) => Math.round(n * 100) / 100;

// A quadratic Bézier and its tangent angle (degrees) at t.
const qp = (a, c, b, t) => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t ** 2 * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t ** 2 * b[1],
];
const qa = (a, c, b, t) => {
  const dx = 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0]);
  const dy = 2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
};

// Three stalks: stem from the ground to the neck, then the ear droops from the neck to its tip.
export const STALKS = [
  { stem: [[28.8, 54], [27.8, 41.5], [30.6, 31]], ear: [[30.6, 31], [36.8, 28.6], [38.4, 40.6]], nodes: 6 },
  { stem: [[33.6, 54], [33.8, 39.5], [39.6, 27.6]], ear: [[39.6, 27.6], [47.2, 26], [48, 40.8]], nodes: 7 },
  { stem: [[38.2, 54], [40.6, 44.4], [46.4, 37.4]], ear: [[46.4, 37.4], [53, 36.4], [53.6, 47.2]], nodes: 5 },
];

// Grains sit in pairs along the ear, tipped outwards, largest near the neck and smaller towards the tip, plus one at the tip.
function grainsOf({ ear: [a, c, b], nodes }) {
  const out = [];
  const add = (t, side, k) => {
    const [x, y] = qp(a, c, b, t), ang = qa(a, c, b, t), n = ((ang + 90) * Math.PI) / 180, s = (1 - 0.3 * t) * k;
    out.push({ cx: r1(x + Math.cos(n) * 1.05 * side * s), cy: r1(y + Math.sin(n) * 1.05 * side * s), rx: r1(1.15 * s), ry: r1(2.3 * s), rot: r1(ang + 90 - side * 30) });
  };
  for (let i = 0; i < nodes; i++) {
    const t = 0.14 + (0.78 * i) / (nodes - 1);
    add(t, -1, 1); add(t + 0.05, 1, 1);
  }
  add(1, 0, 0.9);
  return out;
}

// A doyel in flight, facing right, centred on its body; scaled and placed by BIRDS. Black head, back, wings and long
// tail, a white bar across the wing and a white belly, as the magpie-robin has.
const BIRD = {
  farWing: 'M 0.4 -0.6 C 0.6 -3.4 -0.2 -6 -1.8 -8.2 C 0.8 -6.8 2.4 -4 2.4 -0.9 Z',
  tail: 'M -2.4 0.4 L -8.2 -2.6 L -8.6 -1 L -7.6 0.2 L -8.2 1.8 Z',
  body: 'M -3 0.5 C -1.4 -1.5 2 -1.7 3.6 -0.6 C 2.8 1.3 0.2 2.2 -3 0.5 Z',
  belly: 'M -1.8 0.8 C 0 1.7 2 1.3 3.2 0.1 C 1.9 0.4 0 0.5 -1.8 0.8 Z',
  head: { cx: 3.7, cy: -0.9, r: 1.5 },
  beak: 'M 5 -1.25 L 6.9 -0.85 L 5.1 -0.45 Z',
  wing: 'M -0.4 -0.4 C -1.8 -3.6 -4.6 -6.4 -9 -7.6 C -6.4 -5.4 -4.4 -3.2 -2.6 0.4 C -1.8 0.4 -1 0.2 -0.4 -0.4 Z',
  bar: 'M -1.6 -1.2 C -3 -3.2 -4.8 -4.9 -7 -6',
};
export const BIRDS = [
  { x: 45.4, y: 13.2, s: 1.14, r: -14 },
  { x: 55.2, y: 20.6, s: 0.8, r: -8 },
];

// The mark's <defs> and shapes as SVG strings; `p` prefixes every id so several marks can share a page.
export function markParts(p = 'ag') {
  const C = COLORS;
  const defs = `<linearGradient id="${p}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.green}"/><stop offset=".6" stop-color="${C.greenDeep}"/><stop offset="1" stop-color="${C.greenNight}"/></linearGradient>`
    + `<radialGradient id="${p}aura" cx=".42" cy=".42" r=".6"><stop offset="0" stop-color="${C.goldLight}" stop-opacity=".22"/><stop offset=".55" stop-color="${C.gold}" stop-opacity=".06"/><stop offset="1" stop-color="${C.greenNight}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="${p}rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".5" stop-color="${C.gold}" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>`
    + `<radialGradient id="${p}sun" cx=".38" cy=".34" r=".72"><stop offset="0" stop-color="${C.redLight}"/><stop offset=".55" stop-color="${C.red}"/><stop offset="1" stop-color="${C.redDeep}"/></radialGradient>`
    + `<linearGradient id="${p}field" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".45" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDeep}"/></linearGradient>`
    + `<linearGradient id="${p}grain" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".6" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDeep}"/></linearGradient>`
    + `<radialGradient id="${p}glow"><stop offset="0" stop-color="${C.redLight}" stop-opacity=".5"/><stop offset=".45" stop-color="${C.gold}" stop-opacity=".16"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="${p}stem" x1="0" y1="26" x2="0" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".55" stop-color="${C.gold}"/><stop offset="1" stop-color="#b9861a"/></linearGradient>`
    + `<linearGradient id="${p}light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `<clipPath id="${p}clip"><rect width="64" height="64" rx="15"/></clipPath>`;

  // A village tree line on the horizon, then the ripe field with its rows running towards the viewer.
  const field = `<g class="lg-field" clip-path="url(#${p}clip)">`
    + `<path d="M -2 50.6 C 2 47.4 5 48.8 8 47.2 C 10.6 45.6 13 47.6 15.6 46.6 C 18.4 45.2 20.6 47.2 23.4 46.8 L 23.4 50 L -2 51.6 Z M 52 48.6 C 54.4 46.4 57 47.8 59.2 46.6 C 61.6 45.4 63.4 46.8 66 46.4 L 66 50.6 L 52 49.8 Z" fill="${C.greenNight}" fill-opacity=".85"/>`
    + `<path d="M -2 51.5 Q 20 45.2 66 50.2 L 66 66 L -2 66 Z" fill="url(#${p}field)"/>`
    + `<path d="M 30 48.6 L 8 66 M 33 48.4 L 24 66 M 36 48.4 L 40 66 M 39 48.6 L 56 66 M 26.6 48.9 L -4 64" fill="none" stroke="${C.goldDeep}" stroke-width=".7" stroke-opacity=".38" stroke-linecap="round"/>`
    + `<path d="M -2 51.5 Q 20 45.2 66 50.2" fill="none" stroke="${C.goldLight}" stroke-width=".8" stroke-opacity=".9"/>`
    + `</g>`;

  const leaves = `<g class="lg-leaves" fill="${C.leaf}">`
    + `<path d="M 31.2 53 C 26.4 47.6 21.6 44.8 15.2 43.6 C 21 46.2 25.4 49.4 29 54 Z"/>`
    + `<path d="M 36.4 53.4 C 40.4 49.4 44.6 47.8 50.6 47.8 C 45.4 49.2 41.6 51.4 38.6 54.4 Z" fill-opacity=".9"/>`
    + `<path d="M 29.8 53.4 C 25.8 49 21.4 46.2 16.6 44.4 M 37.4 53.8 C 41 50.4 44.8 48.6 49.4 48" fill="none" stroke="#4f9a3c" stroke-width=".35" stroke-opacity=".8"/>`
    + `</g>`;

  const stalks = STALKS.map((st, i) => {
    const [a, c, b] = st.stem, [ea, ec, eb] = st.ear;
    const g = grainsOf(st).map((q) => `<ellipse cx="${q.cx}" cy="${q.cy}" rx="${q.rx}" ry="${q.ry}" transform="rotate(${q.rot} ${q.cx} ${q.cy})"/>`).join('');
    return `<g class="lg-stalk lg-stalk--${i + 1}">`
      + `<path d="M ${a} Q ${c} ${b} Q ${ec} ${eb}" fill="none" stroke="url(#${p}stem)" stroke-width="1.6" stroke-linecap="round"/>`
      + `<g class="lg-ear" fill="url(#${p}grain)" stroke="${C.goldEdge}" stroke-width=".28">${g}</g></g>`;
  }).join('');

  const birds = BIRDS.map((b, i) => `<g class="lg-bird lg-bird--${i + 1}" transform="translate(${b.x} ${b.y}) rotate(${b.r}) scale(${b.s})">`
    + `<g class="lg-bird-in">`
    + `<path class="lg-wing lg-wing--far" d="${BIRD.farWing}" fill="#2b2620"/>`
    + `<path d="${BIRD.tail}" fill="${C.ink}"/>`
    + `<path d="${BIRD.body}" fill="${C.ink}"/>`
    + `<path d="${BIRD.belly}" fill="${C.cream}"/>`
    + `<circle cx="${BIRD.head.cx}" cy="${BIRD.head.cy}" r="${BIRD.head.r}" fill="${C.ink}"/>`
    + `<circle cx="${r1(BIRD.head.cx + 0.55)}" cy="${r1(BIRD.head.cy - 0.35)}" r=".32" fill="${C.cream}"/>`
    + `<path d="${BIRD.beak}" fill="${C.goldLight}"/>`
    + `<path class="lg-wing" d="${BIRD.wing}" fill="${C.ink}"/>`
    + `<path d="${BIRD.bar}" fill="none" stroke="${C.cream}" stroke-width="1.05" stroke-linecap="round"/>`
    + `</g></g>`).join('');

  const shapes = `<circle class="lg-glow" cx="25.6" cy="27.6" r="22" fill="url(#${p}glow)"/>`
    + `<circle class="lg-sun" cx="25.6" cy="27.6" r="13.4" fill="url(#${p}sun)"/>`
    + field + leaves + stalks + birds;
  return { defs, shapes };
}

// The same mark reduced for 16–32 px (favicon): sun, field and one bold paddy ear; birds and fine rows drop out.
export function markPartsSmall(p = 'ag') {
  const C = COLORS;
  const { defs } = markParts(p);
  const ear = { ear: [[33.4, 21], [46.4, 18.6], [47.6, 39]], nodes: 5 };
  const g = grainsOf(ear).map((q) => `<ellipse cx="${q.cx}" cy="${q.cy}" rx="${r1(q.rx * 2.1)}" ry="${r1(q.ry * 1.75)}" transform="rotate(${q.rot} ${q.cx} ${q.cy})"/>`).join('');
  const shapes = `<circle cx="24" cy="27" r="15" fill="url(#${p}sun)"/>`
    + `<path d="M -2 50 Q 22 42 66 48 L 66 66 L -2 66 Z" fill="url(#${p}field)" clip-path="url(#${p}clip)"/>`
    + `<path d="M 31 52 Q 30 36 34 22 Q 46 20 47.4 38" fill="none" stroke="url(#${p}stem)" stroke-width="3.4" stroke-linecap="round"/>`
    + `<g fill="url(#${p}grain)" stroke="${C.goldEdge}" stroke-width=".7">${g}</g>`;
  return { defs, shapes };
}

// The tile behind the mark: green, a warm glow round the sun, and a thin rim.
export function tile(p = 'ag', { rim = true, radius = 15 } = {}) {
  return `<rect width="64" height="64" rx="${radius}" fill="url(#${p}bg)"/><rect width="64" height="64" rx="${radius}" fill="url(#${p}aura)"/>`
    + `<rect width="64" height="64" rx="${radius}" fill="url(#${p}light)"/>`
    + (rim ? `<rect x=".6" y=".6" width="62.8" height="62.8" rx="${radius - 0.6}" fill="none" stroke="url(#${p}rim)" stroke-width="1.2"/>` : '');
}

// A complete, self-contained SVG (favicon, splash).
export function markSvg({ p = 'ag', title = 'Agros', cls = '', attrs = '' } = {}) {
  const { defs, shapes } = markParts(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${cls ? ` class="${cls}"` : ''}${attrs ? ` ${attrs}` : ''}>`
    + (title ? `<title>${title}</title>` : '') + `<defs>${defs}</defs>${tile(p)}${shapes}</svg>`;
}

// The small mark as a complete SVG (favicon at 16–32 px).
export function markSmallSvg({ p = 'as', title = 'Agros' } = {}) {
  const { defs, shapes } = markPartsSmall(p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` + (title ? `<title>${title}</title>` : '')
    + `<defs>${defs}</defs>${tile(p)}${shapes}</svg>`;
}
