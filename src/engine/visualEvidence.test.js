import test from 'node:test';
import assert from 'node:assert/strict';
import { visualEvidence, overclaims } from './visualEvidence.js';
import { checkReply, repairReply } from './replyCheck.js';

const blast = { id: 'blast', key: 'wheat_blast', bn: 'গমের ব্লাস্ট', en: 'Wheat blast', prob: 0.97 };
const rust = { id: 'brown_rust', key: 'leaf_rust', bn: 'পাতার মরিচা', en: 'Leaf rust', prob: 0.6 };
const phone = (over) => ({ sure: true, top: blast, ranked: [blast, rust], ...over });
const cloud = (named) => ({ named, findings: named ? [{ ...named }] : [] });

test('a sure phone answer on a validated class is confirmed, and only then may control advice follow', () => {
  const v = visualEvidence({ crop: 'wheat', phone: phone() });
  assert.equal(v.level, 'confirmed');
  assert.equal(v.named.en, 'Wheat blast');
  assert.deepEqual([v.mayName, v.mayAdviseControl, v.officer], [true, true, false]);
});

test('the cloud agreeing keeps it confirmed; the cloud naming something else makes it possible', () => {
  assert.equal(visualEvidence({ phone: phone(), cloud: cloud({ key: 'blast', en: 'Blast', likelihood: 0.8 }) }).level, 'confirmed');
  const v = visualEvidence({ phone: phone(), cloud: cloud({ key: 'leaf_rust', en: 'Leaf rust', likelihood: 0.8 }) });
  assert.equal(v.level, 'possible');
  assert.equal(v.conflict, true);
  assert.equal(v.mayAdviseControl, false);
});

test('a class that has not passed its 95% check is never confirmed: likely when the cloud agrees, possible alone', () => {
  const gated = phone({ sure: false, gated: true });
  assert.equal(visualEvidence({ phone: gated, cloud: cloud({ key: 'wheat_blast', en: 'Wheat blast', likelihood: 0.7 }) }).level, 'likely');
  assert.equal(visualEvidence({ phone: gated }).level, 'possible');
  // the cloud alone (measured on 35 web photos) is not enough to name a disease
  assert.equal(visualEvidence({ cloud: cloud({ key: 'blast', en: 'Blast', likelihood: 0.9 }) }).level, 'possible');
});

test('bad photos and the wrong crop name nothing; healthy needs no disagreement', () => {
  assert.equal(visualEvidence({ quality: { verdict: 'retake' }, phone: phone() }).level, 'unreadable');
  const w = visualEvidence({ gate: { ok: false, seen: 'mango' }, phone: phone() });
  assert.deepEqual([w.level, w.seen, w.mayName], ['not_this_crop', 'mango', false]);
  const h = { id: 'healthy', bn: 'সুস্থ', en: 'Healthy', prob: 0.99 };
  assert.equal(visualEvidence({ phone: { sure: true, healthy: true, top: h, ranked: [h] } }).level, 'healthy');
  assert.equal(visualEvidence({ phone: { sure: true, healthy: true, top: h, ranked: [h] }, cloud: cloud({ key: 'blast', en: 'Blast' }) }).level, 'possible');
  assert.equal(visualEvidence({}).level, 'unknown');
});

test('overclaims: a named disease stated as fact is caught; a hedged one is not, in Bangla and English', () => {
  const v = visualEvidence({ phone: phone({ sure: false, gated: true }) });
  assert.equal(overclaims('Your wheat has Wheat blast. Remove the affected heads.', v).length, 1);
  assert.equal(overclaims('It may be Wheat blast, but show your officer.', v).length, 0);
  assert.equal(overclaims('আপনার গমে গমের ব্লাস্ট হয়েছে।', v).length, 1);
  assert.equal(overclaims('এটি গমের ব্লাস্ট হতে পারে।', v).length, 0);
  assert.deepEqual(overclaims('Your wheat has Wheat blast.', visualEvidence({ phone: phone() })), []);
});

test('replyCheck V1/V2 reject an over-confident or spraying answer, and repair keeps the hedged record', () => {
  const visual = visualEvidence({ crop: 'wheat', phone: phone({ sure: false, gated: true }) });
  const data = { crop_doctor_last: { crop: 'wheat', visual } };
  const bad = 'Your wheat has Wheat blast. Spray a fungicide today.';
  const r = checkReply({ reply: bad, data, lang: 'en' });
  const ids = r.problems.map((p) => p.id);
  assert.ok(ids.includes('V1_VISUAL_OVERCLAIM') && ids.includes('V2_CONTROL_WITHOUT_DIAGNOSIS'));
  assert.equal(r.ok, false);
  const fixed = repairReply(bad, r.problems, data, 'en');
  assert.match(fixed, /Possibly "Wheat blast"/);
  assert.doesNotMatch(fixed, /Spray a fungicide/);
  assert.equal(checkReply({ reply: fixed, data, lang: 'en' }).problems.filter((p) => p.id.startsWith('V')).length, 0);
  // with a confirmed record the same statement is allowed
  const ok = checkReply({ reply: 'Your wheat has Wheat blast.', data: { crop_doctor_last: { visual: visualEvidence({ phone: phone() }) } }, lang: 'en' });
  assert.equal(ok.problems.some((p) => p.id.startsWith('V')), false);
});

test('a withheld phone answer adds no candidate; the cloud alone can only make it possible', () => {
  const withheld = { sure: false, gated: true, withheld: true, top: null, ranked: [] };
  const v = visualEvidence({ phone: withheld });
  assert.deepEqual([v.level, v.candidates.length, v.mayName], ['unknown', 0, false]);
  assert.equal(visualEvidence({ phone: withheld, cloud: cloud({ key: 'blast', en: 'Blast', likelihood: 0.9 }) }).level, 'possible');
});
