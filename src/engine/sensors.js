// Field sensors (IoT): what a node in the field measures, how its readings are checked before anyone sees them, and
// the field snapshot an officer reads in Field in 3D. Pure, no React, no network. The device firmware is
// firmware/agros-field-node (ESP32), the receiving endpoint api/sensors.js, the demo simulator simulateNode() below.
//
// A node sends one JSON message per interval, signed with HMAC-SHA256 under its own key (api/sensors.js checks it):
//   { "d": "<device id>", "n": <counter, rises by 1 each message>, "t": <unix seconds>,
//     "r": { "vwc_raw": <ADC>, "soil_t": °C, "air_t": °C, "rh": %, "tips": <rain-gauge tips since last>,
//            "dist_cm": <ultrasonic distance to the water or soil>, "ec": dS/m, "bat": V } }
// The field station (firmware/agros-field-station) also sends "vwc" (% from its RS485 probe), "vwc2_raw" and "soil_t2"
// (30 cm), "ph", "lux", "wind" and "gust" (m/s), "wdir" (degrees the wind comes from) and "leaf" (% wet), split over two
// messages. Every field of "r" is optional: a node reports what it carries.
//
// Honest scope: a reading is a measurement at one point of the field, by a low-cost sensor; it is labelled SENSOR,
// and DEMO when it comes from the simulator. Calibration matters: capacitive soil-moisture probes need a dry and a wet
// reading in this field's own soil (calibrateVwc); the default is a generic two-point line, marked as such.

export const QUANTITIES = {
  vwc: { unit: '%', bn: 'মাটির আর্দ্রতা', en: 'Soil moisture', min: 0, max: 60, maxStepPerHour: 15, stuckHours: 24 },
  soil_t: { unit: '°C', bn: 'মাটির তাপমাত্রা', en: 'Soil temperature', min: -5, max: 60, maxStepPerHour: 6, stuckHours: 12 },
  air_t: { unit: '°C', bn: 'বাতাসের তাপমাত্রা', en: 'Air temperature', min: -5, max: 50, maxStepPerHour: 8, stuckHours: 6 },
  rh: { unit: '%', bn: 'আর্দ্রতা (বাতাস)', en: 'Humidity', min: 0, max: 100, maxStepPerHour: 40, stuckHours: 12 },
  rain: { unit: 'mm', bn: 'বৃষ্টি', en: 'Rain', min: 0, max: 150, maxStepPerHour: 150, stuckHours: null },
  water_cm: { unit: 'cm', bn: 'জমিতে পানির গভীরতা', en: 'Standing water', min: 0, max: 60, maxStepPerHour: 15, stuckHours: 48 },
  ec: { unit: 'dS/m', bn: 'লবণাক্ততা', en: 'Salinity', min: 0, max: 25, maxStepPerHour: 4, stuckHours: 48 },
  vwc2: { unit: '%', bn: 'মাটির আর্দ্রতা (৩০ সেমি)', en: 'Soil moisture (30 cm)', min: 0, max: 60, maxStepPerHour: 15, stuckHours: 96 },
  soil_t2: { unit: '°C', bn: 'মাটির তাপমাত্রা (৩০ সেমি)', en: 'Soil temperature (30 cm)', min: -5, max: 50, maxStepPerHour: 4, stuckHours: 48 },
  ph: { unit: '', bn: 'মাটির পিএইচ (ধারণা)', en: 'Soil pH (rough)', min: 3, max: 10, maxStepPerHour: 1, stuckHours: null },
  lux: { unit: 'lux', bn: 'আলো', en: 'Light', min: 0, max: 200000, maxStepPerHour: Infinity, stuckHours: 24 },
  wind: { unit: 'm/s', bn: 'বাতাস', en: 'Wind', min: 0, max: 60, maxStepPerHour: Infinity, stuckHours: 48 },
  gust: { unit: 'm/s', bn: 'দমকা বাতাস', en: 'Gust', min: 0, max: 80, maxStepPerHour: Infinity, stuckHours: 48 },
  wdir: { unit: '°', bn: 'বাতাস আসছে যেদিক থেকে', en: 'Wind from', min: 0, max: 360, maxStepPerHour: Infinity, stuckHours: null },
  leaf: { unit: '%', bn: 'পাতার ভেজা ভাব', en: 'Leaf wetness', min: 0, max: 100, maxStepPerHour: Infinity, stuckHours: null },
  lat: { unit: '°', bn: 'অক্ষাংশ', en: 'Latitude', min: -90, max: 90, maxStepPerHour: Infinity, stuckHours: null },
  lon: { unit: '°', bn: 'দ্রাঘিমাংশ', en: 'Longitude', min: -180, max: 180, maxStepPerHour: Infinity, stuckHours: null },
  bat: { unit: 'V', bn: 'ব্যাটারি', en: 'Battery', min: 2.8, max: 4.4, maxStepPerHour: 0.5, stuckHours: null },
};

