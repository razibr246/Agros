import test from 'node:test';
import assert from 'node:assert/strict';
import { REMEDIES, BOOK_REMEDIES, STEPS, VIDEOS } from '../data/knowledge/disease_remedies.js';
import { solutionFor, solutionInText, sharedSteps, saySolution, solutionForChat, solvedCropIn, solvedProblems } from './cropSolution.js';
import { ladder, photoSolution, kindOfClass, KINDS } from './cropLadder.js';
import { TOOLS } from './agrosTools.js';
import { officerRequest, toldFarmer } from './doctorRouting.js';
import { queryChakraLLM } from './chakraLLM.js';
import { CROP_CLASS_NAMES } from './cropModels.js';
import { problemsFor } from './problems.js';
import { detectRedLines } from './replyCheck.js';
import { ACTIVES, NEVER } from '../data/knowledge/medicines.js';

const SPRAY = /স্প্রে|গ্রাম|মি\.? ?লি|নাশক|spray|fungicide|insecticide|\bml\b|\d\s*g\b/i;
const SPRAY_DOSE = /গ্রাম|লিটার|ছত্রাকনাশক|কীটনাশক|fungicide|insecticide|\bml\b/i;
test('no step names a spray, product or dose, and every step used exists in both languages', () => {
  for (const [id, s] of Object.entries(STEPS)) { assert.ok(s.bn && s.en && s.on, id); assert.doesNotMatch(`${s.bn} ${s.en}`, ['water_jet', 'soap_water'].includes(id) ? SPRAY_DOSE : SPRAY, id); } // these two spray clean water
  for (const [crop, g] of Object.entries(REMEDIES)) for (const [id, r] of Object.entries(g.of)) {
    assert.ok(r.now.length + r.next.length, `${crop}/${id}`);
    for (const k of [...r.now, ...r.next]) assert.ok(STEPS[k], `${crop}/${id}: ${k}`);
    if (CROP_CLASS_NAMES[crop]) assert.ok(solutionFor(crop, id).source.url.endsWith(`/crop/${g.cropId}/list`));
  }
  for (const [crop, v] of Object.entries(VIDEOS)) for (const id of Object.keys(v)) assert.ok(solutionFor(crop, id).video, `${crop}/${id}`);
});

test('a class without a checked page has no solution', () => {
  assert.equal(solutionFor('lentil', 'ascochyta_blight'), null);
  assert.equal(solutionFor('boro', 'healthy'), null);
  assert.equal(solutionFor('boro', 'blast').now[0].id, 'keep_water');
});

test('a problem named in words is found, and a vague question is not guessed', () => {
  assert.equal(solutionInText('আমার ধানের ব্লাস্ট রোগ হয়েছে কী করব', 'boro').id, 'blast');
  assert.equal(solutionInText('potato late blight what to do', 'potato').id, 'late_blight');
  assert.equal(solutionInText('গাছে পোকা ধরছে কী করব?', 'boro'), null);
  assert.equal(solvedCropIn('আলুর নাবি ধসা'), 'potato');
  assert.doesNotMatch(saySolution(solutionFor('potato', 'late_blight')), /গ্রাম|লিটার/);
});

test('offline Chakra gives the checked steps for a named problem and never picks a disease by itself', () => {
  const r = queryChakraLLM('ধানের ব্লাস্ট রোগ হয়েছে কী করব?', { lang: 'bn', farmer: { last_crop: 'boro' } });
  assert.match(r.reply ?? r.say ?? r.text, /পানি ধরে রাখুন/);
  const v = queryChakraLLM('গাছে পোকা ধরছে কী করব?', { lang: 'bn', farmer: { last_crop: 'boro' } });
  assert.doesNotMatch(v.reply ?? v.say ?? v.text, /মিলে যাচ্ছে/);
});

