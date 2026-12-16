// Truck booking, the way a ride app works but for a harvest: a farmer or a buyer sees what the road trip should cost,
// asks for a truck at a price (or takes the estimate), a verified driver nearby accepts or names a price back, the
// money is held in escrow, the driver picks up, and the receiver's six-digit code ends the trip and pays the driver.
// Pure and tested (truckBooking.test.js).
//
// Where the numbers come from:
//   km        the road route on OpenStreetMap main roads (engine/exchange.js routeBetween), plus the access detour
//   fare      World Bank 2020 truck rate, $0.095 per ton-km (range $0.06–0.12, ADB 2025), at Tk 122.032 per $
//             (exchange.js; cited in docs/THRESHOLDS.md). A whole truck is paid for its full load, whether full or not
//             (a rule); sharing a truck with other lots going the same way pays only for the tonnes carried (rule).
//   time      19 km/h average truck speed from GPS data (World Bank 2020)
// The estimate is a starting point, never a price the app sets: the fare is what the customer and driver agree.
// Payments are the escrow demo in engine/payments.js; no real money moves.
import { RATE_USD_PER_TKM, RATE_USD_RANGE, TK_PER_USD, TRUCK_KMH, TRUCK_TONS, haversineKm } from './exchange.js';
import { sha256Hex } from './ledgers.js';
import { deliveryCode } from './truckPool.js';
import { holdEscrow, moveEscrow } from './payments.js';

export const MAX_ROUNDS = 6; // offers and counter-offers together

// Vehicle classes a customer picks from, as a ride app offers bike / car / CNG. Only the truck has a cited rate; a pickup
// or an auto-van has none in our sources, so for them the app shows no fare: the customer names a price and the driver
// takes it or names another. `upToKg` is the usual load for the class (assumption, docs/THRESHOLDS.md), used only to
// suggest a class; a driver's own vehicle capacity still decides whether the load fits.
export const VEHICLES = {
  auto: { bn: 'অটো / ভ্যান', en: 'Auto / van', upToKg: 500, rated: false },
  pickup: { bn: 'পিকআপ', en: 'Pickup', upToKg: 1500, rated: false },
  truck: { bn: 'ট্রাক', en: 'Truck', upToKg: TRUCK_TONS * 1000, rated: true },
};
export const vehicleOf = (d) => (VEHICLES[d?.vehicleClass] ? d.vehicleClass : 'truck');
export const suggestVehicle = (kg) => (Number(kg) <= VEHICLES.auto.upToKg ? 'auto' : Number(kg) <= VEHICLES.pickup.upToKg ? 'pickup' : 'truck');
export const BOOK_AHEAD_DAYS = 14; // a pickup can be booked up to two weeks ahead (rule; the forecast covers 16 days)

// The four-digit pickup PIN: the customer reads it to the driver at the pickup, so the crop goes on the right truck
// (as a ride app's trip PIN). The booking keeps only its hash.
export const pickupPin = (seed) => String(parseInt(sha256Hex(`pin:${seed}`).slice(0, 8), 16) % 10000).padStart(4, '0');
export const NEAR_KM = 40;   // drivers further than this from the pickup are not offered the job (rule)

const r10 = (x) => Math.round(x / 10) * 10;

// What a trip of `km` road km carrying `kg` should cost. capacityKg: the truck's load (default the common 7-ton truck).
export function estimateFare({ km, kg, capacityKg = TRUCK_TONS * 1000 }) {
  const k = Number(km), w = Number(kg), cap = Number(capacityKg);
  if (!(k > 0)) throw new Error('distance must be positive');
  if (!(w > 0)) throw new Error('weight must be positive');
  if (!(cap > 0)) throw new Error('truck capacity must be positive');
  const trucks = Math.ceil(w / cap);
  const rate = (usd) => usd * TK_PER_USD; // taka per ton-km
  const whole = (usd) => trucks * (cap / 1000) * k * rate(usd);
  const shared = (usd) => (w / 1000) * k * rate(usd);
  return {
    km: Math.round(k * 10) / 10, kg: w, trucks, capacityKg: cap,
    hours: Math.round((k / TRUCK_KMH) * 10) / 10,
    tkPerTonKm: Math.round(rate(RATE_USD_PER_TKM) * 100) / 100,
    fareBdt: r10(whole(RATE_USD_PER_TKM)),
    rangeBdt: RATE_USD_RANGE.map((u) => r10(whole(u))),
    sharedFareBdt: r10(shared(RATE_USD_PER_TKM)),
    perKgBdt: Math.round((whole(RATE_USD_PER_TKM) / w) * 100) / 100,
    tags: ['RULE'],
  };
}

