import test from 'node:test';
import assert from 'node:assert/strict';
import { ShapeUtils, Vector2 } from 'three';
import { addHouse, areaOf, boxAround, houseKind, tidy, yardTrees, KIND } from './townShape.js';

const tri = (r) => ShapeUtils.triangulateShape(r.map((p) => new Vector2(...p)), []);
const rect = (w, d, t = 0) => tidy([[0, 0], [w, 0], [w, d], [0, d], [0, 0]].map(([x, z]) => [x * Math.cos(t) - z * Math.sin(t), x * Math.sin(t) + z * Math.cos(t)]));
const fresh = () => ({ pos: [], nor: [], col: [], look: [], idx: [] });
const L = tidy([[0, 0], [20, 0], [20, 8], [8, 8], [8, 20], [0, 20]]);

test('an outline loses its closing corner and always turns one way', () => {
  assert.equal(rect(8, 5).length, 4); assert.ok(areaOf(rect(8, 5)) > 0); assert.ok(areaOf(tidy([...rect(8, 5)].reverse())) > 0);
});
test('the box around a turned house keeps its size, long side first', () => {
  const b = boxAround(rect(5, 9, 0.6)); assert.ok(Math.abs(b.a - 4.5) < 1e-6 && Math.abs(b.b - 2.5) < 1e-6 && Math.abs(b.fill - 1) < 1e-6);
});
test('a height on the map is kept; a small village home without one gets a tin roof', () => {
  assert.equal(houseKind(rect(20, 15), 21, true, 4).height, 21); assert.equal(houseKind(rect(8, 5), 5, false, 4).shed, true); assert.equal(houseKind(L, 5, false, 4).shed, false);
});
test('every face looks the way its normal says, on both kinds of house', () => {
  for (const [r, o] of [[rect(9, 5, 0.4), {}], [rect(22, 14, 1.1), { height: 12 }], [L, { height: 9 }]]) {
    const g = fresh(), at = (i) => g.pos.slice(i * 3, i * 3 + 3); addHouse(g, r, { seed: 7, ...o }, tri);
    assert.equal(g.look.length / 4, g.pos.length / 3); assert.ok(g.pos.every(Number.isFinite) && g.nor.every(Number.isFinite));
    for (let i = 0; i < g.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(g.idx[i + k])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], q = g.nor.slice(g.idx[i] * 3, g.idx[i] * 3 + 3);
      assert.ok(n[0] * q[0] + n[1] * q[1] + n[2] * q[2] > 0, `face ${i / 3} of kind ${g.look[g.idx[i] * 4 + 2]}`);
    }
  }
});
test('the flat roof covers the outline, no more', () => {
  const g = fresh(); addHouse(g, L, { height: 9, seed: 2 }, tri); let a = 0;
  for (let i = 0; i < g.idx.length; i += 3) if (g.look[g.idx[i] * 4 + 2] === KIND.flatRoof) a += Math.abs(areaOf([0, 1, 2].map((k) => [g.pos[g.idx[i + k] * 3], g.pos[g.idx[i + k] * 3 + 2]])));
  assert.ok(Math.abs(a - areaOf(L)) < 1e-6);
});
test('a yard tree never stands in a house', () => {
  const homes = Array.from({ length: 40 }, (_, i) => ({ ...houseKind(rect(8, 5), 5, false, i), shed: true, seed: i, x: (i % 8) * 14, z: Math.floor(i / 8) * 13 })), t = yardTrees(homes);
  assert.ok(t.length > 5); for (const p of t) for (const h of homes) assert.ok(Math.hypot(h.x - p.x, h.z - p.z) > Math.hypot(4, 2.5));
});
