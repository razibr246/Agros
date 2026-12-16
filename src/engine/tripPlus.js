// Ride-app ideas turned to a harvest trip (Pathao, Uber and foodpanda do the first three for people and food; the
// rest are Agros's own). Pure and tested (tripPlus.test.js); the booking itself is engine/truckBooking.js.
//   pickupWeather   book ahead, but say if rain is forecast on the pickup day (wet grain and potatoes spoil)
//                   and name the driest day in the forecast
//   freshness       how much of a perishable crop's keeping time the trip uses (exchange.js's cited figure and its
//                   half-the-keeping-time rule)
//   shareText       a trip summary to send to family (Uber's "share trip status"): never the delivery code or PIN
//   headingYourWay  a driver already going back towards the drop (an empty return trip, "ফিরতি গাড়ি")
//   SOS             Bangladesh's national emergency number, 999
// Thresholds (assumptions) are in docs/THRESHOLDS.md under "Truck trips".
import { keepsHours, PERISHABLE_SHARE_LIMIT, TRUCK_KMH } from './exchange.js';

export const SOS_NUMBER = '999';
export const WET_RAIN_MM = 10;   // a day with this much rain or more: loading in the open wets the crop (assumption)
export const WET_POP = 70;       // or this chance of rain or more (assumption)
export const WATCH_POP = 40;     // a chance this high: keep a tarpaulin ready (assumption)

const dayOf = (iso) => String(iso).slice(0, 10);

// days: the forecast's daily list [{ date, pop, rain }]; pickupAt: ISO time (null = today).
// -> { date, level: 'dry'|'watch'|'wet'|'unknown', pop, rain, driest: { date, pop, rain } | null }
export function pickupWeather(days, pickupAt, today) {
  const list = Array.isArray(days) ? days.filter((d) => d && d.date) : [];
  const date = dayOf(pickupAt ?? today ?? list[0]?.date ?? '');
  const d = list.find((x) => x.date === date);
  const level = (x) => {
    if (!x) return 'unknown';
    const rain = Number(x.rain ?? 0), pop = Number(x.pop ?? 0);
    if (rain >= WET_RAIN_MM || pop >= WET_POP) return 'wet';
    if (pop >= WATCH_POP || rain >= 2) return 'watch';
    return 'dry';
  };
  const from = dayOf(today ?? list[0]?.date ?? date);
  const ahead = list.filter((x) => x.date >= from);
  const driest = ahead.length
    ? ahead.reduce((a, x) => ((Number(x.rain ?? 0) * 10 + Number(x.pop ?? 0)) < (Number(a.rain ?? 0) * 10 + Number(a.pop ?? 0)) ? x : a))
    : null;
  return {
    date, level: level(d), pop: d ? Number(d.pop ?? 0) : null, rain: d ? Number(d.rain ?? 0) : null,
    driest: driest && level(driest) !== 'wet' ? { date: driest.date, pop: Number(driest.pop ?? 0), rain: Number(driest.rain ?? 0) } : null,
    tags: ['MODEL', 'RULE'],
  };
}

// How the trip fits the crop's keeping time. waitedHours: time since harvest. Crops with no figure return known:false.
export function freshness({ crop, km, waitedHours = 0, kmh = TRUCK_KMH }) {
  const keeps = keepsHours(crop);
  const driveHours = Math.round((Number(km) / kmh) * 10) / 10;
  if (keeps == null) return { known: false, driveHours, tags: ['RULE'] };
  const left = Math.max(0, keeps - Math.max(0, Number(waitedHours) || 0));
  const share = left > 0 ? driveHours / left : Infinity;
  return {
    known: true, keepsHours: keeps, leftHours: Math.round(left * 10) / 10, driveHours,
    share: Number.isFinite(share) ? Math.round(share * 100) / 100 : null,
    ok: share <= PERISHABLE_SHARE_LIMIT, limit: PERISHABLE_SHARE_LIMIT, tags: ['RECORD', 'RULE'],
  };
}

// The words sent to family. b: a booking; names: { from, to, driver }. The codes are left out on purpose.
export function shareText(b, { from, to, driver, eta }, lang = 'bn') {
  const reg = b.driver?.vehicleReg ? ` (${b.driver.vehicleReg})` : '';
  const who = driver ?? b.driver?.name ?? '';
  return lang === 'bn'
    ? `অ্যাগ্রোস ট্রিপ ${b.id}: ${from} থেকে ${to}। চালক ${who}${reg}।${eta ? ` পৌঁছানোর আনুমানিক সময় ${eta}।` : ''} জরুরি হলে ${SOS_NUMBER}।`
    : `Agros trip ${b.id}: ${from} to ${to}. Driver ${who}${reg}.${eta ? ` Estimated arrival ${eta}.` : ''} In an emergency call ${SOS_NUMBER}.`;
}

// A driver who has said they are going back towards this upazila (an empty return trip).
export const headingYourWay = (d, toUpazila) => !!d?.returnTo && d.returnTo === toUpazila;

// Order the matched drivers: the ones already heading to the drop first, then the nearest.
export function rankForTrip(drivers, toUpazila) {
  return [...drivers].sort((a, b) => Number(headingYourWay(b, toUpazila)) - Number(headingYourWay(a, toUpazila)) || (a.distKm ?? 0) - (b.distKm ?? 0));
}
