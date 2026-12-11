import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGraph, routeBetween, quoteTransfer, emptyExchange, exchangeReduce, applyAll, available, truckPosition,
  suggestDeficits, exchangeSummary, handoverCode, haversineKm, planMatches, routeShape, archiveExchange, HOUR, DAY, TRUCK_KMH, RATE_USD_PER_TKM, TK_PER_USD,
} from './exchange.js';

// A small road network: a square A-B-C-D with a diagonal A-C, about 50 km a side.
const roads = {
  nodes: [[24.0, 89.0], [24.0, 89.5], [24.45, 89.5], [24.45, 89.0]],
  edges: [[0, 1, 51], [1, 2, 50], [2, 3, 51], [3, 0, 50], [0, 2, 75, 'N5']],
};
const g = buildGraph(roads);
const A = [24.0, 89.0], C = [24.45, 89.5];

test('routes take the shortest open road, and go round a closed one', () => {
  const r = routeBetween(g, A, C);
  assert.equal(r.roadKm, 75);
  assert.deepEqual(r.refs, ['N5']);
  const closed = new Set([4]); // the diagonal is closed (hartal, flood)
  const r2 = routeBetween(g, A, C, { closed });
  assert.equal(r2.roadKm, 101);
  assert.ok(r2.path.length >= 4);
  const none = routeBetween(g, A, C, { closed: new Set([0, 1, 2, 3, 4]) });
  assert.equal(none, null);
});

test('a quote is the cited truck rate × road km, driving time at the measured 19 km/h, and the tomato 7-day limit', () => {
  const q = quoteTransfer({ km: 100, tons: 7, cropId: 'potato', originPriceTk: 20, destPriceTk: 30 });
  const tkPerTkm = RATE_USD_PER_TKM * TK_PER_USD;
  assert.equal(q.costTk, Math.round(7 * 100 * tkPerTkm));
  assert.equal(q.costPerKg, Math.round((100 * tkPerTkm / 1000) * 100) / 100);
  assert.equal(q.driveHours, Math.round((100 / TRUCK_KMH) * 10) / 10);
  assert.equal(q.trucks, 1);
  assert.equal(q.worthIt, true);
  assert.equal(q.fresh, true);
  assert.equal(quoteTransfer({ km: 100, tons: 8, cropId: 'rice' }).trucks, 2);
  // tomato keeps 168 h; a trip may use half: 84 h = 1596 km at 19 km/h
  assert.equal(quoteTransfer({ km: 1500, tons: 5, cropId: 'tomato' }).fresh, true);
  assert.equal(quoteTransfer({ km: 1700, tons: 5, cropId: 'tomato' }).fresh, false);
  // a price gap smaller than the transport cost is not worth it
  assert.equal(quoteTransfer({ km: 400, tons: 5, cropId: 'potato', originPriceTk: 20, destPriceTk: 22 }).worthIt, false);
});

const t0 = Date.UTC(2026, 11, 1, 3);
function seeded() {
  let s = emptyExchange();
  const steps = [
    { type: 'post', office: 'GODAGARI', kind: 'surplus', cropId: 'tomato', tons: 20, priceTk: 30, at: t0 },
    { type: 'post', office: 'SAVAR', kind: 'deficit', cropId: 'tomato', tons: 15, priceTk: 70, at: t0 },
    { type: 'post', office: 'GOWAINGHAT', kind: 'deficit', cropId: 'potato', tons: 30, priceTk: 50, at: t0 },
    { type: 'post', office: 'DACOPE', kind: 'deficit', cropId: 'tomato', tons: 12, priceTk: 65, at: t0 },
  ];
  const r = applyAll(s, steps);
  assert.deepEqual(r.errors, []);
  return r.state;
}
const route = routeBetween(g, A, C);

