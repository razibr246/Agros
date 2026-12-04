// The field in 3D (মাঠ ত্রিমাত্রিক): the pure part. A field's own boundary in metres, the planting layout for a row and
// plant spacing (how many hills or plants fit, and a thinned set of positions to draw), and the field's year: which crop
// is on the land on each day, from the season decision and the rotation plan, and how far it has grown.
// Idea from SeedWise's planting planner and rotation studio (github.com/AdribMahmud101/seedwise, Apache-2.0), rebuilt
// here on this app's own engines; no SeedWise code is used. Rendering lives in components/field3d/.

import { polygonsOf, equalAreaPlane } from './landgeom.js';
import { addDays, DAY } from './dates.js';

export const MAX_DRAWN = 2600; // plants drawn at most; beyond this the drawing spaces them out and says so
export const DEFAULT_BUND_M = 0.3; // assumption, editable on the page

// ---- the field in metres ----
const shoelace = (r) => r.reduce((a, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return a + x * y2 - x2 * y; }, 0) / 2;

/**
 * The largest part of a boundary (GeoJSON, [lon, lat]) as a ring in metres on an equal-area plane, centred on its own
 * centroid, counter-clockwise. Returns null without a usable boundary: the field is never drawn from its size alone.
 */
export function fieldInMetres(boundary) {
  const polys = boundary ? polygonsOf(boundary).filter((p) => p[0]?.length >= 3) : [];
  if (!polys.length) return null;
  const all = polys.flatMap((p) => p[0]);
  const lat0 = all.reduce((a, p) => a + p[1], 0) / all.length, lon0 = all.reduce((a, p) => a + p[0], 0) / all.length;
  const P = equalAreaPlane(lat0, lon0);
  const rings = polys.map((p) => p[0].map(([lon, lat]) => P([lat, lon])));
  let ring = rings.reduce((best, r) => (Math.abs(shoelace(r)) > Math.abs(shoelace(best)) ? r : best));
  if (ring.length > 3 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring = ring.slice(0, -1);
  if (shoelace(ring) < 0) ring = [...ring].reverse();
  const A = shoelace(ring);
  let cx = 0, cy = 0;
  ring.forEach(([x, y], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; const k = x * y2 - x2 * y; cx += (x + x2) * k; cy += (y + y2) * k; });
  cx /= 6 * A; cy /= 6 * A;
  ring = ring.map(([x, y]) => [x - cx, y - cy]);
  const edges = ring.map((a, i) => { const b = ring[(i + 1) % ring.length]; return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  // Field metres ↔ lat/lon, for things placed in the field (sensor nodes, sampling points). The inverse is two Newton
  // steps on the projection, exact to well under a millimetre at field scale.
  const toXY = (lat, lon) => { const [x, y] = P([lat, lon]); return [x - cx, y - cy]; };
  const toLatLon = (x, y) => {
    let lat = lat0, lon = lon0;
    for (let k = 0; k < 3; k++) {
      const [x0, y0] = toXY(lat, lon), e = 1e-6;
      const [xa, ya] = toXY(lat + e, lon), [xb, yb] = toXY(lat, lon + e);
      const a = (xa - x0) / e, b = (xb - x0) / e, c = (ya - y0) / e, d = (yb - y0) / e, det = a * d - b * c;
      const dx = x - x0, dy = y - y0;
      lat += (d * dx - b * dy) / det; lon += (-c * dx + a * dy) / det;
    }
    return [lat, lon];
  };
  return { ring, areaM2: A, perimeterM: edges.reduce((a, e) => a + e.len, 0), edges, box, span: Math.max(box.maxX - box.minX, box.maxY - box.minY), parts: polys.length, toXY, toLatLon };
}

export function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function edgeDistance(x, y, ring) {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return d;
}

// ---- planting ----
// Crops the planner offers. Only rice has a sourced spacing (a cited BRRI passage); for the others the starting value
// is an assumption the farmer sets to their own, and the page says so.
export const PLANT_KINDS = {
  rice: { bn: 'ধানের গোছা', en: 'Rice hills', rowCm: 25, plantCm: 15, cite: 'brri2022-t9-drought', unit: { bn: 'গোছা', en: 'hills' } },
  wheat: { bn: 'গমের সারি', en: 'Wheat rows', rowCm: 20, plantCm: 5, cite: null, unit: { bn: 'গাছ', en: 'plants' } },
  potato: { bn: 'আলুর সারি', en: 'Potato rows', rowCm: 60, plantCm: 25, cite: null, unit: { bn: 'গাছ', en: 'plants' } },
  mustard: { bn: 'সরিষার সারি', en: 'Mustard rows', rowCm: 30, plantCm: 8, cite: null, unit: { bn: 'গাছ', en: 'plants' } },
  pulse: { bn: 'ডালের সারি', en: 'Pulse rows', rowCm: 30, plantCm: 10, cite: null, unit: { bn: 'গাছ', en: 'plants' } },
};

/**
 * How a crop sits in the field: rows `rowCm` apart, plants `plantCm` apart along a row, rows along the field's longest
 * edge, nothing on the bund. `usablePct` takes off land not planted (paths, a pond corner). Counts are for the whole
 * net area; `positions` is a thinned grid for drawing (every `stride`-th row and plant) so the picture stays light.
 */
export function plantingLayout(field, { rowCm, plantCm, bundM = DEFAULT_BUND_M, usablePct = 100, maxDrawn = MAX_DRAWN } = {}) {
  if (!field || !(rowCm > 0) || !(plantCm > 0)) return null;
  const row = rowCm / 100, plant = plantCm / 100;
  const netM2 = Math.max(0, field.areaM2 - field.perimeterM * bundM + Math.PI * bundM * bundM) * Math.max(0, Math.min(100, usablePct)) / 100;
  const count = Math.floor(netM2 / (row * plant));
  const longest = field.edges.reduce((a, e) => (e.len > a.len ? e : a));
  const ang = Math.atan2(longest.b[1] - longest.a[1], longest.b[0] - longest.a[0]);
  const stride = Math.max(1, Math.ceil(Math.sqrt(count / maxDrawn)));
  const c = Math.cos(ang), s = Math.sin(ang);
  // Work in the field's own axes: u along the rows, v across them.
  const local = field.ring.map(([x, y]) => [x * c + y * s, -x * s + y * c]);
  const us = local.map((p) => p[0]), vs = local.map((p) => p[1]);
  const du = plant * stride, dv = row * stride;
  const positions = [];
  const clear = bundM + Math.min(du, dv) * 0.35;
  for (let v = Math.min(...vs) + dv / 2; v < Math.max(...vs); v += dv) {
    for (let u = Math.min(...us) + du / 2; u < Math.max(...us); u += du) {
      if (!pointInRing(u, v, local) || edgeDistance(u, v, local) < clear) continue;
      positions.push([u * c - v * s, u * s + v * c]);
      if (positions.length > maxDrawn * 1.6) break;
    }
  }
  const rows = Math.max(0, Math.round((Math.max(...vs) - Math.min(...vs) - 2 * bundM) / row));
  return { netM2, count, rows, stride, angle: ang, positions, drawnSpacing: { row: dv, plant: du } };
}

/**
 * The order plants are harvested in: 0 for the first plant cut, 1 for the last. Cutters work along the rows, a row at
 * a time across the field, so the order goes by row (across, v) then along it (u). `angle` is the row direction from
 * plantingLayout. A plant is shown cut once its order is below the stage's `cut`.
 */
export function cutOrder(positions, angle = 0) {
  if (!positions?.length) return new Float32Array(0);
  const c = Math.cos(angle), s = Math.sin(angle);
  const uv = positions.map(([x, y]) => [x * c + y * s, -x * s + y * c]);
  const vs = uv.map((p) => p[1]), us = uv.map((p) => p[0]);
  const v0 = Math.min(...vs), v1 = Math.max(...vs), u0 = Math.min(...us), u1 = Math.max(...us);
  const bandsN = Math.max(1, Math.min(8, Math.round((v1 - v0) / Math.max(1e-6, (u1 - u0) / 4)) || 4)); // swaths across the field
  const out = new Float32Array(positions.length);
  uv.forEach(([u, v], i) => {
    const sw = Math.min(bandsN - 1, Math.floor(((v - v0) / Math.max(1e-6, v1 - v0)) * bandsN));
    const along = (u - u0) / Math.max(1e-6, u1 - u0);
    out[i] = (sw + (sw % 2 ? 1 - along : along)) / bandsN; // back and forth, like a team working down then up
  });
  return out;
}

// ---- the field's year ----
const RICE = new Set(['boro', 'aus', 'aman']);
/** How a crop looks in the drawing: rice tufts, grain stalks, mustard, jute, tomato, a low pulse bush, or a leafy row crop. */
export function plantLook(cropId) {
  if (RICE.has(cropId)) return 'rice';
  if (cropId === 'wheat') return 'grain';
  if (cropId === 'mustard' || cropId === 'sesame') return 'flower';
  if (cropId === 'jute') return 'tall';
  if (cropId === 'tomato') return 'tomato';
  if (cropId === 'lentil' || cropId === 'mungbean') return 'pulse';
  return 'leafy';
}

/** Which planting layout a crop uses in the drawing (its spacing set in PLANT_KINDS). */
export function kindOfCrop(cropId) {
  if (RICE.has(cropId)) return 'rice';
  if (cropId === 'wheat') return 'wheat';
  if (cropId === 'potato' || cropId === 'tomato') return 'potato';
  if (cropId === 'mustard' || cropId === 'sesame') return 'mustard';
  return 'pulse';
}

const AMAN = { id: 'aman', name: { bn: 'আমন ধান', en: 'Aman rice' } };

/**
 * The bands of a year on this field: the crop chosen for this season (its sowing day to the end of its harvest window),
 * the rotation's next crop, and T. Aman from the upazila's radar transplanting day, with empty land between.
 * `harvestAfter` is the Aman cut window in days after transplanting (engine/outlook.js HARVEST_AFTER).
 */
export function yearBands({ chosen, rotation, harvestAfter = [95, 120] }) {
  if (!chosen?.t0 || !chosen?.hw) return [];
  const bands = [{ key: 'now', crop: chosen.crop, start: chosen.t0, end: chosen.hw.end, source: 'decision' }];
  const best = rotation?.best;
  if (best && best.sowT >= chosen.hw.end) bands.push({ key: 'next', crop: best.crop, start: best.sowT, end: best.endT, source: 'rotation' });
  if (rotation?.amanT) {
    const prev = bands.at(-1);
    const start = Math.max(rotation.amanT, prev.end + DAY);
    bands.push({ key: 'aman', crop: AMAN, start, end: addDays(start, Math.round((harvestAfter[0] + harvestAfter[1]) / 2)), source: rotation.amanMeasured ? 'radar' : 'calendar' });
  }
  return bands.filter((b) => b.end > b.start);
}

/**
 * "What if" year for another crop the season decision ranked (`option`: a decision row with crop, t0, hw): that crop
 * on its own sowing day and harvest window, then Aman as usual. The rotation's next crop is left out, because the
 * rotation was worked out for the farmer's own choice, not this one. Each band is marked `source: 'whatif'`.
 */
export function whatIfBands({ option, rotation, harvestAfter = [95, 120] }) {
  const b = yearBands({ chosen: option, rotation: { amanT: rotation?.amanT ?? null, amanMeasured: rotation?.amanMeasured }, harvestAfter });
  return b.map((x) => (x.key === 'now' ? { ...x, source: 'whatif' } : x));
}

/** The year the timeline shows: twelve months from the first day of the month the season's crop is sown. */
export function yearWindow(bands) {
  if (!bands.length) return null;
  const d = new Date(bands[0].start);
  const from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const to = Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), 1);
  const months = Array.from({ length: 12 }, (_, i) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1));
  return { from, to, months };
}

