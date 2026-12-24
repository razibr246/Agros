import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { packShapes, fineShapes, makeTrack, metres, turn, layersFor, livelyStart, LAYER_TONS } from './roadTrack.js';
import { buildGraph, routeBetween, routeShape } from './exchange.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const roads = read('../data/region/roads_bd.json');

test('packed shapes come back as they went in, also over a step too long for 16 bits', () => {
  const r = { nodes: [[23.5, 90.1], [24.9, 90.9]], edges: [[0, 1, 170, null], [1, 0, 170, null]] };
  const shapes = [[23.5, 90.1, 23.50012, 90.10007, 24.9, 90.9], [24.9, 90.9, 23.5, 90.1]];
  const get = fineShapes(packShapes(r.nodes, r.edges, shapes), r);
  assert.deepEqual(get(0).slice(0, 4), [23.5, 90.1, 23.50012, 90.10007]);
  for (const e of [0, 1]) assert.deepEqual(get(e).slice(-2), shapes[e].slice(-2));
});

test('a file made for other roads is refused', () => {
  const r = { nodes: [[23, 90], [23.1, 90]], edges: [[0, 1, 11, null]] };
  assert.equal(fineShapes(packShapes(r.nodes, r.edges, [[23, 90, 23.1, 90]]), { ...r, edges: [...r.edges, [1, 0, 11, null]] }), null);
});

test('the shipped fine roads belong to roads_bd.json: every edge joins its own two junctions and keeps its length', () => {
  const file = new URL('../../public/geo/roads_fine.bin', import.meta.url);
  assert.ok(existsSync(file), 'run scripts/build/build_roads_fine.mjs');
  const b = readFileSync(file), get = fineShapes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), roads);
  assert.ok(get);
  let off = 0, fine = 0, km = 0;
  roads.edges.forEach(([a, z, d], e) => {
    const f = get(e), p = [f[0], f[1]], q = [f.at(-2), f.at(-1)];
    assert.ok(metres(p, roads.nodes[a]) < 2 && metres(q, roads.nodes[z]) < 2, `edge ${e} ends elsewhere`);
    let m = 0; for (let i = 2; i < f.length; i += 2) m += metres([f[i - 2], f[i - 1]], [f[i], f[i + 1]]);
    fine += m / 1000; km += d; if (Math.abs(m / 1000 - d) > Math.max(0.1, d * 0.06)) off++;
  });
  assert.ok(Math.abs(fine / km - 1) < 0.01, `${fine.toFixed(0)} km against ${km.toFixed(0)}`);
  assert.ok(off / roads.edges.length < 0.02, `${off} edges with another length`);
});

test('a truck on a track: ends, middle, and a heading that follows the road', () => {
  const t = makeTrack([[23, 90], [23, 90], [23.1, 90], [23.1, 90.1]]);
  assert.equal(t.pts.length, 3);
  assert.deepEqual(t.at(-5), [23, 90]); assert.deepEqual(t.at(1e9), [23.1, 90.1]);
  assert.ok(Math.abs(t.heading(500)) < 0.01 || Math.abs(t.heading(500) - 360) < 0.01);
  assert.ok(Math.abs(t.heading(t.len - 500) - 90) < 0.1);
  assert.ok(Math.abs(metres([23, 90], t.at(4000)) - 4000) < 1);
  const u = buildGraph(roads), r = routeBetween(u, [23.81, 90.41], [22.36, 91.78]), tr = makeTrack(routeShape(roads, r));
  assert.ok(tr.len / 1000 > r.km * 0.93 && tr.len / 1000 < r.km * 1.05);
});

test('turn takes the short way round', () => { assert.equal(turn(350, 10), 20); assert.equal(turn(10, 350), -20); });

test('layers hold the tons they stand for', () => {
  assert.equal(layersFor(0), 0); assert.equal(layersFor(0.5), 1); assert.equal(layersFor(LAYER_TONS), 1); assert.equal(layersFor(LAYER_TONS + 0.1), 2); assert.equal(layersFor(224), 56);
});

test('the replay opens at a moment with trucks on the road', () => {
  const rp = read('../data/region/exchange_replay.json'), at = livelyStart(rp);
  assert.ok(rp.trips.filter((x) => x.dep <= at && at < Math.min(x.arr, x.done ?? x.arr)).length >= 14);
});