test('a claim reserves tons, so two offices cannot take the same surplus twice', () => {
  let s = seeded();
  let r = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 15, by: 'SAVAR', at: t0 + HOUR, route });
  assert.equal(r.error, undefined); s = r.state;
  assert.equal(available(s.listings.L1), 5);
  r = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L4', tons: 12, by: 'DACOPE', at: t0 + HOUR, route });
  assert.equal(r.error.code, 'E_OVER');
  r = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L4', tons: 5, by: 'DACOPE', at: t0 + HOUR, route });
  assert.equal(r.error, undefined);
  assert.equal(available(r.state.listings.L1), 0);
});

test('the crop must match, only the deficit office asks, and no one sends to itself', () => {
  const s = seeded();
  assert.equal(exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L3', tons: 5, by: 'GOWAINGHAT', at: t0, route }).error.code, 'E_CROP');
  assert.equal(exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 5, by: 'GODAGARI', at: t0, route }).error.code, 'E_NOT_YOURS');
  assert.equal(exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 5, by: 'SAVAR', at: t0, route: null }).error.code, 'E_NO_ROAD');
  const tooFar = { ...route, km: 2000 };
  assert.equal(exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 5, by: 'SAVAR', at: t0, route: tooFar }).error.code, 'E_SHELF');
});

test('each step belongs to one office: accept and dispatch by the sender, delivery by the receiver with the slip code', () => {
  let s = seeded();
  s = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 10, by: 'SAVAR', at: t0, route }).state;
  assert.equal(exchangeReduce(s, { type: 'accept', id: 'T5', by: 'SAVAR', at: t0 }).error.code, 'E_NOT_YOURS');
  assert.equal(exchangeReduce(s, { type: 'dispatch', id: 'T5', by: 'GODAGARI', at: t0 }).error.code, 'E_STATE');
  s = exchangeReduce(s, { type: 'accept', id: 'T5', by: 'GODAGARI', at: t0 + HOUR }).state;
  s = exchangeReduce(s, { type: 'dispatch', id: 'T5', by: 'GODAGARI', at: t0 + 2 * HOUR }).state;
  const t = s.transfers.T5;
  assert.equal(t.status, 'in_transit');
  assert.equal(t.times.eta, t0 + 2 * HOUR + t.quote.driveHours * HOUR);
  assert.equal(exchangeReduce(s, { type: 'deliver', id: 'T5', by: 'SAVAR', at: t.times.eta, code: '000000' === t.code ? '1' : '000000' }).error.code, 'E_CODE');
  s = exchangeReduce(s, { type: 'deliver', id: 'T5', by: 'SAVAR', at: t.times.eta, code: t.code }).state;
  assert.equal(s.transfers.T5.status, 'delivered');
  assert.equal(s.listings.L1.done, 10);
  assert.equal(s.listings.L1.reserved, 0);
  assert.equal(available(s.listings.L2), 5);
});

test('an unanswered request expires after 24 h and frees its tons; a tomato load spoils after 7 days on the road', () => {
  let s = seeded();
  s = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 10, by: 'SAVAR', at: t0, route }).state;
  s = exchangeReduce(s, { type: 'tick', at: t0 + 23 * HOUR }).state;
  assert.equal(s.transfers.T5.status, 'requested');
  s = exchangeReduce(s, { type: 'tick', at: t0 + 25 * HOUR }).state;
  assert.equal(s.transfers.T5.status, 'expired');
  assert.equal(available(s.listings.L1), 20);
  // spoilage
  let s2 = seeded();
  s2 = exchangeReduce(s2, { type: 'request', fromId: 'L1', toId: 'L2', tons: 4, by: 'SAVAR', at: t0, route }).state;
  s2 = exchangeReduce(s2, { type: 'accept', id: 'T5', by: 'GODAGARI', at: t0 }).state;
  s2 = exchangeReduce(s2, { type: 'dispatch', id: 'T5', by: 'GODAGARI', at: t0 }).state;
  s2 = exchangeReduce(s2, { type: 'tick', at: t0 + 8 * DAY }).state;
  assert.equal(s2.transfers.T5.status, 'spoiled');
  assert.equal(s2.listings.L1.done, 4); // gone from the surplus, never reached the deficit
  assert.equal(available(s2.listings.L2), 15);
});

