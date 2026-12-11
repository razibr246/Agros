// Which rice season a place's climate suits (scripts/build/train_rice_season_fit.py): NASA POWER climate normals at
// each district's centre against its main rice season by area (BBS 2022-23). The honest score leaves out a whole
// region at a time; the seven upazilas' fits come from a model that saw their districts, so they are not evidence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const m = JSON.parse(readFileSync(new URL('../data/models/rice_season_fit.json', import.meta.url)));

test('climate beats always-Aman when whole regions are held out, and the score is kept as counts', () => {
  const r = m.results.leaveRegionOut;
  assert.equal(m.provenance.chosenOn, 'leaveRegionOut');
  const best = r[m.provenance.chosen];
  assert.ok(best.correct > r.majority.correct, `${best.correct} vs ${r.majority.correct} of ${best.n}`);
  assert.equal(best.n, 64);
  assert.equal(best.wrong.length, best.n - best.correct);
  assert.ok(best.correct / best.n < 0.95, 'measured well below 95%: a guide for the season, never a verdict');
});

test('each upazila gets a share for Aus, Aman and Boro that adds to one', () => {
  assert.equal(Object.keys(m.upazilas).length, 7);
  for (const [uz, p] of Object.entries(m.upazilas)) assert.ok(Math.abs(p.aus + p.aman + p.boro - 1) < 0.01, uz);
});
