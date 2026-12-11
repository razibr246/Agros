import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { photoCoverage, cropOfSet } from './photoCoverage.js';

const json = (n) => JSON.parse(readFileSync(new URL(`../data/models/colab/${n}`, import.meta.url)));

test('cropOfSet drops the set note, keeps the crop', () => {
  assert.equal(cropOfSet('Betel (second set)'), 'Betel');
  assert.equal(cropOfSet('Tomato (Tuta absoluta damage)'), 'Tomato');
  assert.equal(cropOfSet('Brinjal leaf'), 'Brinjal leaf');
});

test('the coverage counts agree with the measured results files and the answer gate', () => {
  const c = photoCoverage({ 95: json('crop_disease_results.json'), 97: json('crop_disease_results_97.json'), 99: json('crop_disease_results_99.json') });
  // same totals as docs/EVIDENCE.md (52 of 73, 46 of 66, 32 of 54), recomputed here from the exact counts
  assert.deepEqual([c.pass[95], c.sets, c.pass[97], c.scored[97], c.pass[99], c.scored[99]], [52, 73, 46, 66, 32, 54]);
  assert.equal(c.groups.reduce((a, g) => a + g.sets.length, 0), c.sets);
  assert.ok(c.crops < c.sets && c.cropsPassing95 <= c.crops);
  // one badge per crop in either language
  assert.equal(new Set(c.groups.map((x) => x.bn)).size, c.groups.length);
  assert.equal(new Set(c.groups.map((x) => x.crop)).size, c.groups.length);
  const g = c.groups.find((x) => x.crop === 'Bean');
  assert.ok(g && g.sets.some((s) => s.key === 'bean_tz' && s.pass95 && s.pass99));
});

test('a set not scored at a bar is null there, never false', () => {
  const c = photoCoverage({ 95: { crops: { a: { en: 'A', bn: 'এ', n: 10, classes: ['x', 'y'], whenSure: { answered: 10, correct: 10, accuracy: 1, cutoffs: [0.8], ci: [0.7, 1] } } } } });
  assert.equal(c.groups[0].sets[0].pass97, null);
  assert.equal(c.scored[97], 0);
});
