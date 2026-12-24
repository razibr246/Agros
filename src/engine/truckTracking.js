// Live truck tracking: where a booked truck is on its road route, how fast it is going, when it will arrive, and whether
// the signal is fresh, from GPS pings sent by the driver's phone (or, for the sample drivers, simulated pings that are
// labelled so). Pure and tested (truckTracking.test.js); the map and the phone's GPS are in components/truck/LiveTrack.jsx
// and supply/trackBus.js.
//
// What it does with each ping:
//   - checks it: a real place in or near Bangladesh, newer than the last ping, GPS accuracy no worse than MAX_ACC_M, and
//     no jump faster than MAX_KMH from the last good ping (a bad fix is kept out, and counted);
//   - snaps it to the road route (nearest point on the polyline, searched near the last match first, so a long route stays
//     cheap) and measures how far it is from the road;
//   - keeps progress along the route from going backwards on GPS jitter (only a real reversal of more than BACK_KM counts);
//   - smooths the speed (exponential average over route km per hour) and raises events: left, halfway, nearly there,
//     arrived, off the route, back on the route.
// Its numbers:
//   ETA       km left ÷ a blend of the truck's own smoothed speed and the cited 19 km/h average (World Bank 2020, in
//             exchange.js), trusting the truck's own speed more as it covers more road (fully after BLEND_KM); a range of
//             ±25 % is shown with it, since a truck's speed swings with traffic and ferries.
//   status    live (last ping < LIVE_S old), stale (< LOST_S), lost (older); none before the first ping.
//   stopped   moving slower than STOP_KMH between fixes for STOP_MIN minutes or more.
// A position is a GPS fix only when it came from the driver's phone (source 'gps'); simulated ones say 'sim'.
import { TRUCK_KMH } from './exchange.js';

export const TRACK = {
  MAX_ACC_M: 250,      // worse GPS fixes are dropped
  MAX_KMH: 100,        // faster jumps between fixes are impossible for a loaded truck on Bangladesh roads
  BACK_KM: 0.3,        // smaller backward moves along the route are GPS jitter
  OFF_ROUTE_KM: 1,     // further from the road than this is off the route...
  OFF_ROUTE_PINGS: 2,  // ...for this many fixes in a row
  LIVE_S: 90,
  LOST_S: 600,
  STOP_KMH: 3,
  STOP_MIN: 10,
  NEAR_KM: 10,
  ARRIVE_KM: 0.5,
  BLEND_KM: 20,
  EWMA: 0.35,
  KEEP: 400,           // fixes kept for the trail
  ETA_SPREAD: 0.25,
};

