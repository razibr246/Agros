// Truck pooling: put several small lots going the same way on one truck, so each farmer pays a share of one trip
// instead of a whole trip. Pure and tested (truckPool.test.js).
//
// Method: lots are grouped by destination; within a destination they are packed into trucks by first-fit decreasing
// (largest lot first, into the first truck with room), which never uses more than 11/9 of the fewest trucks possible
// plus one. A lot bigger than a truck is split across trucks. The trip's fare is the driver's own quoted fare; each
// lot pays it in proportion to its weight. Delivery is confirmed by a 6-digit code the receiver reads out; only the
// code's hash travels with the job.
import { sha256Hex } from './ledgers.js';

// lots: [{ id, kg, from, to }]; trucks: { capacityKg }. Returns trips: [{ to, loads: [{ lotId, kg }], kg }].
export function poolTrucks(lots, { capacityKg }) {
  const cap = Number(capacityKg);
  if (!(cap > 0)) throw new Error('truck capacity must be positive');
  const byTo = new Map();
  for (const l of lots) {
    if (!(Number(l.kg) > 0)) throw new Error(`lot ${l.id} has no weight`);
    if (!byTo.has(l.to)) byTo.set(l.to, []);
    byTo.get(l.to).push(l);
  }
  const trips = [];
  for (const [to, group] of byTo) {
    const pieces = [];
    for (const l of group) {
      let left = Number(l.kg);
      while (left > cap) { pieces.push({ lotId: l.id, kg: cap }); left -= cap; }
      if (left > 0) pieces.push({ lotId: l.id, kg: left });
    }
    pieces.sort((a, b) => b.kg - a.kg);
    const mine = [];
    for (const p of pieces) {
      const tr = mine.find((x) => x.kg + p.kg <= cap + 1e-9);
      if (tr) { tr.loads.push(p); tr.kg += p.kg; } else mine.push({ to, loads: [p], kg: p.kg });
    }
    trips.push(...mine);
  }
  return trips;
}

// How a trip's fare is shared, by weight, in whole taka adding up exactly to the fare.
export function shareFare(trip, fareBdt) {
  const f = Math.round(Number(fareBdt));
  if (!(f > 0)) throw new Error('fare must be positive');
  const raw = trip.loads.map((l) => (l.kg / trip.kg) * f);
  const fl = raw.map(Math.floor);
  let left = f - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i] += 1; left -= 1; } });
  return trip.loads.map((l, i) => ({ lotId: l.lotId, kg: l.kg, fareBdt: fl[i], perKgBdt: fl[i] / l.kg }));
}

// Without a pool each lot would hire its own truck; what does pooling save at this fare?
export function poolSaving(lots, trips, fareBdt) {
  const alone = new Set(lots.map((l) => l.id)).size * fareBdt;
  const pooled = trips.length * fareBdt;
  return { aloneBdt: alone, pooledBdt: pooled, savedBdt: alone - pooled, trucksAlone: new Set(lots.map((l) => l.id)).size, trucksPooled: trips.length };
}

// ---- Jobs -----------------------------------------------------------------------------------------------------------
export const JOB_STEPS = ['offered', 'accepted', 'loaded', 'on_road', 'delivered'];

export function deliveryCode(seed) {
  const n = parseInt(sha256Hex(`dc|${seed}`).slice(0, 8), 16) % 1000000;
  return String(n).padStart(6, '0');
}

export function newJob({ id, trip, fareBdt, codeSeed }) {
  return { id, trip, fareBdt: Math.round(fareBdt), step: 'offered', driverId: null, codeHash: sha256Hex(deliveryCode(codeSeed)), log: [] };
}

export function advanceJob(job, { to, driverId, code, at }) {
  const i = JOB_STEPS.indexOf(job.step), j = JOB_STEPS.indexOf(to);
  if (j !== i + 1) throw new Error(`a job goes ${job.step} -> ${JOB_STEPS[i + 1] ?? 'nothing'}, not ${to}`);
  if (to === 'accepted') {
    if (!driverId) throw new Error('a driver accepts the job');
    return { ...job, step: to, driverId, log: [...job.log, { at, to }] };
  }
  if (driverId && driverId !== job.driverId) throw new Error('only the driver who accepted moves the job');
  if (to === 'delivered' && sha256Hex(String(code ?? '').trim()) !== job.codeHash) throw new Error('the delivery code is not right');
  return { ...job, step: to, log: [...job.log, { at, to }] };
}
