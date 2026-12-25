import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diseaseCard, safeSteps, kindOf } from './diseaseCard.js';
import { officerRoute, officerRequest } from './doctorRouting.js';

const TNAU = JSON.parse(readFileSync(new URL('../data/knowledge/tnau_diseases.json', import.meta.url)));

test('a named disease gets its cause from the fetched page and DAE control first', () => {
  const c = diseaseCard('boro', 'blast');
  assert.equal(c.kind, 'fungus');
  assert.match(c.agent, /Magnaporthe oryzae/);
  assert.ok(c.dae && c.dae.control.length, 'DAE text present');
  assert.ok(c.sources.some((s) => /bamis\.gov\.bd/.test(s.url)) && c.sources.some((s) => /tnau/.test(s.url)));
  assert.equal(c.officerNeeded, false);
});

test('no spray, dose or variety from the Indian source is ever shown', () => {
  for (const e of TNAU.entries) {
    for (const s of safeSteps(e.management).steps) {
      assert.doesNotMatch(s, /spray|@|\d\s*(g|kg|ml|ppm|%)\b|mancozeb|carbendazim|variet|\bco\s?\d/i, `${e.id}: ${s}`);
    }
  }
});

test('every TNAU entry keeps its URL, and a cause kind is read from the page, never assumed', () => {
  for (const e of TNAU.entries) assert.match(e.url, /^https:\/\/agritech\.tnau\.ac\.in\//);
  assert.equal(kindOf({ name: 'Bacterial leaf blight', pathogen: 'Xanthomonas oryzae' }), 'bacterium');
  assert.equal(kindOf({ name: 'Leaf X', pathogen: 'Something' }), null);
});

test('a class with no page gets no cause and needs the officer; healthy gets no card', () => {
  assert.equal(diseaseCard('guava', 'dot').kind, null);
  const c = diseaseCard('lentil', 'ascochyta_blight'); // its name says a fungus, but no page of ours does
  assert.equal(c.kind, 'fungus'); assert.equal(c.agent, null); assert.equal(c.officerNeeded, true);
  assert.equal(diseaseCard('boro', 'healthy'), null);
});

test('pests are caused by the pest itself', () => {
  assert.equal(diseaseCard('wheat', 'aphid').kind, 'pest');
});

test('officer routing: unsure photos go to the officer, sure and complete ones do not', () => {
  const card = diseaseCard('boro', 'blast');
  assert.equal(officerRoute({ level: 'confirmed' }, card, { autoConsent: true }).send, false);
  for (const level of ['likely', 'possible', 'unknown']) {
    const r = officerRoute({ level }, null, { autoConsent: true });
    assert.equal(r.send, true); assert.equal(r.auto, true);
  }
  // recognised but no checked cause or DAE control: the officer decides
  assert.equal(officerRoute({ level: 'confirmed' }, diseaseCard('lentil', 'ascochyta_blight')).send, true);
  // no consent: offered, never sent by itself
  assert.equal(officerRoute({ level: 'possible' }, null).auto, false);
  // a bad photo or another crop is retaken, not sent
  assert.equal(officerRoute({ level: 'unreadable' }, null, { autoConsent: true }).send, false);
  assert.equal(officerRoute({ level: 'not_this_crop' }, null, { autoConsent: true }).send, false);
  assert.equal(officerRoute({ level: 'healthy' }, null, { autoConsent: true }).send, false);
});

test('the officer request says why it came and what the model guessed', () => {
  const route = officerRoute({ level: 'possible' }, null, { autoConsent: true });
  const req = officerRequest({ farmer: { id: 'f1', union: 'u' }, crop: 'boro', route, today: '2026-12-17', id: 'CD-1', image: 'data:x',
    visual: { level: 'possible', candidates: [{ key: 'blast', bn: 'ব্লাস্ট', en: 'Blast', prob: 0.71 }] } });
  assert.equal(req.auto, true); assert.equal(req.priority, 'High'); assert.match(req.text.en, /95%.*Blast \(71%\)/);
});