export const CUT_FROM = 0.94, CUT_TO = 0.99; // share of the season when cutting starts and ends (drawing only)
export const STUBBLE_DAYS = 30; // stubble stays about a month after a harvest, then the land is bare (drawing only)

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * What the field looks like on day `t`: the crop on it (or bare land), how far through its season it is, and the
 * drawing's dials: canopy height 0–1, ripeness 0–1, flowering 0–1, standing water (rice early on), and whether the land
 * is being prepared (the two weeks before a crop goes in) or is stubble after a harvest.
 */
export function stageAt(bands, t) {
  const band = bands.find((b) => t >= b.start && t <= b.end) ?? null;
  if (!band) {
    const nextBand = bands.find((b) => b.start > t);
    const last = [...bands].reverse().find((b) => b.end < t);
    return {
      band: null, progress: 0, canopy: 0, ripe: 0, flower: 0, head: 0, water: 0,
      prep: nextBand ? smooth(nextBand.start - 14 * DAY, nextBand.start, t) : 0,
      stubble: last && t - last.end < STUBBLE_DAYS * DAY ? 1 - smooth(STUBBLE_DAYS * 0.6 * DAY, STUBBLE_DAYS * DAY, t - last.end) : 0,
      look: null, nextBand, cut: 0,
    };
  }
  const p = (t - band.start) / (band.end - band.start);
  const look = plantLook(band.crop.id);
  const canopy = 0.12 + 0.88 * smooth(0, 0.6, p);
  const ripe = look === 'rice' || look === 'grain' ? smooth(0.68, 0.95, p)
    : look === 'tomato' ? smooth(0.55, 0.85, p) // fruit turns from green to red
      : look === 'leafy' ? 0.4 * smooth(0.8, 1, p) : smooth(0.8, 1, p);
  const flower = look === 'flower' ? smooth(0.3, 0.45, p) * (1 - smooth(0.7, 0.85, p)) : 0;
  const water = look === 'rice' ? 1 - smooth(0.7, 0.85, p) : 0; // rice stands in water until it is drained before harvest
  // Grain crops: the ears (panicles) come out at heading and bend over as the grain fills (drawing aid, as stageName).
  const head = look === 'rice' || look === 'grain' ? smooth(0.45, 0.62, p) : 0;
  // Harvest: the cut sweeps across the field along the rows in the last days of the season (0 = none cut, 1 = all).
  const cut = Math.max(0, Math.min(1, (p - CUT_FROM) / (CUT_TO - CUT_FROM)));
  const fruit = look === 'tomato' ? smooth(0.4, 0.55, p) : look === 'pulse' ? smooth(0.5, 0.7, p) : 0;
  return { band, progress: p, canopy, ripe, flower, head, water, fruit, cut, prep: 0, stubble: 0, look, nextBand: null };
}