// Generic capacitive probe on a 12-bit ESP32 ADC: about 2900 in dry air-dried soil, 1300 in saturated soil (assumption;
// replace with this field's own two readings, see calibrateVwc).
export const DEFAULT_VWC_CAL = { dryRaw: 2900, wetRaw: 1300, dryVwc: 5, wetVwc: 45, generic: true };
export const RAIN_MM_PER_TIP = 0.2; // common tipping-bucket size (assumption; set per gauge)
export const STALE_FACTOR = 2.5; // a node is "quiet" after 2.5 of its intervals without a message
export const CLOCK_SKEW_S = 600;

/** Two-point calibration from readings taken in this field's own soil, dry and wet (with their measured VWC). */
export function calibrateVwc({ dryRaw, wetRaw, dryVwc = 5, wetVwc = 45 }) {
  if (!Number.isFinite(dryRaw) || !Number.isFinite(wetRaw) || dryRaw === wetRaw) throw new Error('calibrateVwc: two different raw readings are needed');
  return { dryRaw, wetRaw, dryVwc, wetVwc, generic: false };
}
export const vwcFromRaw = (raw, cal = DEFAULT_VWC_CAL) => cal.dryVwc + ((raw - cal.dryRaw) * (cal.wetVwc - cal.dryVwc)) / (cal.wetRaw - cal.dryRaw);

/** Check a message's shape (not its signature: that needs the device key, on the server). Returns { ok, error?, msg }. */
export function parseMessage(body) {
  let m;
  try { m = typeof body === 'string' ? JSON.parse(body) : body; } catch { return { ok: false, error: 'not JSON' }; }
  if (!m || typeof m !== 'object') return { ok: false, error: 'not an object' };
  if (!/^[A-Za-z0-9_-]{3,32}$/.test(String(m.d ?? ''))) return { ok: false, error: 'bad device id' };
  if (!Number.isInteger(m.n) || m.n < 0) return { ok: false, error: 'bad counter' };
  if (!Number.isInteger(m.t) || m.t < 1_600_000_000) return { ok: false, error: 'bad time' };
  if (!m.r || typeof m.r !== 'object') return { ok: false, error: 'no readings' };
  const r = {};
  for (const k of ['vwc_raw', 'vwc', 'vwc2_raw', 'soil_t', 'soil_t2', 'ph', 'air_t', 'rh', 'tips', 'dist_cm', 'ec', 'lux', 'wind', 'gust', 'wdir', 'leaf', 'lat', 'lon', 'bat']) {
    if (m.r[k] == null) continue;
    const v = Number(m.r[k]);
    if (!Number.isFinite(v)) return { ok: false, error: `bad ${k}` };
    if (k === 'lat' && (v < -90 || v > 90)) return { ok: false, error: 'bad lat' };
    if (k === 'lon' && (v < -180 || v > 180)) return { ok: false, error: 'bad lon' };
    r[k] = v;
  }
  return { ok: true, msg: { d: m.d, n: m.n, t: m.t, r } };
}

/**
 * Raw message → measured values in units, using the device's own setup:
 * device = { id, vwcCal?, vwc2Cal? (the 30 cm probe), mmPerTip?, mountCm? (ultrasonic height above the soil surface) }.
 */
