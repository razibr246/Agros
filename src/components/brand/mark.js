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
// They rise from one clump, so they read as one plant; the left ear crosses the sun's edge, the others hang in the sky.
export const STALKS = [
  { stem: [[38.8, 52.4], [36.2, 40.4], [34.2, 29.6]], ear: [[34.2, 29.6], [39.6, 25.4], [42.2, 36.6]], nodes: 6 },
  { stem: [[40, 52.6], [39.4, 37.6], [44.4, 24.6]], ear: [[44.4, 24.6], [51.4, 22.4], [52.6, 35.8]], nodes: 7 },
  { stem: [[41.2, 52.6], [45.2, 42.4], [50.6, 35.2]], ear: [[50.6, 35.2], [56.4, 34.2], [57, 44.6]], nodes: 5 },
];
export const SUN = { cx: 24, cy: 25.4, r: 13.2 };
export const CLUMP = [40, 52.6];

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
export const BIRD = {
  farWing: 'M 0.6 -0.5 C 1 -2.8 0.6 -4.8 -0.6 -6.4 C 1.4 -5.4 2.6 -3.2 2.6 -0.8 Z',
  tail: 'M -2.4 0.4 L -8.2 -2.6 L -8.6 -1 L -7.6 0.2 L -8.2 1.8 Z',
  body: 'M -3 0.5 C -1.4 -1.5 2 -1.7 3.6 -0.6 C 2.8 1.3 0.2 2.2 -3 0.5 Z',
  belly: 'M -1.8 0.8 C 0 1.7 2 1.3 3.2 0.1 C 1.9 0.4 0 0.5 -1.8 0.8 Z',
  head: { cx: 3.7, cy: -0.9, r: 1.5 },
  beak: 'M 5 -1.25 L 6.9 -0.85 L 5.1 -0.45 Z',
  wing: 'M -0.4 -0.4 C -1.8 -3.6 -4.6 -6.4 -9 -7.6 C -6.4 -5.4 -4.4 -3.2 -2.6 0.4 C -1.8 0.4 -1 0.2 -0.4 -0.4 Z',
  bar: 'M -1.6 -1.2 C -3 -3.2 -4.8 -4.9 -7 -6',
};
export const BIRDS = [
  { x: 44.6, y: 13.8, s: 0.94, r: -12 },
  { x: 54.2, y: 19.4, s: 0.68, r: -6 },
];