/** Day of the season for the label ("day 42 of 115"). */
export const dayOfBand = (band, t) => Math.max(0, Math.round((t - band.start) / DAY)) + 1;
export const bandDays = (band) => Math.round((band.end - band.start) / DAY);

/**
 * A rough name for where the crop is in its season, from how far through it is (a drawing aid, not a growth-stage
 * measurement): seedling, growing, flowering (or heading), ripening, ready to cut.
 */
export function stageName(stage) {
  if (!stage?.band) return stage?.prep > 0.05 ? { id: 'prep', bn: 'জমি তৈরি', en: 'Preparing the land' }
    : stage?.stubble > 0.05 ? { id: 'stubble', bn: 'ফসল কাটার পর', en: 'After the harvest' } : { id: 'bare', bn: 'জমি খালি', en: 'Land empty' };
  const p = stage.progress;
  const grain = stage.look === 'rice' || stage.look === 'grain';
  if (p < 0.15) return { id: 'seedling', bn: 'চারা', en: 'Seedlings' };
  if (p < 0.45) return { id: 'growing', bn: 'বাড়ছে', en: 'Growing' };
  if (p < 0.7) return grain ? { id: 'heading', bn: 'শীষ বের হচ্ছে', en: 'Heading' } : { id: 'flowering', bn: 'ফুল আসছে', en: 'Flowering' };
  if (p < 0.92) return { id: 'ripening', bn: 'পাকছে', en: 'Ripening' };
  const lifted = stage.look === 'tomato' || stage.look === 'pulse' || stage.look === 'leafy';
  if (stage.cut >= 1) return lifted ? { id: 'harvested', bn: 'তোলা শেষ', en: 'Harvest in' } : { id: 'harvested', bn: 'কাটা শেষ, আঁটি বাঁধা', en: 'Cut and tied in sheaves' };
  if (stage.cut > 0) return lifted ? { id: 'harvesting', bn: 'ফসল তোলা চলছে', en: 'Harvesting' } : { id: 'harvesting', bn: 'কাটা চলছে', en: 'Cutting' };
  return { id: 'harvest', bn: 'কাটার সময়', en: 'Ready to cut' };
}