// Verified, online drivers near the pickup whose truck takes the load, nearest first (better rating breaks ties).
// drivers: [{ id, loc: [lat, lon], capacityKg, online, canOperate, rating }]
export function matchDrivers(drivers, { pickup, kg, near = NEAR_KM, vehicle = null }) {
  return drivers
    .filter((d) => d.online && d.canOperate && d.loc && Number(d.capacityKg) >= Math.min(Number(kg), TRUCK_TONS * 1000))
    .filter((d) => !vehicle || vehicleOf(d) === vehicle)
    .map((d) => {
      const distKm = Math.round(haversineKm(pickup, d.loc) * 1.3 * 10) / 10; // straight line × road detour (rule)
      return { ...d, distKm, etaMin: Math.max(5, Math.round((distKm / TRUCK_KMH) * 60)) };
    })
    .filter((d) => d.distKm <= near)
    .sort((a, b) => a.distKm - b.distKm || (b.rating ?? 0) - (a.rating ?? 0));
}

// ---- The booking ----------------------------------------------------------------------------------------------------
// requested -> (driver accepts) accepted | (driver names a price) countered -> (customer accepts) accepted
//                                                                         | (customer names a price) requested ...
// accepted -> paid (escrow held) -> at_pickup -> loaded -> on_road -> delivered (code; escrow released) -> rated
// A booking can be cancelled by the customer until it is paid; after that a problem goes to the upazila office.
export const STEPS = ['requested', 'countered', 'accepted', 'paid', 'at_pickup', 'loaded', 'on_road', 'delivered'];
export const LIVE = new Set(['requested', 'countered', 'accepted', 'paid', 'at_pickup', 'loaded', 'on_road']);

const step = (b, to, at, extra = {}) => ({ ...b, ...extra, state: to, log: [...(b.log ?? []), { at, to, ...(extra.note ? { note: extra.note } : {}) }] });
const whole = (v, what) => { const x = Math.round(Number(v)); if (!(x > 0)) throw new Error(`${what} must be positive`); return x; };

// customer: { id, role: 'farmer'|'buyer', name }; from/to: { upazila, union, label, loc: [lat, lon] }
// vehicle: a VEHICLES key (default truck). pickupAt: when the load should be picked up (ISO, now to BOOK_AHEAD_DAYS
// ahead; null = now). withPin: the driver needs the customer's pickup PIN to mark the crop loaded.
export function createBooking({ id, customer, from, to, crop, kg, km, offerBdt, at, codeSeed, shared = false, vehicle = 'truck', pickupAt = null, withPin = false }) {
  if (!customer?.id || !['farmer', 'buyer'].includes(customer.role)) throw new Error('a farmer or a buyer books a truck');
  if (!from?.loc || !to?.loc) throw new Error('pickup and drop need a place');
  if (!VEHICLES[vehicle]) throw new Error('which vehicle?');
  let est;
  if (VEHICLES[vehicle].rated) est = estimateFare({ km, kg });
  else {
    if (!(Number(km) > 0) || !(Number(kg) > 0)) throw new Error('distance and weight must be positive');
    if (!(Number(offerBdt) > 0)) throw new Error('there is no cited rate for this vehicle: name your price');
    est = { km: Math.round(Number(km) * 10) / 10, kg: Number(kg), hours: Math.round((Number(km) / TRUCK_KMH) * 10) / 10, fareBdt: null, rangeBdt: null, rated: false, tags: ['OWN'] };
  }
  if (pickupAt != null) {
    const ahead = Date.parse(pickupAt) - Date.parse(at);
    if (!Number.isFinite(ahead) || ahead < -15 * 60e3) throw new Error('the pickup time has passed');
    if (ahead > BOOK_AHEAD_DAYS * 864e5) throw new Error(`book at most ${BOOK_AHEAD_DAYS} days ahead`);
  }
  const offer = whole(offerBdt ?? (shared ? est.sharedFareBdt : est.fareBdt), 'the offer');
  return {
    id, customer, from, to, crop, kg: Number(kg), km: est.km, estimate: est, shared, vehicle, pickupAt: pickupAt ?? null,
    pinHash: withPin ? sha256Hex(pickupPin(codeSeed ?? id)) : null,
    offers: [{ by: 'customer', bdt: offer, at }], fareBdt: offer, driverId: null, driver: null,
    codeHash: sha256Hex(deliveryCode(codeSeed ?? id)), escrow: null, rating: null,
    state: 'requested', createdAt: at, log: [{ at, to: 'requested' }],
  };
}

// The code the receiver reads out at the drop. Shown to the customer only; the booking keeps its hash.
export const bookingCode = (codeSeed) => deliveryCode(codeSeed);

export function driverAccept(b, { driver, at }) {
  if (b.state !== 'requested') throw new Error(`a driver accepts a requested booking, not a ${b.state} one`);
  if (!driver?.id) throw new Error('which driver?');
  return step(b, 'accepted', at, { driverId: driver.id, driver: { id: driver.id, name: driver.name, vehicleReg: driver.vehicleReg ?? null, phone: driver.phone ?? null } });
}