const R = 6371;
const rad = (d) => (d * Math.PI) / 180;
function kmBetween(a, b) {
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// A route ready for snapping: its points, the km at each point, the total.
export function routeIndex(path) {
  const pts = (path ?? []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (pts.length < 2) throw new Error('a route needs at least two points');
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + kmBetween(pts[i - 1], pts[i]));
  return { path: pts, cum, total: cum.at(-1) };
}

// The point `km` along the route.
export function pointAt(idx, km) {
  const k = Math.max(0, Math.min(idx.total, km));
  let lo = 0, hi = idx.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (idx.cum[mid] <= k) lo = mid; else hi = mid; }
  const seg = idx.cum[hi] - idx.cum[lo];
  const t = seg > 0 ? (k - idx.cum[lo]) / seg : 0;
  const a = idx.path[lo], b = idx.path[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

// Nearest point on one segment, in a flat projection around the ping (fine at road-segment scale).
function onSegment(a, b, p) {
  const kx = Math.cos(rad(p[0])) * 111.32, ky = 110.574;
  const ax = (a[1] - p[1]) * kx, ay = (a[0] - p[0]) * ky, bx = (b[1] - p[1]) * kx, by = (b[0] - p[0]) * ky;
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
  const x = ax + dx * t, y = ay + dy * t;
  return { t, off: Math.hypot(x, y) };
}

// Where a fix lies on the route: km along it, km off it, and the segment (to start the next search from).
export function snap(idx, p, hint = null, window = 40) {
  const best = { km: 0, offKm: Infinity, seg: 0 };
  const scan = (from, to) => {
    for (let i = Math.max(0, from); i < Math.min(idx.path.length - 1, to); i++) {
      const s = onSegment(idx.path[i], idx.path[i + 1], p);
      if (s.off < best.offKm) { best.offKm = s.off; best.km = idx.cum[i] + (idx.cum[i + 1] - idx.cum[i]) * s.t; best.seg = i; }
    }
  };
  if (hint != null) scan(hint - window, hint + window);
  if (hint == null || best.offKm > TRACK.OFF_ROUTE_KM) scan(0, idx.path.length - 1);
  return best;
}

export const emptyTrack = () => ({ pings: [], rejected: 0, km: 0, seg: null, speedKmh: null, offStreak: 0, offRoute: false, slowSince: null, events: [], startKm: null });

const ev = (track, kind, at, extra = {}) => ({ ...track, events: [...track.events, { kind, at, ...extra }] });

// Add one fix. Returns { track, ok, why } — `why` names the reason a fix was kept out.
export function addPing(track, idx, ping) {
  const lat = Number(ping?.lat), lon = Number(ping?.lon), t = Date.parse(ping?.at);
  const no = (why) => ({ track: { ...track, rejected: track.rejected + 1 }, ok: false, why });
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 19 || lat > 28 || lon < 86 || lon > 94) return no('place');
  if (!Number.isFinite(t)) return no('time');
  const acc = ping.accuracyM == null ? null : Number(ping.accuracyM);
  if (acc != null && !(acc <= TRACK.MAX_ACC_M)) return no('accuracy');
  const last = track.pings.at(-1);
  if (last && t <= Date.parse(last.at)) return no('old');
  if (last) {
    const h = (t - Date.parse(last.at)) / 3600e3;
    if (kmBetween([last.lat, last.lon], [lat, lon]) / h > TRACK.MAX_KMH) return no('jump');
  }
  const s = snap(idx, [lat, lon], track.seg);
  let next = { ...track, seg: s.seg };
  const off = s.offKm > TRACK.OFF_ROUTE_KM;
  // progress never slides back on jitter (a real reversal of more than BACK_KM is followed), and holds while off the road
  let km = s.km;
  if (last && (off || (km < track.km && km > track.km - TRACK.BACK_KM))) km = track.km;
  if (last) {
    const h = (t - Date.parse(last.at)) / 3600e3;
    const v = Math.max(0, (km - track.km) / h);
    next.speedKmh = track.speedKmh == null ? v : track.speedKmh + TRACK.EWMA * (v - track.speedKmh);
    next.slowSince = v < TRACK.STOP_KMH ? (track.slowSince ?? last.at) : null; // the speed between these two fixes, not the smoothed one, so a stop shows at once
  }
  next.offStreak = off ? track.offStreak + 1 : 0;
  if (!track.offRoute && next.offStreak >= TRACK.OFF_ROUTE_PINGS) { next.offRoute = true; next = ev(next, 'off_route', ping.at, { offKm: Math.round(s.offKm * 10) / 10 }); }
  else if (track.offRoute && !off) { next.offRoute = false; next = ev(next, 'back_on_route', ping.at); }
  if (!last) { next.startKm = km; next = ev(next, 'first_fix', ping.at); }
  const before = track.km, total = idx.total;
  if (last && before < total / 2 && km >= total / 2) next = ev(next, 'halfway', ping.at);
  if (total - km <= TRACK.NEAR_KM && total > TRACK.NEAR_KM && !track.events.some((e) => e.kind === 'near')) next = ev(next, 'near', ping.at);
  if (total - km <= TRACK.ARRIVE_KM && !track.events.some((e) => e.kind === 'arrived')) next = ev(next, 'arrived', ping.at);
  next.km = km;
  const fix = { at: new Date(t).toISOString(), lat, lon, accuracyM: acc, km: Math.round(km * 1000) / 1000, offKm: Math.round(s.offKm * 1000) / 1000, source: ping.source === 'gps' ? 'gps' : 'sim' };
  next.pings = [...track.pings, fix].slice(-TRACK.KEEP);
  return { track: next, ok: true };
}

export const addPings = (track, idx, pings) => pings.reduce((tr, p) => addPing(tr, idx, p).track, track);

// What the page shows at `now`.
export function trackStatus(track, idx, now) {
  const last = track.pings.at(-1);
  const total = idx.total;
  if (!last) return { mode: 'none', km: 0, kmLeft: total, share: 0, total, events: track.events, rejected: track.rejected };
  const ageS = Math.max(0, (Date.parse(now) - Date.parse(last.at)) / 1000);
  const mode = ageS < TRACK.LIVE_S ? 'live' : ageS < TRACK.LOST_S ? 'stale' : 'lost';
  const km = track.km, kmLeft = Math.max(0, total - km);
  const covered = Math.max(0, km - (track.startKm ?? 0));
  const w = Math.min(1, covered / TRACK.BLEND_KM);
  const own = track.speedKmh ?? TRUCK_KMH;
  // a stopped truck is still expected to move on at the usual speed; ETA does not stretch to infinity
  const speed = Math.max(5, (track.slowSince ? TRUCK_KMH : own) * w + TRUCK_KMH * (1 - w));
  const arrived = kmLeft <= TRACK.ARRIVE_KM;
  const hours = arrived ? 0 : kmLeft / speed;
  const base = Date.parse(mode === 'live' ? now : last.at);
  const etaAt = (h) => new Date(base + h * 3600e3).toISOString();
  const stoppedMin = track.slowSince ? Math.round((Date.parse(last.at) - Date.parse(track.slowSince)) / 60000) : 0;
  return {
    mode, ageS: Math.round(ageS), km, kmLeft, total, share: total ? Math.min(1, km / total) : 0,
    point: [last.lat, last.lon], onRoute: pointAt(idx, km), accuracyM: last.accuracyM, source: last.source,
    speedKmh: track.speedKmh == null ? null : Math.round(track.speedKmh * 10) / 10,
    stopped: stoppedMin >= TRACK.STOP_MIN, stoppedMin,
    offRoute: track.offRoute, arrived,
    etaHours: hours, eta: etaAt(hours),
    etaRange: arrived ? [etaAt(0), etaAt(0)] : [etaAt(hours * (1 - TRACK.ETA_SPREAD)), etaAt(hours * (1 + TRACK.ETA_SPREAD))],
    trail: track.pings.map((p) => [p.lat, p.lon]),
    events: track.events, rejected: track.rejected,
  };
}

// A driver's phone shares its place only while the trip is live; never before payment or after delivery.
export const SHARE_STATES = new Set(['paid', 'at_pickup', 'loaded', 'on_road']);
export const mayShare = (booking) => SHARE_STATES.has(booking?.state);

// Seeded random numbers, so a simulated trip looks the same on every screen and every reload.
function rng(seed) {
  let a = 0;
  for (const ch of String(seed)) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) + 1) | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// A sample driver's simulated drive: 10-minute stretches at 10–32 km/h (around the cited 19 km/h), one stop of