test('a listing nobody reconfirms for 7 days stops taking requests', () => {
  let s = seeded();
  const r = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 2, by: 'SAVAR', at: t0 + 8 * DAY, route });
  assert.equal(r.error.code, 'E_STALE');
  s = exchangeReduce(s, { type: 'confirm', listingId: 'L1', office: 'GODAGARI', at: t0 + 8 * DAY }).state;
  s = exchangeReduce(s, { type: 'confirm', listingId: 'L2', office: 'SAVAR', at: t0 + 8 * DAY }).state;
  // reconfirmed, but an 8-day-old tomato no longer keeps long enough for any trip
  assert.equal(exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 2, by: 'SAVAR', at: t0 + 8 * DAY, route }).error.code, 'E_SHELF');
  // potato keeps for weeks: once both offices reconfirm, the request goes through
  s = exchangeReduce(s, { type: 'post', office: 'MITHAPUKUR', kind: 'surplus', cropId: 'potato', tons: 40, priceTk: 22, at: t0 }).state;
  const pid = Object.values(s.listings).find((l) => l.office === 'MITHAPUKUR').id;
  assert.equal(exchangeReduce(s, { type: 'request', fromId: pid, toId: 'L3', tons: 5, by: 'GOWAINGHAT', at: t0 + 8 * DAY, route }).error.code, 'E_STALE');
  s = exchangeReduce(s, { type: 'confirm', listingId: pid, office: 'MITHAPUKUR', at: t0 + 8 * DAY }).state;
  s = exchangeReduce(s, { type: 'confirm', listingId: 'L3', office: 'GOWAINGHAT', at: t0 + 8 * DAY }).state;
  assert.equal(exchangeReduce(s, { type: 'request', fromId: pid, toId: 'L3', tons: 5, by: 'GOWAINGHAT', at: t0 + 8 * DAY, route }).error, undefined);
  assert.equal(exchangeReduce(s, { type: 'confirm', listingId: 'L1', office: 'SAVAR', at: t0 }).error.code, 'E_NOT_YOURS');
});

test('the truck’s position is estimated along the road and says so; a fresh GPS report replaces the estimate', () => {
  let s = seeded();
  s = exchangeReduce(s, { type: 'request', fromId: 'L1', toId: 'L2', tons: 5, by: 'SAVAR', at: t0, route }).state;
  s = exchangeReduce(s, { type: 'accept', id: 'T5', by: 'GODAGARI', at: t0 }).state;
  s = exchangeReduce(s, { type: 'dispatch', id: 'T5', by: 'GODAGARI', at: t0 }).state;
  const t = s.transfers.T5;
  const mid = truckPosition(t, t0 + (t.times.eta - t0) / 2);
  assert.equal(mid.source, 'estimated');
  assert.ok(Math.abs(mid.frac - 0.5) < 0.01);
  const total = haversineKm(A, C);
  assert.ok(haversineKm(A, [mid.lat, mid.lon]) > total * 0.3 && haversineKm(A, [mid.lat, mid.lon]) < total * 0.7);
  s = exchangeReduce(s, { type: 'gps', id: 'T5', at: t0 + HOUR, lat: 24.1, lon: 89.1 }).state;
  const p = truckPosition(s.transfers.T5, t0 + HOUR + 60_000);
  assert.equal(p.source, 'gps');
  assert.equal(p.lat, 24.1);
  // an old GPS fix (over 2 h) falls back to the estimate
  assert.equal(truckPosition(s.transfers.T5, t0 + 4 * HOUR).source, 'estimated');
});

test('suggestions keep to the same crop and fresh trips, and lift deficits that have waited', () => {
  const s = seeded();
  const routeFor = () => route;
  const sug = suggestDeficits(s, 'L1', { now: t0 + 3 * DAY, routeFor });
  assert.deepEqual(sug.map((x) => x.deficit.id), ['L2', 'L4']);
  assert.ok(sug.every((x) => x.deficit.cropId === 'tomato'));
  const far = suggestDeficits(s, 'L1', { now: t0, routeFor: () => ({ ...route, km: 2000 }) });
  assert.equal(far.length, 0);
});