export function driverCounter(b, { driver, bdt, at }) {
  if (b.state !== 'requested') throw new Error('a driver names a price on a requested booking');
  if (b.offers.length >= MAX_ROUNDS) throw new Error('too many offers; accept or cancel');
  const x = whole(bdt, 'the price');
  return step(b, 'countered', at, { driverId: driver.id, driver: { id: driver.id, name: driver.name, vehicleReg: driver.vehicleReg ?? null, phone: driver.phone ?? null }, fareBdt: x, offers: [...b.offers, { by: 'driver', driverId: driver.id, bdt: x, at }] });
}

export function customerAccept(b, { at }) {
  if (b.state !== 'countered') throw new Error('there is no price from a driver to accept');
  return step(b, 'accepted', at);
}

export function customerCounter(b, { bdt, at }) {
  if (b.state !== 'countered') throw new Error('answer a driver’s price with your own only after the driver named one');
  if (b.offers.length >= MAX_ROUNDS) throw new Error('too many offers; accept or cancel');
  const x = whole(bdt, 'the price');
  return step(b, 'requested', at, { driverId: null, driver: null, fareBdt: x, offers: [...b.offers, { by: 'customer', bdt: x, at }] });
}

export function cancelBooking(b, { by, at, note = '' }) {
  if (!['requested', 'countered', 'accepted'].includes(b.state)) throw new Error('once paid, a problem goes to the upazila office');
  return step(b, 'cancelled', at, { cancelledBy: by, note: note || null });
}

// The customer pays: the agreed fare is held in escrow until the delivery code.
export function payBooking(b, { rail, at, escrowId }) {
  if (b.state !== 'accepted') throw new Error('pay after a driver has accepted');
  const escrow = holdEscrow({ id: escrowId ?? `ESC-${b.id}`, orderId: b.id, amountBdt: b.fareBdt, payRail: rail, at });
  return step(b, 'paid', at, { escrow });
}

const DRIVER_STEPS = { paid: 'at_pickup', at_pickup: 'loaded', loaded: 'on_road' };

// The driver moves the trip on: at the pickup, loaded, on the road.
export function driverAdvance(b, { driverId, at, pin }) {
  if (driverId !== b.driverId) throw new Error('only the driver on this trip moves it');
  const next = DRIVER_STEPS[b.state];
  if (!next) throw new Error(`nothing to do from ${b.state}`);
  if (next === 'loaded' && b.pinHash && sha256Hex(String(pin ?? '').trim()) !== b.pinHash) throw new Error('ask the customer for the pickup PIN');
  return step(b, next, at);
}

// At the drop: the receiver reads the code to the driver; a right code delivers and releases the escrow.
export function deliver(b, { driverId, code, at }) {
  if (driverId !== b.driverId) throw new Error('only the driver on this trip delivers it');
  if (b.state !== 'on_road') throw new Error('deliver from on the road');
  if (sha256Hex(String(code ?? '').trim()) !== b.codeHash) throw new Error('the delivery code is not right');
  return step(b, 'delivered', at, { escrow: moveEscrow(b.escrow, 'release', { at, codeOk: true }), deliveredAt: at });
}

// A problem after payment: the escrow is frozen for the office to decide.
export function disputeBooking(b, { by, at, note }) {
  if (!b.escrow || b.escrow.state !== 'held') throw new Error('only money still held can be disputed');
  if (String(note ?? '').trim().length < 5) throw new Error('say what went wrong');
  return { ...b, escrow: moveEscrow(b.escrow, 'dispute', { at }), dispute: { by, at, note: String(note).trim() }, log: [...b.log, { at, to: 'disputed' }] };
}

export function rateTrip(b, { stars, at }) {
  if (b.state !== 'delivered') throw new Error('rate after delivery');
  const s = Math.round(Number(stars));
  if (!(s >= 1 && s <= 5)) throw new Error('1 to 5 stars');
  return { ...b, rating: { stars: s, at } };
}

// Where the truck is, as an estimate along the route at the average speed, from when it left the pickup. Never a GPS
// fix; the page says "estimated".
export function tripProgress(b, now) {
  const left = b.log?.find((x) => x.to === 'on_road')?.at;
  if (b.state === 'delivered') return 1;
  if (!left || b.state !== 'on_road') return 0;
  const hours = (Date.parse(now) - Date.parse(left)) / 3600e3;
  return Math.max(0, Math.min(0.97, hours / Math.max(0.1, b.km / TRUCK_KMH)));
}

// A driver's money: trips done, earned (released escrow), still held.
export function driverEarnings(bookings, driverId) {
  const mine = bookings.filter((b) => b.driverId === driverId);
  const done = mine.filter((b) => b.state === 'delivered');
  const ratings = done.map((b) => b.rating?.stars).filter(Boolean);
  return {
    trips: done.length,
    earnedBdt: done.reduce((a, b) => a + (b.escrow?.releasedBdt ?? 0), 0),
    heldBdt: mine.filter((b) => b.escrow?.state === 'held').reduce((a, b) => a + b.escrow.amountBdt, 0),
    km: Math.round(done.reduce((a, b) => a + b.km, 0)),
    rating: ratings.length ? Math.round((ratings.reduce((a, x) => a + x, 0) / ratings.length) * 10) / 10 : null,
  };
}