export function toValues(msg, device = {}) {
  const r = msg.r, v = {};
  if (r.vwc_raw != null) v.vwc = vwcFromRaw(r.vwc_raw, device.vwcCal ?? DEFAULT_VWC_CAL);
  if (r.vwc != null) v.vwc = r.vwc; // a probe that reports percent itself
  if (r.vwc2_raw != null) v.vwc2 = vwcFromRaw(r.vwc2_raw, device.vwc2Cal ?? DEFAULT_VWC_CAL);
  for (const k of ['soil_t', 'soil_t2', 'ph', 'air_t', 'rh', 'ec', 'lux', 'wind', 'gust', 'wdir', 'leaf', 'lat', 'lon', 'bat']) if (r[k] != null) v[k] = r[k];
  if (r.tips != null) v.rain = r.tips * (device.mmPerTip ?? RAIN_MM_PER_TIP);
  if (r.dist_cm != null && Number.isFinite(device.mountCm)) v.water_cm = Math.max(0, device.mountCm - r.dist_cm);
  return v;
}

/**
 * Check a device's message history (oldest first, each { n, t, values }) and flag every value:
 *   S1_RANGE   outside what the sensor or the place can give
 *   S2_STUCK   the same value for longer than that quantity normally stays still
 *   S3_SPIKE   a jump faster than the quantity can change
 *   S6_REPLAY  a counter that did not rise (an old message sent again)
 *   S7_CLOCK   a time in the future
 * Returns the history with `flags` on each message ({ [quantity]: [rule ids] } plus `msg` for message-level rules).
 */
export function checkHistory(history, { now = Date.now() } = {}) {
  const out = [];
  const lastGood = {};
  let lastN = -1;
  for (const h of history) {
    const flags = { msg: [] };
    if (h.n <= lastN) flags.msg.push('S6_REPLAY');
    if (h.t * 1000 > now + CLOCK_SKEW_S * 1000) flags.msg.push('S7_CLOCK');
    lastN = Math.max(lastN, h.n);
    for (const [k, val] of Object.entries(h.values)) {
      const q = QUANTITIES[k];
      if (!q) continue;
      const f = [];
      if (val < q.min || val > q.max) f.push('S1_RANGE');
      const prev = lastGood[k];
      if (prev && !f.length) {
        const hours = Math.max((h.t - prev.t) / 3600, 1 / 60);
        if (k !== 'rain' && Math.abs(val - prev.v) / hours > q.maxStepPerHour && Math.abs(val - prev.v) > q.maxStepPerHour / 2) f.push('S3_SPIKE');
        if (q.stuckHours && val === prev.v && (h.t - prev.since) / 3600 > q.stuckHours) f.push('S2_STUCK');
      }
      if (!f.length || f.every((x) => x === 'S2_STUCK')) {
        lastGood[k] = { v: val, t: h.t, since: prev && prev.v === val ? prev.since : h.t };
      }
      if (f.length) flags[k] = f;
    }
    out.push({ ...h, flags });
  }
  return out;
}

const usable = (h, k) => !h.flags.msg.length && !h.flags[k];

/**
 * The officer's view of one node: the latest usable value of each quantity, its age, rain summed over the last 24 h,
 * and whether the node has gone quiet (S4_STALE). `checked` is the output of checkHistory.
 */
export function nodeSnapshot(device, checked, { now = Date.now(), intervalS = 900 } = {}) {
  const last = checked.at(-1);
  const ageS = last ? Math.round(now / 1000 - last.t) : null;
  const quiet = ageS == null || ageS > STALE_FACTOR * intervalS;
  const values = {};
  for (const k of Object.keys(QUANTITIES)) {
    if (k === 'rain') continue;
    // Messages that failed a message-level check are skipped. If the newest reading of k is stuck, the sensor is
    // not trusted at all (an older value would hide that it stopped); a single out-of-range or spiking reading falls
    // back to the last one that passed.
    const seen = [...checked].reverse().filter((x) => x.values[k] != null && !x.flags.msg.length);
    if (seen[0]?.flags[k]?.includes('S2_STUCK')) continue;
    const h = seen.find((x) => !x.flags[k]);
    if (h) values[k] = { v: round(h.values[k], k), ageS: Math.round(now / 1000 - h.t) };
  }
  const dayAgo = now / 1000 - 86400;
  const rainMsgs = checked.filter((x) => x.t >= dayAgo && x.values.rain != null && usable(x, 'rain'));
  if (rainMsgs.length) values.rain = { v: round(rainMsgs.reduce((a, x) => a + x.values.rain, 0), 'rain'), ageS: Math.round(now / 1000 - rainMsgs.at(-1).t), window: '24h' };
  const problems = [...new Set(checked.slice(-12).flatMap((x) => [...x.flags.msg, ...Object.entries(x.flags).filter(([k]) => k !== 'msg').flatMap(([k, f]) => f.map((r) => `${r}:${k}`))]))];
  if (quiet) problems.unshift('S4_STALE');
  return {
    id: device.id, name: device.name ?? device.id, lat: device.lat, lon: device.lon,
    values, ageS, quiet, problems,
    calibrated: !!device.vwcCal && !device.vwcCal.generic,
    tags: [device.demo ? 'DEMO' : 'SENSOR'],
  };
}