test('the summary counts free, on-road, delivered and spoiled tons; handover codes are six digits and differ', () => {
  const s = seeded();
  const sum = exchangeSummary(s, t0);
  assert.equal(sum.surplusFree, 20);
  assert.equal(sum.deficitOpen, 57);
  assert.match(handoverCode('T5'), /^\d{6}$/);
  assert.notEqual(handoverCode('T5'), handoverCode('T6'));
});

test('a tomato that already waited on the board has less time left for the trip', () => {
  assert.equal(quoteTransfer({ km: 1000, tons: 5, cropId: 'tomato', ageHours: 0 }).fresh, true); // 52.6 h of 168
  const q = quoteTransfer({ km: 1000, tons: 5, cropId: 'tomato', ageHours: 100 });              // 68 h left
  assert.equal(q.keepsLeftHours, 68);
  assert.equal(q.fresh, false);
  assert.equal(quoteTransfer({ km: 300, tons: 5, cropId: 'tomato', ageHours: 200 }).fresh, false); // nothing left
});

test('a tomato load accepted too late is not put on a truck, and the daily check frees its tons', () => {
  // found by the 2-year simulation: an officer away for days accepted a tomato request, and the load spoiled on the road
  const t0 = Date.UTC(2026, 11, 1, 9);
  const route = { km: 1000, path: [A, C] }; // 52.6 h on the road: fresh only while at least 105 h of keeping time is left
  let s = applyAll(emptyExchange(), [
    { type: 'post', office: 'GODA', kind: 'surplus', cropId: 'tomato', tons: 10, priceTk: 25, at: t0 },
    { type: 'post', office: 'SAVAR', kind: 'deficit', cropId: 'tomato', tons: 10, priceTk: 55, at: t0 },
    { type: 'request', fromId: 'L1', toId: 'L2', tons: 5, by: 'SAVAR', at: t0, route },
    { type: 'accept', id: 'T3', by: 'GODA', at: t0 + HOUR },
  ]).state;
  assert.equal(s.transfers.T3.status, 'accepted');
  const late = t0 + 70 * HOUR; // 98 h left: the trip would use more than half of it
  assert.equal(exchangeReduce(s, { type: 'dispatch', id: 'T3', by: 'GODA', at: late }).error.code, 'E_SHELF');
  s = exchangeReduce(s, { type: 'tick', at: late }).state;
  assert.equal(s.transfers.T3.status, 'expired');
  assert.equal(available(s.listings.L1), 10);
  // a potato load has no keeping limit here and can still leave
  let p = applyAll(emptyExchange(), [
    { type: 'post', office: 'GODA', kind: 'surplus', cropId: 'potato', tons: 10, priceTk: 18, at: t0 },
    { type: 'post', office: 'SAVAR', kind: 'deficit', cropId: 'potato', tons: 10, priceTk: 32, at: t0 },
    { type: 'request', fromId: 'L1', toId: 'L2', tons: 5, by: 'SAVAR', at: t0, route },
    { type: 'accept', id: 'T3', by: 'GODA', at: t0 + HOUR },
  ]).state;
  assert.equal(exchangeReduce(p, { type: 'dispatch', id: 'T3', by: 'GODA', at: late }).error, undefined);
});