test('a question that names a problem hands Chakra its steps, and nothing when it names none', () => {
  const c = solutionForChat('আলুর নাবি ধসা হলে কী করব', 'boro');
  assert.equal(c.crop, 'potato'); assert.ok(c.now.length && c.url); assert.match(c.note, /not been confirmed/);
  for (const [q, want] of [['আমার আলুতে মড়ক লাগছে', 'আলুর নাবী ধ্বসা রোগ'], ['গমের মরিচা রোগ', 'গমের পাতার মরিচা রোগ'], ['বেগুনের ঢলে পড়া', 'বেগুনের ঢলেপড়া রোগ'],
    ['ধানের পাতা পোড়া রোগ', 'ধানের ব্যাকটেরিয়াজনিত পাতা পোড়া রোগ'], ['পেঁয়াজের পার্পল ব্লচ', 'পেঁয়াজের পার্পল ব্লচ রোগ']]) assert.equal(solutionForChat(q, 'boro')?.source.normalize('NFC'), want.normalize('NFC'), q);
  assert.equal(solvedCropIn('আমার গাছে দাগ'), null, 'আমার is not mango'); assert.equal(solvedCropIn('আমের গাছে দাগ'), 'mango'); assert.equal(solvedCropIn('মরিচের পাতা'), 'chili');
  for (const q of ['আজ কি সেচ দেব?', 'আজ কি বৃষ্টি হবে', 'গ্রামের কলা বিক্রি', 'ধানের দাম কত']) assert.equal(solutionForChat(q, 'boro'), null, q);
});

test('the ladder: sick and its sort are said from summed probabilities; a withheld model says nothing', () => {
  const a = ladder('wheat', { probs: { brown_rust: 0.4, black_rust: 0.3, yellow_rust: 0.2, aphid: 0.05, healthy: 0.05 } });
  assert.equal(a.sick.verdict, 'sick'); assert.equal(a.kind.id, 'fungus');
  assert.equal(ladder('wheat', { probs: { brown_rust: 0.1, healthy: 0.9 } }).sick.verdict, 'healthy');
  assert.equal(ladder('wheat', { probs: { brown_rust: 0.5, healthy: 0.5 } }).sick.verdict, 'unsure');
  assert.equal(ladder('eggplant', { withheld: true, probs: { wilt: 1 } }), null);
  assert.equal(ladder('mango', { probs: { anthracnose: 0.95, healthy: 0.05 } }).kind, null, 'mango mixes up pest and fungus');
  assert.equal(ladder('boro', { probs: { blast: 1 } }), null, 'no healthy class, no step 1');
});

test('shared steps need at least two candidates that agree', () => {
  assert.deepEqual(sharedSteps('boro', ['blast']), []);
  for (const [crop, list] of Object.keys(CROP_CLASS_NAMES).map((c) => [c, problemsFor(c)])) assert.ok(!sharedSteps(crop, list.map((p) => p.key)).some((s) => ['pull_plants', 'drain_week'].includes(s.id)), crop);
  assert.ok(sharedSteps('boro', ['sheath_blight', 'narrow_brown_spot']).some((s) => s.id === 'wet_dry'));
});

test('Chakra gets a named solution only when the record allows the name, else only the shared steps', () => {
  const named = { id: 'blast', key: 'blast' };
  assert.ok(photoSolution('boro', { level: 'confirmed', mayAdviseControl: true, named, candidates: [named] }).solution);
  const maybe = photoSolution('boro', { level: 'possible', mayAdviseControl: false, named, candidates: [{ id: 'sheath_blight' }, { id: 'narrow_brown_spot' }] });
  assert.equal(maybe.solution, undefined); assert.ok(maybe.safe_steps.length);
  assert.deepEqual(photoSolution('boro', { level: 'unreadable', candidates: [] }), {});
});

test('the tool other agents call gives the same answer, and lists what it covers when it has none', () => {
  const t = TOOLS.find((x) => x.name === 'get_crop_solution');
  assert.deepEqual(t.run({ crop: 'boro', name: 'blast' }).now, solutionFor('boro', 'blast').now);
  const no = t.run({ crop: 'boro', name: 'zzz' }); assert.equal(no.found, false); assert.ok(no.covered.includes('blast'));
  for (const { crop, id } of solvedProblems()) { const k = kindOfClass(crop, id); assert.ok(k === null || KINDS[k], `${crop}/${id} ${k}`); }
});

