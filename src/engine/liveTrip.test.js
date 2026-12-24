import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roleIn, isLive, readPlace, readFixes, mayDo, nextPhase, goalOf, LIVE } from './liveTrip.js';
import { roadTrip, turnsOf, nextTurn, TURN_WORD } from './tripRoute.js';
import { fineShapes } from './roadTrack.js';
import { buildGraph } from './exchange.js';

const now = Date.parse('2026-12-24T06:00:00Z'), at = (s) => new Date(now + s * 1000).toISOString(), fix = (s, more = {}) => ({ at: at(s), lat: 23.9, lon: 90.2, accuracyM: 12, ...more });
test('only the two people on an agreed truck request have a part in it', () => {
  const r = { kind: 'truck', status: 'accepted', fromId: 'F', toId: 'D' };
  assert.equal(roleIn(r, 'F'), 'customer'); assert.equal(roleIn(r, 'D'), 'driver'); assert.equal(roleIn(r, 'X'), null); assert.equal(roleIn(r, undefined), null); assert.equal(roleIn({ ...r, kind: 'loan' }, 'F'), null);
  assert.equal(isLive(r), true); for (const status of ['sent', 'offered', 'declined', 'cancelled', 'done']) assert.equal(isLive({ ...r, status }), false);
});
test('positions: outside Bangladesh, vague, old, future and repeated ones are kept out', () => {
  const ok = readFixes([fix(0), fix(-10), fix(-10), fix(-20, { lat: 51 }), fix(-30, { accuracyM: 900 }), fix(-40, { accuracyM: undefined }), fix(-3600 * 2), fix(600), { at: 'x' }, null], now);
  assert.deepEqual(ok.map((f) => f.at), [at(-10), at(0)]); assert.equal(readFixes([fix(0)], now, at(5)).length, 0);
  assert.equal(readFixes('x', now), null); assert.equal(readFixes(Array(LIVE.BATCH + 1).fill(fix(0)), now), null); assert.equal(readPlace({ lat: null, lon: null }), null); assert.equal(readPlace({ lat: 0, lon: 0 }), null);
});
test('the customer marks the places, the driver moves the trip on, neither does the other’s part', () => {
  assert.equal(mayDo('customer', 'pin', 'agreed'), true); assert.equal(mayDo('customer', 'pin', 'to_drop'), false); assert.equal(mayDo('driver', 'pin', 'agreed'), false);
  assert.equal(mayDo('driver', 'phase', 'agreed'), true); assert.equal(mayDo('customer', 'phase', 'agreed'), false); assert.equal(mayDo('driver', 'phase', 'at_drop'), false); assert.equal(mayDo('driver', 'rob', 'agreed'), false);
  assert.equal(nextPhase('agreed'), 'to_pickup'); assert.equal(nextPhase('at_drop'), null);
  const pins = { pickup: { lat: 1 }, drop: { lat: 2 } }; assert.equal(goalOf('at_pickup', pins), pins.pickup); assert.equal(goalOf('to_drop', pins), pins.drop); assert.equal(goalOf('agreed', {}), null);
});
test('a turn is told at a junction that bends, not at a bend in the road', () => {
  const k = 1 / 111.2, path = [[24, 90], [24 + k, 90], [24 + k, 90 + k]], cum = [0, 1, 1.91];
  assert.deepEqual(turnsOf(path, cum, [{ km: 1, ways: 2, from: null, to: null }]), []);
  const [t] = turnsOf(path, cum, [{ km: 1, ways: 4, from: 'N5', to: 'R506' }]); assert.equal(t.kind, 'right'); assert.equal(t.ref, 'R506');
  const trip = { turns: [t], km: 1.91 }; assert.ok(Math.abs(nextTurn(trip, 0.4).inKm - 0.6) < 1e-9); assert.equal(nextTurn(trip, 1.2).kind, 'arrive');
});
test('Dhamrai to Kishoreganj on the real roads: one unbroken line, as long as the route says, with named turns', () => {
  const roads = JSON.parse(readFileSync(new URL('../data/region/roads_bd.json', import.meta.url))), b = readFileSync(new URL('../../public/geo/roads_fine.bin', import.meta.url));
  const graph = buildGraph(roads), shapeOf = fineShapes(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), roads), t = roadTrip({ graph, roads, shapeOf }, [23.96, 90.13], [25.9, 89.03]);
  assert.ok(t.km > 200 && t.km < 400, `${t.km}`); assert.ok(t.path.length > 800); let big = 0; for (let i = 1; i < t.cum.length; i++) big = Math.max(big, t.cum[i] - t.cum[i - 1]); assert.ok(big < 8, `gap ${big}`);
  assert.ok(t.turns.length > 3 && t.turns.every((x, i) => TURN_WORD[x.kind] && (!i || x.km > t.turns[i - 1].km)));
  assert.equal(roadTrip({ graph: null }, [23.9, 90], [24, 90]), null);
});
