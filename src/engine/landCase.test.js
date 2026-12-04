import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateApplication, buildApplication, addWitness } from './landApplication.js';
import { measureQuality, landSummary, landCase, POS_ERR_M, STANDARD_BIGHA_DEC } from './landCase.js';
import { LAND_LAW, lawById } from '../data/knowledge/landLaw.js';
import { UNIT_M2 } from './landgeom.js';

// A ~30 m square field near Deopara, Godagari, as GeoJSON [lon, lat].
const sq = (lat, lon, d = 0.00027) => ({ type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] });
const field = sq(24.4162, 88.491);
const form = { upazila: 'godagari', union: 'Deopara', mouza: 'দেওপাড়া', jl: '৪২', dag: '১২৩৪', khatian: '৫৬', survey: 'RS', declaredDec: '22', boundary: field, boundarySource: 'drawn', consent: true };
const farmer = { id: 'acc1', role: 'farmer', name: 'Rahim' };
const make = (over = {}, id = 'SL-2026-00001-X', who = farmer) => buildApplication(who, validateApplication({ ...form, ...over }).value, { id, at: '2026-12-01T00:00:00Z' });

test('measureQuality gives a range that narrows from a photo trace to GPS to a survey', () => {
  const drawn = measureQuality(field, { source: 'drawn' });
  const gps = measureQuality(field, { source: 'gps', gpsAccM: 1.5 });
  const survey = measureQuality(field, { source: 'survey' });
  assert.ok(drawn.dec > 20 && drawn.dec < 25, `area ${drawn.dec}`);
  assert.equal(drawn.posErrM, POS_ERR_M.drawn);
  assert.ok(drawn.plusMinusDec > gps.plusMinusDec && gps.plusMinusDec > survey.plusMinusDec);
  // ±2 sd of perimeter × corner error
  assert.ok(Math.abs(drawn.plusMinusDec - (2 * drawn.perimeterM * 3) / UNIT_M2.decimal) < 1e-9);
  assert.equal(drawn.grade, 'rough'); // a 30 m field traced on a photo: ±3 m corners is a large share
  assert.equal(survey.grade, 'fair'); // even surveyed, a 30 m field's edge is a tenth of its area
  assert.equal(measureQuality(sq(24.4162, 88.491, 0.0009), { source: 'survey' }).grade, 'good'); // ~100 m field
  assert.ok(drawn.advice.length >= 1);
});

test('measureQuality says whether the declared area fits the measured range', () => {
  const inside = measureQuality(field, { source: 'drawn', declaredDec: 22 });
  const above = measureQuality(field, { source: 'survey', declaredDec: 40 });
  assert.equal(inside.declaredInRange, true);
  assert.equal(above.declaredInRange, false);
  assert.ok(above.advice.some((a) => /above/.test(a.en)));
  assert.equal(measureQuality(null), null);
});

test('landSummary adds a farmer’s fields and leaves out withdrawn ones', () => {
  const a = make({}, 'A'), b = make({ boundary: sq(24.42, 88.495), dag: '99' }, 'B'), c = { ...make({}, 'C'), status: 'withdrawn' };
  const s = landSummary([a, b, c]);
  assert.equal(s.count, 2);
  assert.ok(Math.abs(s.declaredDec - 44) < 1e-9);
  assert.ok(Math.abs(s.bigha - Math.max(s.drawnDec, 44) / STANDARD_BIGHA_DEC) < 1e-9);
  assert.equal(s.taxWaived, true);
  assert.equal(s.overCeiling, false);
  assert.equal(s.mouzaCount, 1);
});

test('landCase runs every crew member, cites the law only where something disagrees, and leaves the decision to the officer', () => {
  const clean = landCase(make({ boundarySource: 'gps' }), { others: [] });
  assert.deepEqual(clean.steps.map((s) => s.agent), ['records', 'surveyor', 'neighbours', 'law', 'office']);
  assert.equal(clean.decidedBy, 'officer');
  assert.ok(!clean.laws.includes('lcpa-s4'), 'no fraud section when nothing clashes');

  // a second person claims the same mouza, JL and dag on the same field
  const mine = make({}, 'SL-2026-00001-X');
  const theirs = make({}, 'SL-2026-00002-X', { id: 'acc2', role: 'farmer', name: 'Karim' });
  const c = landCase(mine, { others: [theirs] });
  const records = c.steps.find((s) => s.agent === 'records');
  assert.equal(records.state, 'attention');
  assert.equal(c.next.officer.action, 'refer');
  for (const id of ['lcpa-s4', 'sat-143']) assert.ok(c.laws.includes(id), `cites ${id}`);
  assert.ok(c.laws.every((id) => lawById(id)), 'every cited id exists');
});

test('a disputed bund points to the boundary-damage section, and a neighbour still to answer is waiting', () => {
  let app = make({ chauhaddi: [{ side: 'north', kind: 'neighbour', name: 'Selina' }] });
  const waiting = landCase(app, { others: [] });
  assert.equal(waiting.steps.find((s) => s.agent === 'neighbours').state, 'waiting');
  app = addWitness(app, { side: 'north', says: 'disagree', via: 'officer_call', name: 'Selina', note: 'The bund moved 1 m north', actor: { id: 'uao1', role: 'officer', upazila: 'godagari' }, at: '2026-12-02T00:00:00Z' }).app;
  const disputed = landCase(app, { others: [] });
  assert.equal(disputed.steps.find((s) => s.agent === 'neighbours').state, 'attention');
  assert.ok(disputed.laws.includes('lcpa-s10'));
});

test('every land-law passage carries its source and stays unreviewed until a person checks it', () => {
  for (const p of LAND_LAW) {
    assert.match(p.url, /^http:\/\/bdlaws\.minlaw\.gov\.bd\/act-\d+\/section-\d+\.html$/);
    assert.ok(p.quote.length > 40 && p.section && p.summary.bn && p.summary.en);
    assert.equal(p.reviewedBy, null);
  }
  assert.equal(new Set(LAND_LAW.map((p) => p.id)).size, LAND_LAW.length);
});
