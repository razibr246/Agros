import test from 'node:test';
import assert from 'node:assert/strict';
import { problemsFor, problemName, onlyOnline, widerCrops, widerIds, widerOf } from './problems.js';
import { STEPS } from '../data/knowledge/disease_remedies.js';
import { ACTIVES } from '../data/knowledge/medicines.js';
import { diseaseCard, KIND_NAMES } from './diseaseCard.js';
import { checkReply, repairReply } from './replyCheck.js';

test('the wider list is whole: names in both languages, known steps, known medicines, a cause the card can say', () => {
  for (const crop of widerCrops()) for (const id of widerIds(crop)) {
    const w = widerOf(crop, id), at = `${crop}/${id}`;
    assert.ok(problemName(crop, id)?.bn && problemName(crop, id)?.en, at);
    for (const k of [...w.now, ...w.next, ...(w.sisterNow ?? []), ...(w.sisterNext ?? [])]) assert.ok(STEPS[k], `${at}: ${k}`);
    for (const m of w.medicine ?? []) assert.ok(ACTIVES[m], `${at}: ${m}`);
    const c = diseaseCard(crop, id); assert.ok(c.kind === null || KIND_NAMES[c.kind], `${at}: ${c.kind}`);
  }
});

test('the online look may choose from the model’s classes and the guide’s, each once, and never "healthy"', () => {
  for (const crop of widerCrops()) { const k = problemsFor(crop).map((x) => x.key); assert.equal(new Set(k).size, k.length, crop); assert.ok(k.length <= 60 && !k.includes('healthy'), crop); }
  assert.equal(problemsFor('boro').length, problemsFor('rice').length);
  assert.ok(onlyOnline('rice', 'brown_planthopper')); assert.ok(!onlyOnline('rice', 'blast')); assert.equal(problemName('rice', 'nothing'), null);
});

test('R13: a medicine is named only when the app or the person named it', () => {
  const ids = (reply, data = {}, message = '') => checkReply({ reply, data, message }).problems.map((p) => p.id);
  assert.ok(ids('ধানে কার্বেন্ডাজিম দিন।').includes('R13_UNLISTED_MEDICINE'));
  assert.ok(!ids('ধানে কার্বেন্ডাজিম দিন।', { crop_solution: { medicine_kinds_in_the_guide: [{ bn: 'কার্বেন্ডাজিম', en: 'carbendazim' }] } }).includes('R13_UNLISTED_MEDICINE'));
  assert.ok(!ids('Carbendazim is a fungicide.', {}, 'What is carbendazim?').includes('R13_UNLISTED_MEDICINE'));
  const reply = 'আক্রান্ত গাছে চিহ্ন দিন। ধানে কার্বেন্ডাজিম দিন।', c = checkReply({ reply });
  const fixed = repairReply(reply, c.problems, {}, 'bn'); assert.doesNotMatch(fixed, /কার্বেন্ডাজিম/); assert.match(fixed, /চিহ্ন দিন/);
});
