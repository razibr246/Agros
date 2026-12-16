import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companionsFor, fertFor, landEquivalent, timeline, rowUnit, checkRecords, recordById, noneFound, weightWord, km } from './companion.js';
import { INTERCROPS, CHECKED } from '../data/support/intercrops.js';

test('every companion record carries its source, place and both languages', () => {
  assert.deepEqual(checkRecords(), []);
  assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(INTERCROPS.length >= 8);
});

test('wheat finds wheat + mustard as the main crop; mustard finds it as the added crop', () => {
  const w = companionsFor('wheat');
  assert.equal(w[0].rec.id, 'wheat_mustard');
  assert.equal(w[0].role, 'main');
  const m = companionsFor('mustard').map((x) => [x.rec.id, x.role]);
  assert.ok(m.some(([id, role]) => id === 'wheat_mustard' && role === 'partner'));
  assert.ok(m.some(([id, role]) => id === 'lentil_mustard' && role === 'partner'));
});

test('a pair the trial found worse than the crop alone comes last, never first', () => {
  const t = companionsFor('tomato');
  assert.equal(t[0].rec.id, 'tomato_spinach');
  assert.equal(t.at(-1).rec.id, 'tomato_redamaranth');
  assert.equal(t.at(-1).rec.verdict, 'avoid');
  assert.ok(t.at(-1).rec.findings.bcr < t.at(-1).rec.findings.bcrSole);
});

test('relay lentil shows for lentil only, not for the Aman it is sown into as a Rabi pick', () => {
  assert.ok(companionsFor('lentil').some((x) => x.rec.id === 'aman_lentil_relay' && x.role === 'partner'));
  assert.equal(companionsFor('aman').length, 0);
});

test('boro pairs are only for dry direct-seeded boro; aus has none and says so', () => {
  const b = companionsFor('boro');
  assert.equal(b.length, 1);
  assert.equal(b[0].rec.needs, 'dsr');
  assert.equal(companionsFor('aus').length, 0);
  assert.ok(noneFound('aus').bn && noneFound('aus').en);
});

test('distance to the trial is rounded to 10 km and orders equals', () => {
  const near = companionsFor('mungbean', { lat: 22.5, lon: 89.5 });
  assert.equal(near[0].rec.id, 'mungbean_sesame');
  assert.equal(near[0].km % 10, 0);
  assert.ok(Math.abs(km({ lat: 23.77, lon: 90.38 }, { lat: 22.8, lon: 90.3 }) - 108) < 5);
});

test('fertiliser: nutrient doses become urea, TSP, MoP for the farmer’s own land', () => {
  // relay lentil 20-18-20 N-P-K per ha on 100 decimal (0.4047 ha)
  const f = fertFor(recordById('aman_lentil_relay'), 100);
  const by = Object.fromEntries(f.lines.map((l) => [l.nutrient, l]));
  assert.equal(by.N.nutrientKg, 8.09);
  assert.equal(by.N.product.id, 'urea');
  assert.equal(by.N.kg, round2((20 / 0.46) * 0.4047));
  assert.equal(by.P.kg, round2((18 / 0.2) * 0.4047));
  assert.equal(by.K.kg, round2((20 / 0.5) * 0.4047));
});

test('fertiliser: P2O5 and K2O are turned into P and K before the fertiliser', () => {
  const f = fertFor(recordById('wheat_mustard'), 33);
  const p = f.lines.find((l) => l.written === 'P2O5');
  assert.equal(p.nutrient, 'P');
  assert.equal(p.kg, round2(((80 * 0.4364) / 0.2) * 33 * 0.004047));
});

test('fertiliser: product doses are scaled as they are; ambiguous doses are scaled but never converted', () => {
  const b = fertFor(recordById('boro_dsr_leafy'), 33);
  assert.equal(b.lines.find((l) => l.product.id === 'urea').kg, round2(300 * 33 * 0.004047));
  const l = fertFor(recordById('lentil_mustard'), 33);
  assert.equal(l.basis, 'asWritten');
  assert.ok(l.lines.every((x) => x.kg == null && x.asWritten > 0));
  assert.ok(recordById('lentil_mustard').fertNote.bn);
  assert.equal(fertFor(recordById('jute_leafy_mixed'), 33), null);
});

test('land equivalent ratio on the farmer’s land, and grams under a kilo', () => {
  assert.deepEqual(landEquivalent(recordById('wheat_mustard'), 40), { ler: 1.45, areaDec: 40, soleDec: 58, extraDec: 18 });
  assert.equal(landEquivalent(recordById('tomato_spinach'), 40), null); // the tomato trial gave no LER
  assert.equal(weightWord(0.25), '250 g');
  assert.equal(weightWord(3.14, 'bn'), '৩.১ কেজি');
});

test('timeline and row drawing follow the record', () => {
  const t = timeline(recordById('tomato_spinach'));
  assert.equal(t.from, -30);
  assert.equal(t.to, 118);
  assert.deepEqual(rowUnit(recordById('wheat_mustard')).unit, ['M', 'M', 'M', 'P']);
  assert.deepEqual(rowUnit(recordById('tomato_spinach')).unit, ['M', 'P', 'P', 'P']);
  assert.equal(rowUnit(recordById('mungbean_sesame')).broadcast, true);
});

function round2(x) { return Math.round(x * 100) / 100; }