/**
 * This place's usual rain for each calendar month (mm), the average over the seasons of the NASA POWER record
 * (`clim.val('prec', t)`, mm/day). A month counts in a year only when every day has a value. Null without a record.
 */
export function monthlyRainNormal(clim, { firstYear = 2001, lastYear = 2025 } = {}) {
  if (!clim?.val) return null;
  const out = [];
  for (let m = 0; m < 12; m++) {
    const sums = [];
    for (let y = firstYear; y <= lastYear; y++) {
      const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      let sum = 0, ok = true;
      for (let d = 1; d <= days; d++) {
        const v = clim.val('prec', Date.UTC(y, m, d));
        if (v === null || v === undefined) { ok = false; break; }
        sum += v;
      }
      if (ok) sums.push(sum);
    }
    out.push(sums.length >= 5 ? { mm: sums.reduce((a, b) => a + b, 0) / sums.length, n: sums.length } : null);
  }
  return out.some(Boolean) ? out : null;
}

/** How hard the drawing rains for a month's usual rain: none under 30 mm, full by 350 mm (a drawing scale). */
export const rainIntensity = (mm) => (mm == null ? 0 : smooth(30, 350, mm));

// ---------------------------------------------------------------- the sun over the field

const RAD = Math.PI / 180;
/**
 * Where the sun is over a place at a moment (NOAA's solar position equations, accurate to well under a degree, which
 * is plenty for drawing shadows). Returns { altitude, azimuth } in degrees; azimuth from north, clockwise (90 = east).
 */