const round = (v, k) => (k === 'bat' || k === 'ec' ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10);

/**
 * Sensor against the app's water balance (engine/fieldwater.js): soil moisture measured vs the model's root-zone
 * depletion. Returns null when either is missing, else { agree, text } — a disagreement is a reason to check the
 * probe or the irrigation record, not proof either one is wrong.
 */
export function compareWithModel(snapshotValues, { modelDry = null } = {}, cal = DEFAULT_VWC_CAL) {
  const vwc = snapshotValues?.vwc?.v;
  if (vwc == null || modelDry == null) return null;
  const mid = (cal.dryVwc + cal.wetVwc) / 2;
  const sensorDry = vwc < mid - 5, sensorWet = vwc > mid + 5;
  if (modelDry && sensorWet) return { agree: false, text: { bn: 'হিসাবে মাটি শুকনো, কিন্তু সেন্সরে ভেজা: সেচ দেওয়া হয়েছে কি না বা সেন্সর ঠিক আছে কি না দেখুন।', en: 'The water balance says dry, the sensor says wet: check whether the field was irrigated, or the probe.' } };
  if (!modelDry && sensorDry) return { agree: false, text: { bn: 'হিসাবে পানি আছে, কিন্তু সেন্সরে মাটি শুকনো: মাঠে গিয়ে দেখার মতো।', en: 'The water balance says moist, the sensor says dry: worth a look in the field.' } };
  return { agree: true, text: { bn: 'সেন্সর আর পানির হিসাব একই কথা বলছে।', en: 'The sensor and the water balance agree.' } };
}

// ---- where to put nodes and where to sample (also the robot's / drone's route) --------------------------------
/** Is (x, y) inside the ring (field metres)? */
function inside(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/**
 * `count` points spread over the field (stratified grid, then the cell centres that fall inside, nudged inside when
 * needed), for sensor nodes or soil samples. `field` is engine/field3d.js fieldInMetres(); points are in its metres.
 */
export function spreadPoints(field, count = 5, { marginM = 2 } = {}) {
  if (!field?.ring?.length || count < 1) return [];
  const { box, ring } = field;
  const w = box.maxX - box.minX, h = box.maxY - box.minY;
  for (let g = Math.ceil(Math.sqrt(count)); g < 60; g++) {
    const pts = [];
    for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
      const x = box.minX + ((i + 0.5) * w) / g, y = box.minY + ((j + 0.5) * h) / g;
      if (inside(x, y, ring) && [[marginM, 0], [-marginM, 0], [0, marginM], [0, -marginM]].every(([dx, dy]) => inside(x + dx, y + dy, ring))) pts.push([x, y]);
    }
    if (pts.length >= count) {
      // take `count` of them evenly through the list, so they spread over the whole field
      return Array.from({ length: count }, (_, k) => pts[Math.floor(((k + 0.5) * pts.length) / count)]);
    }
  }
  return [];
}

/** Visit order for points (nearest next, from the one closest to `start`), with the path length in metres. */
export function routeOrder(points, start = [0, 0]) {
  const left = points.map((p, i) => ({ p, i }));
  const order = [];
  let cur = start, len = 0;
  while (left.length) {
    let bi = 0, bd = Infinity;
    left.forEach((q, k) => { const d = Math.hypot(q.p[0] - cur[0], q.p[1] - cur[1]); if (d < bd) { bd = d; bi = k; } });
    const [q] = left.splice(bi, 1);
    order.push(q.i); len += bd; cur = q.p;
  }
  return { order, lengthM: Math.round(len * 10) / 10 };
}