test('the handbook joins the guide: new problems, both sources named, and no advice that contradicts itself', () => {
  for (const [crop, g] of Object.entries(BOOK_REMEDIES)) for (const [id, r] of Object.entries(g)) {
    for (const k of [...r.now, ...r.next]) assert.ok(STEPS[k], `${crop}/${id}: ${k}`);
    if (CROP_CLASS_NAMES[crop]) assert.ok(CROP_CLASS_NAMES[crop][id], `${crop}/${id} is not a class`);
    assert.ok(solutionFor(crop, id).sources.some((x) => x.page.includes(r.page)));
  }
  const late = solutionFor('potato', 'late_blight'); assert.equal(late.sources.length, 2);
  assert.equal(late.now[0].id, 'stop_water'); assert.ok(!late.now.some((x) => x.id === 'morning_water'));
  assert.equal(solutionFor('lentil', 'rust').kind, 'fungus');
  assert.match(saySolution(solutionFor('wheat', 'spot_blotch')), /পরের ফসলের জন্য/);
  assert.equal(solutionForChat('সরিষার পাতা ঝলসানো রোগ', 'boro').crop, 'mustard');
});

test('the officer reads what the farmer was already told, with no spray in it', () => {
  const phone = { probs: { fungal: 0.6, late_blight: 0.3, healthy: 0.1 } };
  const visual = { level: 'possible', candidates: [{ key: 'fungal', bn: 'ছত্রাকজনিত রোগ', en: 'Fungal disease', prob: 0.6 }] };
  const r = officerRequest({ farmer: { id: 'f1' }, crop: 'potato', visual, route: { why: null, priority: 'High' }, phone, match: { id: 'late_blight', bn: 'নাবি ধসা', en: 'Late blight' }, today: '2026-12-23', id: 'x' });
  assert.match(r.text.en, /looked sick, probably a fungus/); assert.match(r.text.en, /Stop irrigating/); assert.match(r.text.bn, /সেচ বন্ধ রাখুন/);
  assert.doesNotMatch(`${r.text.en} ${r.text.bn}`, SPRAY_DOSE);
  assert.equal(toldFarmer({ crop: 'boro', visual: { level: 'unknown', candidates: [] } }), null);
});

test('two ways to fight a problem: farming steps, and the kinds of medicine the guide names, never a brand, a dose or a dropped one', () => {
  let named = 0;
  for (const { crop, id } of solvedProblems()) {
    const s = solutionFor(crop, id);
    for (const m of s.medicine) { named++; assert.ok(ACTIVES[m.id] && !NEVER.some((x) => m.en.toLowerCase().includes(x)), `${crop}/${id}/${m.id}`); }
    assert.equal(s.medicineRules.length > 0, s.medicine.length > 0, `${crop}/${id}: a medicine never stands without its rules`);
    assert.doesNotMatch(JSON.stringify([s.medicine, s.medicineRules]), /\d+\s*(গ্রাম|মিলি|লিটার|g|ml)|[০-৯]+\s*(গ্রাম|মিলি|লিটার)/, `${crop}/${id}`);
    const now = s.now.map((x) => x.id);
    assert.ok(!(now.includes('stop_water') && now.includes('morning_water')) && !(now.includes('keep_water') && now.includes('drain_week')), `${crop}/${id} contradicts itself`);
  }
  assert.ok(named > 100);
  const said = saySolution(solutionFor('rice', 'brown_planthopper'));
  assert.match(said, /১৬১২৩/); assert.deepEqual(detectRedLines({ reply: said, message: '' }).violations, []);
});

test('every crop of the picker has ten problems or more, but for the two with no reliable source', () => {
  const short = [...new Set(solvedProblems().map((x) => x.crop))].filter((c) => !['tomatofruit', 'potatotuber'].includes(c) && problemsFor(c).length < 10);
  assert.deepEqual(short.sort(), ['hogplum', 'malabar']);
});