// 6–12 minutes somewhere in the first half, and GPS scatter of a few metres. Returns the km along the route at time t
// (hours since leaving) — the same for any t on any screen.
export function simulatedKm(idx, seed, hours) {
  const r = rng(seed);
  const stopAt = 0.15 + r() * 0.3, stopH = (6 + r() * 6) / 60;
  let km = 0, h = 0, stopped = false;
  while (h < hours && km < idx.total) {
    const v = 10 + r() * 22;
    const len = Math.min(1 / 6, hours - h);
    if (!stopped && km >= idx.total * stopAt) {
      stopped = true;
      const s = Math.min(stopH, hours - h);
      h += s;
      continue;
    }
    km = Math.min(idx.total, km + v * len);
    h += len;
  }
  return km;
}

// Simulated fixes between two times, every `everyS` seconds (source 'sim'), all in the drive's own clock. A page that
// plays the drive faster for the demo maps its clock to this one (and says so).
export function simulatedPings(idx, { seed, leftAt, from, to, everyS = 20 }) {
  const out = [];
  const t0 = Date.parse(leftAt);
  const start = Math.max(t0, Math.ceil((Date.parse(from ?? leftAt) - t0) / (everyS * 1000)) * everyS * 1000 + t0);
  for (let t = start; t <= Date.parse(to); t += everyS * 1000) {
    const r = rng(`${seed}:${t}`); // scatter depends on the fix's time only, so any window gives the same fixes
    const km = simulatedKm(idx, seed, (t - t0) / 3600e3);
    const [lat, lon] = pointAt(idx, km);
    const j = 0.00012; // ~13 m
    out.push({ at: new Date(t).toISOString(), lat: lat + (r() - 0.5) * j, lon: lon + (r() - 0.5) * j, accuracyM: Math.round(6 + r() * 14), source: 'sim' });
    if (km >= idx.total) break;
  }
  return out;
}

// A sample driver's way to the pickup is played faster, so that the truck a demo books is there in about APPROACH_S
// seconds; the page says how much faster. SupplyProvider waits the same time before it marks the truck as arrived.
export const APPROACH_S = 40;
export const approachSpeedup = (km) => Math.max(1, Math.round((km / TRUCK_KMH) * 3600 / APPROACH_S));