/**
 * A soil-sampling or survey mission for a ground robot or a small drone: the points in route order, in lat/lon,
 * as a QGroundControl .plan (MAVLink waypoints; altitude in metres above take-off) that the office can load and check
 * before any flight. `unproject(x, y)` turns field metres back into [lat, lon]. Flying a drone needs the operator's
 * own permission from the civil aviation authority; this only writes the route.
 */
export function missionPlan(points, unproject, { altM = 15, holdS = 5, home = null } = {}) {
  const { order, lengthM } = routeOrder(points);
  const ll = order.map((i) => unproject(points[i][0], points[i][1]));
  const items = ll.map(([lat, lon], k) => ({
    type: 'SimpleItem', doJumpId: k + 1, autoContinue: true, command: 16, frame: 3,
    params: [holdS, 0, 0, null, Number(lat.toFixed(7)), Number(lon.toFixed(7)), altM], AMSLAltAboveTerrain: null, Altitude: altM, AltitudeMode: 1,
  }));
  const h = home ?? ll[0] ?? [0, 0];
  return {
    lengthM, stops: ll.map(([lat, lon], k) => ({ k: k + 1, lat, lon })),
    plan: {
      fileType: 'Plan', version: 1, groundStation: 'Agros (route only, check before flying)',
      mission: { version: 2, firmwareType: 12, vehicleType: 2, cruiseSpeed: 5, hoverSpeed: 3, plannedHomePosition: [h[0], h[1], 0], items },
      geoFence: { version: 2, circles: [], polygons: [] }, rallyPoints: { version: 2, points: [] },
    },
  };
}

// ---- demo node (clearly labelled DEMO, never shown as a measurement) ------------------------------------------
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * A made-up node's last `hours` of messages, every `intervalS`, shaped like a real day (warm afternoons, humid nights,
 * soil drying until a rain shower). Deterministic for a seed. For the demo and the tests only.
 */
export function simulateNode({ id = 'DEMO-1', seed = 1, hours = 48, intervalS = 900, now = Date.now(), tmax = 32, tmin = 24, paddy = false, coastal = false } = {}) {
  const r = prng(seed), msgs = [];
  const steps = Math.floor((hours * 3600) / intervalS);
  let vwc = 30 + r() * 8, water = paddy ? 5 + r() * 3 : 0, bat = 4.1;
  const rainAt = Math.floor(steps * (0.3 + r() * 0.4));
  for (let s = 0; s <= steps; s++) {
    const t = Math.floor(now / 1000) - (steps - s) * intervalS;
    const hourBd = ((t / 3600 + 6) % 24 + 24) % 24;
    const day = Math.sin(((hourBd - 9) / 24) * 2 * Math.PI);
    const air = (tmax + tmin) / 2 + ((tmax - tmin) / 2) * day + (r() - 0.5) * 0.6;
    const rainy = s >= rainAt && s < rainAt + 6;
    const tips = rainy ? Math.round(2 + r() * 10) : 0;
    vwc = Math.min(44, Math.max(8, vwc - 0.02 * Math.max(0, day) * 3 + tips * 0.35));
    water = paddy ? Math.max(0, water - 0.01 + tips * 0.02) : 0;
    bat = Math.max(3.3, bat - 0.0004);
    const raw = DEFAULT_VWC_CAL.dryRaw + ((vwc - DEFAULT_VWC_CAL.dryVwc) * (DEFAULT_VWC_CAL.wetRaw - DEFAULT_VWC_CAL.dryRaw)) / (DEFAULT_VWC_CAL.wetVwc - DEFAULT_VWC_CAL.dryVwc);
    msgs.push({ d: id, n: s, t, r: {
      vwc_raw: Math.round(raw), soil_t: Math.round((air - 2 + day * -1.5) * 10) / 10, air_t: Math.round(air * 10) / 10,
      rh: Math.round(Math.min(99, 82 - 14 * day + (rainy ? 12 : 0))), tips,
      ...(paddy ? { dist_cm: Math.round((30 - water) * 10) / 10 } : {}),
      ...(coastal ? { ec: Math.round((2.5 + r() * 0.4) * 100) / 100 } : {}),
      bat: Math.round(bat * 100) / 100 } });
  }
  return msgs;
}
