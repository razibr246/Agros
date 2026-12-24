// The live map of a trip two accounts agreed on (api/connect, kind 'truck'): who may share what, which position is kept,
// and who sees it. Pure and tested (liveTrip.test.js); the server (api/_track.js) re-checks every rule here.
//
// Rules: only the farmer or buyer who asked and the driver who agreed, and only while the request stands agreed. Each
// side's phone shares only after its owner turns it on. The driver sees where to load and unload, which the customer
// marks on the map; the customer sees the truck. A position is thrown away when the trip ends, or after KEEP_H hours.
import { TRACK } from './truckTracking.js';

export const LIVE = { KEEP_H: 24, BATCH: 30, TRAIL: 240, FUTURE_S: 120, OLD_MIN: 30, POLL_MS: 3000, SEND_MS: 4000, SHOWN_MIN: 10 };
// The trip as the driver moves it on. 'agreed' until the driver sets off.
export const PHASES = ['agreed', 'to_pickup', 'at_pickup', 'to_drop', 'at_drop'];
export const PHASE_WORD = {
  agreed: { bn: 'দুজনেই রাজি; চালক এখনো রওনা দেননি', en: 'Agreed; the driver has not set off yet' }, to_pickup: { bn: 'ট্রাক মাল তুলতে আসছে', en: 'The truck is coming to load' },
  at_pickup: { bn: 'ট্রাক তোলার জায়গায়', en: 'The truck is at the pickup' }, to_drop: { bn: 'মাল নিয়ে পথে', en: 'On the way with the crop' }, at_drop: { bn: 'নামানোর জায়গায় পৌঁছেছে', en: 'Arrived at the drop' },
};
export const NEXT_WORD = { agreed: { bn: 'রওনা দিলাম', en: 'I am setting off' }, to_pickup: { bn: 'তোলার জায়গায় পৌঁছেছি', en: 'I am at the pickup' }, at_pickup: { bn: 'মাল উঠেছে, যাচ্ছি', en: 'Loaded, driving on' }, to_drop: { bn: 'পৌঁছে গেছি', en: 'I have arrived' } };

/** 'customer' or 'driver' for an account on this request, or null: a stranger, another kind of request. */
export const roleIn = (r, id) => (r?.kind !== 'truck' || !id ? null : r.fromId === id ? 'customer' : r.toId === id ? 'driver' : null);
export const isLive = (r) => r?.kind === 'truck' && r.status === 'accepted';

const inside = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && lat >= 20 && lat <= 27 && lon >= 87.5 && lon <= 93;
const round = (x, n) => Math.round(x * n) / n;
/** A place marked on the map, about a metre exact, or null. */
export function readPlace(p) { const lat = Number(p?.lat), lon = Number(p?.lon); return p && p.lat !== null && p.lon !== null && inside(lat, lon) ? { lat: round(lat, 1e5), lon: round(lon, 1e5) } : null; }
/** Fixes from one phone: only real, recent and exact enough ones, in order, each newer than `after`. */
export function readFixes(list, now, after = null) {
  if (!Array.isArray(list) || list.length > LIVE.BATCH) return null; const out = []; let last = after ? Date.parse(after) : 0;
  const rows = list.map((f) => ({ t: Date.parse(f?.at), place: readPlace(f), acc: Number(f?.accuracyM) })).filter((f) => Number.isFinite(f.t) && f.place).sort((a, b) => a.t - b.t);
  for (const f of rows) {
    if (f.t <= last || f.t > now + LIVE.FUTURE_S * 1000 || f.t < now - LIVE.OLD_MIN * 60e3 || !(f.acc >= 0 && f.acc <= TRACK.MAX_ACC_M)) continue;
    last = f.t; out.push({ at: new Date(f.t).toISOString(), ...f.place, accuracyM: Math.round(f.acc) });
  }
  return out;
}
/** May this side do this now? The page draws its buttons from it and the server refuses the rest. */
export function mayDo(role, op, phase) {
  if (op === 'pin') return role === 'customer' && PHASES.indexOf(phase) < 3; // the drop can still be put right until loading is done
  if (op === 'phase') return role === 'driver' && phase !== 'at_drop';
  return op === 'fix' || op === 'stop';
}
export const nextPhase = (phase) => PHASES[PHASES.indexOf(phase) + 1] ?? null;
/** Where the truck is heading now: the pickup until it is loaded, then the drop. */
export const goalOf = (phase, pins) => (PHASES.indexOf(phase) >= 3 ? pins?.drop : pins?.pickup) ?? null;
/** What is shown of the other person's phone: nothing once its last fix is SHOWN_MIN old and the trip is not moving. */
export const fresh = (fix, now) => !!fix && now - Date.parse(fix.at) < LIVE.SHOWN_MIN * 60e3;