// The mark's <defs> and shapes as SVG strings; `p` prefixes every id so several marks can share a page.
export function markParts(p = 'ag') {
  const C = COLORS;
  const defs = `<linearGradient id="${p}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.green}"/><stop offset=".6" stop-color="${C.greenDeep}"/><stop offset="1" stop-color="${C.greenNight}"/></linearGradient>`
    + `<radialGradient id="${p}aura" cx=".42" cy=".42" r=".6"><stop offset="0" stop-color="${C.goldLight}" stop-opacity=".22"/><stop offset=".55" stop-color="${C.gold}" stop-opacity=".06"/><stop offset="1" stop-color="${C.greenNight}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="${p}rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".5" stop-color="${C.gold}" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>`
    + `<radialGradient id="${p}sun" cx=".38" cy=".34" r=".72"><stop offset="0" stop-color="${C.redLight}"/><stop offset=".55" stop-color="${C.red}"/><stop offset="1" stop-color="${C.redDeep}"/></radialGradient>`
    + `<linearGradient id="${p}field" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".4" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDeep}"/></linearGradient>`
    + `<linearGradient id="${p}leafg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6e88f"/><stop offset="1" stop-color="#4f9a3c"/></linearGradient>`
    + `<linearGradient id="${p}grain" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".6" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldDeep}"/></linearGradient>`
    + `<radialGradient id="${p}glow"><stop offset="0" stop-color="${C.redLight}" stop-opacity=".55"/><stop offset=".5" stop-color="${C.gold}" stop-opacity=".2"/><stop offset="1" stop-color="${C.gold}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="${p}stem" x1="0" y1="24" x2="0" y2="53" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.goldLight}"/><stop offset=".55" stop-color="${C.gold}"/><stop offset="1" stop-color="#b9861a"/></linearGradient>`
    + `<linearGradient id="${p}light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `<clipPath id="${p}clip"><rect width="64" height="64" rx="15"/></clipPath>`;

  // Village tree lines on both horizons, then the ripe field: a low rolling hill with its rows curving across it.
  const field = `<g class="lg-field" clip-path="url(#${p}clip)">`
    + `<path d="M -2 50 C 1 46.6 4.4 47.8 7 46 C 9.4 44.4 11.8 46.4 14.4 45.4 C 17 44.2 19.4 46.2 21.6 46.4 L 21.6 49 L -2 51 Z M 48 47.6 C 50.4 45.4 52.8 46.8 55 45.6 C 57.6 44.2 60 45.8 66 45.2 L 66 49.6 L 48 49 Z" fill="${C.greenNight}" fill-opacity=".9"/>`
    + `<path d="M -2 50.4 C 14 45.6 34 45.4 66 48.6 L 66 66 L -2 66 Z" fill="url(#${p}field)"/>`
    + `<path d="M -2 55.6 C 16 51.6 38 51.4 66 54.4 M -2 61.4 C 18 57.8 40 57.6 66 60.2" fill="none" stroke="${C.goldDeep}" stroke-width=".9" stroke-opacity=".42" stroke-linecap="round"/>`
    + `<path d="M -2 58.4 C 17 54.6 39 54.4 66 57.2" fill="none" stroke="${C.goldLight}" stroke-width=".6" stroke-opacity=".5"/>`
    + `<path d="M -2 50.4 C 14 45.6 34 45.4 66 48.6" fill="none" stroke="${C.goldLight}" stroke-width=".9"/>`
    + `</g>`;

  // A tuft of paddy leaves round the clump: one upright behind the stems, one to each side.
  const [kx, ky] = CLUMP;
  const leaves = `<g class="lg-leaves">`
    + `<path d="M ${kx + 0.2} ${ky} C ${kx - 0.6} ${ky - 6.6} ${kx - 0.2} ${ky - 11.6} ${kx + 2} ${ky - 16.8} C ${kx + 1} ${ky - 11.2} ${kx + 1.2} ${ky - 6.2} ${kx + 1.6} ${ky + 0.2} Z" fill="#3f8a33"/>`
    + `<path d="M ${kx - 0.4} ${ky} C ${kx - 5} ${ky - 6.1} ${kx - 9.6} ${ky - 9.1} ${kx - 15.4} ${ky - 10.4} C ${kx - 10.2} ${ky - 7.8} ${kx - 6.2} ${ky - 4.2} ${kx - 2.4} ${ky + 0.6} Z" fill="url(#${p}leafg)"/>`
    + `<path d="M ${kx + 1} ${ky + 0.2} C ${kx + 5.6} ${ky - 4.2} ${kx + 10} ${ky - 6} ${kx + 15.6} ${ky - 5.8} C ${kx + 10.6} ${ky - 4.4} ${kx + 6.6} ${ky - 2} ${kx + 3.2} ${ky + 1.2} Z" fill="url(#${p}leafg)" fill-opacity=".95"/>`
    + `</g>`;

  const stalks = STALKS.map((st, i) => {
    const [a, c, b] = st.stem, [ea, ec, eb] = st.ear;
    const g = grainsOf(st).map((q) => `<ellipse cx="${q.cx}" cy="${q.cy}" rx="${q.rx}" ry="${q.ry}" transform="rotate(${q.rot} ${q.cx} ${q.cy})"/>`).join('');
    return `<g class="lg-stalk lg-stalk--${i + 1}">`
      + `<path d="M ${a} Q ${c} ${b} Q ${ec} ${eb}" fill="none" stroke="url(#${p}stem)" stroke-width="1.7" stroke-linecap="round"/>`
      + `<g class="lg-ear" fill="url(#${p}grain)" stroke="${C.goldEdge}" stroke-width=".28">${g}</g></g>`;
  }).join('');

  const birds = BIRDS.map((b, i) => `<g class="lg-bird lg-bird--${i + 1}" transform="translate(${b.x} ${b.y}) rotate(${b.r}) scale(${b.s})">`
    + `<g class="lg-bird-in">`
    + `<path class="lg-wing lg-wing--far" d="${BIRD.farWing}" fill="#6b6052" fill-opacity=".85"/>`
    + `<path d="${BIRD.tail}" fill="${C.ink}"/>`
    + `<path d="${BIRD.body}" fill="${C.ink}"/>`
    + `<path d="${BIRD.belly}" fill="${C.cream}"/>`
    + `<circle cx="${BIRD.head.cx}" cy="${BIRD.head.cy}" r="${BIRD.head.r}" fill="${C.ink}"/>`
    + `<circle cx="${r1(BIRD.head.cx + 0.55)}" cy="${r1(BIRD.head.cy - 0.35)}" r=".32" fill="${C.cream}"/>`
    + `<path d="${BIRD.beak}" fill="${C.goldLight}"/>`
    + `<path class="lg-wing" d="${BIRD.wing}" fill="${C.ink}"/>`
    + `<path d="${BIRD.bar}" fill="none" stroke="${C.cream}" stroke-width="1.05" stroke-linecap="round"/>`
    + `</g></g>`).join('');

  const shapes = `<circle class="lg-glow" cx="${SUN.cx}" cy="${SUN.cy}" r="22" fill="url(#${p}glow)"/>`
    + `<circle class="lg-sun" cx="${SUN.cx}" cy="${SUN.cy}" r="${SUN.r}" fill="url(#${p}sun)"/>`
    + field + leaves + stalks + birds;
  return { defs, shapes };
}

// The same mark reduced for 16–32 px (favicon): sun, field and one bold paddy ear; birds and fine rows drop out.
export function markPartsSmall(p = 'ag') {
  const C = COLORS;
  const { defs } = markParts(p);
  const ear = { ear: [[42.6, 22], [53.6, 18.4], [54.4, 39.4]], nodes: 4 };
  const g = grainsOf(ear).map((q) => `<ellipse cx="${q.cx}" cy="${q.cy}" rx="${r1(q.rx * 2.3)}" ry="${r1(q.ry * 1.8)}" transform="rotate(${q.rot} ${q.cx} ${q.cy})"/>`).join('');
  const shapes = `<circle cx="22" cy="25" r="14.6" fill="url(#${p}sun)"/>`
    + `<path d="M -2 50 C 14 45 34 45 66 48.4 L 66 66 L -2 66 Z" fill="url(#${p}field)" clip-path="url(#${p}clip)"/>`
    + `<path d="M 40 53 Q 39.2 37 42.6 22 Q 53 19 54.2 37" fill="none" stroke="url(#${p}stem)" stroke-width="3.6" stroke-linecap="round"/>`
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