export function sunPosition(lat, lon, ms) {
  const jd = ms / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eqTime = 4 / RAD * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
    - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD)); // minutes
  const d = new Date(ms);
  const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const trueSolar = (((utcMin + eqTime + 4 * lon) % 1440) + 1440) % 1440;
  const ha = (trueSolar / 4 < 0 ? trueSolar / 4 + 180 : trueSolar / 4 - 180) * RAD;
  const cosZ = Math.sin(lat * RAD) * Math.sin(decl) + Math.cos(lat * RAD) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZ)));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat * RAD) - Math.tan(decl) * Math.cos(lat * RAD)) / RAD + 180;
  return { altitude: 90 - zen / RAD, azimuth: ((az % 360) + 360) % 360 };
}

export const BD_OFFSET_H = 6; // Bangladesh Standard Time, UTC+6, no daylight saving
/** The moment for a Bangladesh clock hour (0–24, decimals allowed) on the day of `ms`. */
export function atBdHour(ms, hour) {
  const local = new Date(ms + BD_OFFSET_H * 3600000);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + (hour - BD_OFFSET_H) * 3600000;
}
/** Sunrise and sunset (Bangladesh clock hours) for a place and day, found by stepping the sun's altitude. */
export function sunDay(lat, lon, ms) {
  let rise = null, set = null, prev = sunPosition(lat, lon, atBdHour(ms, 0)).altitude;
  for (let h = 0.1; h <= 24.001; h += 0.1) {
    const a = sunPosition(lat, lon, atBdHour(ms, h)).altitude;
    if (prev < -0.833 && a >= -0.833 && rise == null) rise = h;
    if (prev >= -0.833 && a < -0.833) set = h;
    prev = a;
  }
  return { rise, set };
}
const DIRS = { bn: ['উত্তর', 'উত্তর-পূর্ব', 'পূর্ব', 'দক্ষিণ-পূর্ব', 'দক্ষিণ', 'দক্ষিণ-পশ্চিম', 'পশ্চিম', 'উত্তর-পশ্চিম'], en: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] };
/** "south-east" etc. for an azimuth. */
export const directionName = (az, lang = 'en') => DIRS[lang][Math.round((((az % 360) + 360) % 360) / 45) % 8];
/** How long a plant's shadow is, as a multiple of its height (null at night). */
export const shadowRatio = (altitude) => (altitude > 0.5 ? 1 / Math.tan(altitude * RAD) : null);
