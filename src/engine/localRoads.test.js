import test from 'node:test';
import assert from 'node:assert/strict';
import { network, localRoute, tilesFor, readTile, KIND } from './localRoads.js';
import { joinTrip, kindAt } from './tripRoute.js';
import { nameOf, alongWay, crossings, tilesAlong, roadNow } from './onTheWay.js';

const D = 1 / 1000, P = (x, y) => [24 + y * D, 90 + x * D], line = (kind, ...pts) => ({ kind, cost: kind === KIND.earth ? 2 : 1, pts });
test('a side road that stops at the middle of another is joined to it, and the made road is preferred', () => {
  const net = network([line(KIND.paved, P(0, 0), P(20, 0)), line(KIND.paved, P(10, 0.02), P(10, 10)), line(KIND.earth, P(0, 0.5), P(10, 9.9))]), r = localRoute(net, P(0, 0), P(10, 10));
  assert.ok(r && r.path.some(([la, lo]) => Math.abs(la - 24) < 1e-4 && Math.abs(lo - 90.01) < 1e-4)); assert.ok(!r.kinds.slice(1, -1).includes(KIND.earth)); assert.equal(r.kinds.length, r.path.length - 1);
});
test('no road near, or no way through, gives nothing instead of an invented road', () => {
  const net = network([line(KIND.paved, P(0, 0), P(5, 0)), line(KIND.paved, P(9, 0), P(14, 0))]);
  assert.equal(localRoute(net, P(0, 0), P(14, 0)), null); assert.equal(localRoute(net, P(0, 40), P(5, 0), 1), null); assert.equal(tilesFor([23, 89], [25, 91]), null); assert.ok(tilesFor(P(0, 0), P(10, 0)).length <= 8);
});
test('stretches with no road are marked so, never drawn as a road', () => {
  const main = { path: [P(0, 0), P(0, 5), P(20, 5), P(20, 9)], start: 0.55, turns: [{ km: 1, kind: 'left' }], refs: ['N5'] }, t = joinTrip({ from: P(0, 0), to: P(20, 9), main, first: { path: [P(0, 0), P(0, 1), P(0, 5)], kinds: [KIND.none, KIND.earth] } });
  assert.deepEqual(t.spans.map((s) => s.kind), [KIND.none, KIND.earth, KIND.main, KIND.none]); assert.equal(kindAt(t.spans, 0.3), KIND.earth); assert.equal(kindAt(t.spans, t.km), KIND.none); assert.ok(t.end < t.km && t.start > 0); assert.equal(t.cum.length, t.path.length);
  const bare = joinTrip({ from: P(0, 0), to: P(3, 3) }); assert.equal(bare.onRoad, false); assert.deepEqual(bare.spans.map((s) => s.kind), [KIND.none]);
});
test('reads roads from a vector tile and cuts them at its edge', () => {
  const v = (n) => { const o = []; do { o.push((n & 127) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; }, f = (id, w, b) => [...v(id * 8 + w), ...(w === 2 ? [...v(b.length), ...b] : b)], str = (s) => [...new TextEncoder().encode(s)], z = (n) => (n < 0 ? -2 * n - 1 : 2 * n);
  const geo = [9, z(-100), z(2048), (1 << 3) | 2, z(4296), z(0)].flatMap(v), feat = [...f(2, 2, [0, 0].flatMap(v)), ...f(3, 0, v(2)), ...f(4, 2, geo)];
  const tile = Uint8Array.from(f(3, 2, [...f(1, 2, str('transportation')), ...f(2, 2, feat), ...f(3, 2, str('class')), ...f(4, 2, f(1, 2, str('minor'))), ...f(5, 0, v(4096))])), [r] = readTile(tile.buffer, 14, 12290, 7050);
  assert.equal(r.kind, KIND.paved); assert.ok(Math.abs(r.pts[0][1] - ((12290 / 16384) * 360 - 180)) < 1e-9); assert.ok(Math.abs(r.pts.at(-1)[1] - ((12291 / 16384) * 360 - 180)) < 1e-9);
});
test('names on the way come in order, once, in their own script; far and nameless places are left out', () => {
  const path = [P(0, 0), P(10, 0), P(20, 0)], t = joinTrip({ from: path[0], to: path[2], only: { path, kinds: [0, 0] } }), n = (bn, en) => ({ bn, en });
  const tile = { towns: [{ kind: 'town', name: n('নাটোর', 'Natore'), loc: P(15, 5) }, { kind: 'town', name: n('দূর', 'Far'), loc: P(15, 60) }], stops: [{ kind: 'fuel', name: n('পাম্প', 'Pump'), loc: P(5, 1) }], rivers: [{ name: n('আত্রাই নদী', 'Atrai'), pts: [P(8, -5), P(8, 5)] }] };
  const w = alongWay(t, [tile, tile]); assert.deepEqual(w.map((x) => x.name.en), ['Pump', 'Atrai', 'Natore']); assert.ok(w[0].km < w[1].km && Math.abs(w[1].km - t.km * 0.4) < 0.01);
  assert.equal(crossings(t, [P(8, 1), P(8, 5)]).length, 0); assert.ok(tilesAlong(t, 14).length >= 1);
  assert.deepEqual(nameOf({ name: 'আত্রাই নদী', 'name:en': 'Atrai River' }), { bn: 'আত্রাই নদী', en: 'Atrai River' }); assert.deepEqual(nameOf({ name: 'Old Terminal', 'name:en': 'bangladesh' }), { bn: 'Old Terminal', en: 'Old Terminal' }); assert.equal(nameOf({ name: ' ' }), null); assert.deepEqual(nameOf({ name: 'Rahman Petrol Pump রহমান পেট্রোল পাম্প' }), { bn: 'রহমান পেট্রোল পাম্প', en: 'Rahman Petrol Pump' });
  assert.equal(roadNow({ turns: [{ km: 2, ref: 'N6' }, { km: 9, ref: 'N5' }] }, 5), 'N6'); assert.equal(roadNow({ turns: [] }, 5), null);
});