test('the national plan beats office-by-office greedy picks when two deficits want the same surplus', () => {
  // D1 can use S1 (50 km) or S2 (80 km); D2 can reach only S1. Office by office, D1 asks first, takes its best (S1),
  // and D2 is left with nothing. The plan gives S1 to D2 and S2 to D1: all 20 t move instead of 10.
  const t0 = Date.UTC(2026, 11, 1, 9);
  let s = applyAll(emptyExchange(), [
    { type: 'post', office: 'S1', kind: 'surplus', cropId: 'potato', tons: 10, priceTk: 18, at: t0 },
    { type: 'post', office: 'S2', kind: 'surplus', cropId: 'potato', tons: 10, priceTk: 18, at: t0 },
    { type: 'post', office: 'D1', kind: 'deficit', cropId: 'potato', tons: 10, priceTk: 32, at: t0 },
    { type: 'post', office: 'D2', kind: 'deficit', cropId: 'potato', tons: 10, priceTk: 32, at: t0 },
  ]).state;
  const km = { 'S1|D1': 50, 'S1|D2': 60, 'S2|D1': 80, 'S2|D2': null };
  const routeFor = (a, b) => (km[`${a}|${b}`] == null ? null : { km: km[`${a}|${b}`], path: [A, C] });
  const plan = planMatches(s, { now: t0, routeFor });
  const pairs = Object.fromEntries(plan.map((p) => [`${s.listings[p.fromId].office}|${s.listings[p.toId].office}`, p.tons]));
  assert.deepEqual(pairs, { 'S1|D2': 10, 'S2|D1': 10 }); // all 20 t moved, none stranded
  // every planned tonne passes the ledger
  for (const p of plan) { const r = exchangeReduce(s, { type: 'request', fromId: p.fromId, toId: p.toId, tons: p.tons, by: s.listings[p.toId].office, route: p.route, at: t0 }); assert.equal(r.error, undefined); s = r.state; }
  // a pair that would lose money or arrive spoiled is never planned
  const far = planMatches(s, { now: t0, routeFor: () => ({ km: 5000, path: [A, C] }) });
  assert.equal(far.length, 0);
});

test('an upazila far from every mapped road (an island) has no truck route', () => {
  assert.equal(routeBetween(g, [22.0, 91.5], C), null); // ~250 km from the test network
});

test('a route is drawn on the road shapes, each turned the way the truck drives', () => {
  const shaped = { ...roads, shapes: [[24.0, 89.0, 24.0, 89.25, 24.0, 89.5], [24.0, 89.5, 24.2, 89.5, 24.45, 89.5], [], [], [24.45, 89.5, 24.2, 89.2, 24.0, 89.0]] };
  const r = routeBetween(buildGraph(shaped), A, C);
  const line = routeShape(shaped, r);
  assert.deepEqual(line[0], A); assert.deepEqual(line.at(-1), C);
  assert.deepEqual(line[1], [24.0, 89.0]); // the diagonal's shape was stored C→A and is reversed
  assert.deepEqual(line[2], [24.2, 89.2]);
});

test('archiving moves only finished business out of the live ledger', () => {
  const t0 = Date.UTC(2026, 11, 1, 9);
  const route = { km: 100, path: [A, C] };
  let s = applyAll(emptyExchange(), [
    { type: 'post', office: 'GODA', kind: 'surplus', cropId: 'potato', tons: 10, priceTk: 18, at: t0 },
    { type: 'post', office: 'SAVAR', kind: 'deficit', cropId: 'potato', tons: 10, priceTk: 32, at: t0 },
    { type: 'post', office: 'BOGRA', kind: 'deficit', cropId: 'potato', tons: 5, priceTk: 30, at: t0 },
    { type: 'request', fromId: 'L1', toId: 'L2', tons: 4, by: 'SAVAR', at: t0, route },
  ]).state;
  // day 10: L3 is stale but keeps a second week to be reconfirmed; day 15 it is archived. L1/L2 have an open request
  assert.equal(archiveExchange(s, t0 + 10 * DAY).archived.listings.length, 0);
  const { state, archived } = archiveExchange(s, t0 + 15 * DAY);
  assert.deepEqual(archived.listings.map((l) => l.id), ['L3']);
  assert.ok(state.listings.L1 && state.listings.L2 && state.transfers.T4);
  // once the request has expired, it and its listings go too
  s = exchangeReduce(state, { type: 'tick', at: t0 + 15 * DAY }).state;
  const after = archiveExchange(s, t0 + 15 * DAY);
  assert.deepEqual(after.archived.transfers.map((t) => t.id), ['T4']);
  assert.equal(Object.keys(after.state.listings).length, 0);
});
