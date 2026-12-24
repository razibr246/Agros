// The field's story: what stands on the ground comes before any pattern, and nothing is claimed that no pass shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readField, groundOf, groundState, stateNow, STANDING, BARE } from './fieldwatch.js';
import { fieldStory } from './fieldStory.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const P = (d, ndvi, x = {}) => ({ d, ndvi, sd: 0.04, ndmi: 0.2, ndwi: -0.5, water: 0, ...x });
const winter = (y) => [P(`${y}-11-05`, 0.31), P(`${y}-11-20`, 0.27), P(`${y}-12-15`, 0.62)];
const mustard = [...winter(2025), P('2026-01-05', 0.66), P('2026-01-25', 0.45), P('2026-02-10', 0.22, { water: 0.6 }), P('2026-03-01', 0.24, { water: 0.4 }), P('2026-03-25', 0.5), P('2026-04-15', 0.77), P('2026-05-05', 0.7), P('2026-05-25', 0.34)];
const story = (series, x = {}) => fieldStory({ reading: readField({ series }, { today: Date.UTC(2026, 11, 24) }), areaDec: 54, ...x });

test('a green field after bare ground: the crop and how much come first, with how long it has been growing', () => {
  const s = story([...mustard, ...winter(2026)]);
  assert.equal(s.state, 'standing');
  assert.equal(s.crop, 'mustard');
  assert.match(s.title.en, /mustard/i);
  assert.match(s.lines[0].bn, /৫৪ শতক/);
  assert.match(s.lines.find((l) => l.key === 'age').en, /in the 25 days since/);
  assert.match(s.lines.find((l) => l.key === 'before').en, /mustard, then boro/i);
  assert.ok(s.candidates.length >= 1 && s.candidates.every((c) => c.crop !== 'boro'), 'Boro is not in the ground in December');
});

test('bare ground is called empty, whatever the pattern says, and the next crop is only an "if"', () => {
  const s = story([...mustard.map((o) => (o.d < '2026-02-01' ? { ...o, ndvi: 0.26 } : o)), P('2026-11-05', 0.38), P('2026-11-25', 0.3), P('2026-12-18', 0.22)]);
  assert.equal(s.state, 'bare');
  assert.equal(s.crop, null);
  assert.equal(s.title.en, 'The field is empty now');
  assert.equal(s.next, 'boro');
  assert.match(s.lines[0].en, /If it goes like last winter, boro rice comes next/);
  assert.equal(s.problems.some((f) => f.kind === 'vigour'), false, 'no weak crop where there is no crop');
});

test('a satellite never names a disease; the last leaf photo does', () => {
  const series = [...mustard, ...winter(2026)];
  assert.match(story(series).lines.find((l) => l.key === 'disease').en, /cannot name a disease/);
  const d = story(series, { doctor: { name: { bn: 'পাতা ঝলসা', en: 'Leaf blight' }, date: Date.UTC(2026, 11, 20) } }).lines.find((l) => l.key === 'disease');
  assert.match(d.en, /Leaf blight/);
});

test('surroundings are told only from their record, and the neighbours only for the same days', () => {
  const series = [...mustard, ...winter(2026)], around = { landcover_year: '2023', cover: { crops: 0.7, trees: 0.2, built: 0.08, water: 0.02 }, pass: '2026-12-15', now: { green: 0.6, bare: 0.2, water: 0 } };
  assert.equal(story(series).lines.some((l) => l.key === 'around'), false);
  const s = story(series, { around });
  assert.equal(s.lines.find((l) => l.key === 'around').en, 'Within 300 m, on the 2023 land map: farmland 70%, trees 20%, villages and homes 8%.');
  assert.ok(s.lines.some((l) => l.key === 'neighbours'));
  assert.equal(story(series, { around: { ...around, pass: '2026-10-15' } }).lines.some((l) => l.key === 'neighbours'), false);
});

test('the ground through a pattern: mustard, a gap, then Boro', () => {
  const season = { key: 'rabi', year: 2026, start: Date.UTC(2026, 10, 1), end: Date.UTC(2027, 4, 31) };
  assert.deepEqual(groundOf('mustard_boro', season, Date.UTC(2026, 11, 20)), { now: 'mustard', next: 'boro' });
  assert.deepEqual(groundOf('boro', season, Date.UTC(2026, 11, 20)), { now: null, next: 'boro' });
  assert.deepEqual(groundOf('rabi_fallow', season, Date.UTC(2026, 11, 20)), { now: null, next: null });
  assert.equal(groundState(P('2026-12-01', STANDING)), 'standing');
  assert.equal(groundState(P('2026-12-01', BARE - 0.01)), 'bare');
  assert.equal(groundState(P('2026-12-01', 0.1, { ndwi: 0.2 })), 'water');
  // the same thin green: a young crop on the way up, a cut one on the way down
  assert.equal(stateNow([P('2026-12-01', 0.25), P('2026-12-16', 0.36)]), 'young');
  assert.equal(stateNow([P('2026-12-01', 0.7), P('2026-12-16', 0.36)]), 'cut');
});

test('every registered field: a story that agrees with its own last pass, with most fields under a crop', () => {
  const registry = json('../data/fields/parcels.json').parcels, watch = json('../data/fields/field_watch.json').parcels, around = json('../data/fields/field_around.json').parcels;
  let green = 0;
  for (const p of registry) {
    const reading = readField(watch[p.id], { today: Date.UTC(2026, 11, 24) });
    const s = fieldStory({ reading, areaDec: p.area_dec, around: around[p.id] });
    assert.notEqual(s.state, 'notfield', p.id);
    assert.equal(s.state, stateNow(reading.series), p.id);
    if (s.crop) assert.ok(reading.last.ndvi >= BARE, `${p.id}: a crop is named only on green ground`);
    const sum = reading.guess.reduce((a, r) => a + r.p, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9);
    // farmland, or the open char land the map calls range; one field lies inside a village
    const c = around[p.id].cover;
    assert.ok((c.crops ?? 0) + (c.range ?? 0) >= 0.2, `${p.id} lies among open land`);
    if (s.state === 'standing' || s.state === 'young') green++;
  }
  assert.ok(green >= Math.ceil(registry.length * 0.7), `${green} of ${registry.length} fields have a crop standing`);
});
