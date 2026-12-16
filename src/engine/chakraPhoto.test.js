import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHOTO_CROPS, defaultPhotoCrop, photoProblem, photoTurn } from './chakraPhoto.js';

test('the chat offers exactly the crops the doctor API accepts', () => {
  const api = readFileSync(new URL('../../api/doctor.js', import.meta.url), 'utf8');
  const set = JSON.parse(api.match(/const CROPS = new Set\((\[[^\]]+\])\)/)[1].replace(/'/g, '"'));
  assert.deepEqual(PHOTO_CROPS.map((c) => c.key).sort(), [...set].sort());
  assert.equal(defaultPhotoCrop('tomato'), 'tomato');
  assert.equal(defaultPhotoCrop('potato'), 'potato');
  assert.equal(defaultPhotoCrop('onion'), 'boro');
});

test('only images under 25 MB can be sent', () => {
  assert.ok(photoProblem({ type: 'application/pdf', size: 10 }));
  assert.ok(photoProblem({ type: 'image/jpeg', size: 30 * 1024 * 1024 }));
  assert.equal(photoProblem({ type: 'image/jpeg', size: 200000 }), null);
});

test('a finding becomes a question with the most likely cause and its likelihood', () => {
  const t = photoTurn({ is_crop_photo: true, image_quality: 'good', urgency: 'medium', summary: 'Spots on lower leaves',
    findings: [{ key: 'brown_spot', name_bn: 'বাদামি দাগ', name_en: 'Brown spot', likelihood: 0.4 }, { key: 'blast', name_bn: 'ব্লাস্ট', name_en: 'Blast', likelihood: 0.62 }] }, { crop: 'boro', lang: 'en' });
  assert.equal(t.ok, true);
  assert.match(t.question, /"Blast" \(about 62% likely\)/);
  assert.equal(t.doctorContext.topFinding.key, 'blast');
  assert.equal(t.doctorContext.others[0].key, 'brown_spot');
  assert.equal(t.doctorContext.photoInChat, true);
  assert.match(photoTurn({ is_crop_photo: true, findings: [{ key: 'blast', name_bn: 'ব্লাস্ট', name_en: 'Blast', likelihood: 0.62 }] }, { crop: 'boro' }).question, /ব্লাস্ট/);
});

test('a photo that is not a crop never turns into a diagnosis', () => {
  const t = photoTurn({ is_crop_photo: false, image_quality: 'good', retake_tip: 'Show one leaf in daylight', findings: [{ key: 'blast', name_en: 'Blast', likelihood: 0.9 }] }, { crop: 'boro', lang: 'en' });
  assert.equal(t.ok, false);
  assert.equal(t.doctorContext.topFinding, undefined);
  assert.match(t.question, /better photo/);
  assert.equal(photoTurn(null, { crop: 'boro' }).ok, false);
});

test('photo card names a problem only when known, sure enough and not abstained; else "not sure"', async () => {
  const { photoCard } = await import('./chakraPhoto.js');
  const known = [{ key: 'late_blight', en: 'Late blight' }];
  const rep = (likelihood, extra = {}) => ({ is_crop_photo: true, findings: [{ key: 'late_blight', name_en: 'Late blight', name_bn: 'নাবি ধসা', likelihood }, { key: 'early_blight', name_en: 'Early blight', likelihood: 0.2 }], ...extra });
  const sure = photoCard(rep(0.9), { crop: 'tomato', lang: 'en', known, gate: 0.8 });
  assert.equal(sure.named.key, 'late_blight');
  assert.match(sure.text, /Late blight \(90%\)/);
  assert.equal(photoCard(rep(0.6), { crop: 'tomato', lang: 'en', known, gate: 0.8 }).named, null);
  assert.equal(photoCard(rep(0.9, { abstained: true }), { crop: 'tomato', lang: 'en', known, gate: 0.8 }).named, null);
  assert.equal(photoCard(rep(0.9), { crop: 'tomato', lang: 'en', known: [], gate: 0.8 }).named, null, 'not a known problem of the crop');
  const notSure = photoCard(rep(0.6), { crop: 'tomato', lang: 'bn', known, gate: 0.8 });
  assert.match(notSure.heading, /নিশ্চিত নয়/);
  assert.equal(notSure.findings.length, 2, 'the guesses are still shown');
  const bad = photoCard({ is_crop_photo: false, retake_tip: 'Hold closer' }, { crop: 'tomato', lang: 'en' });
  assert.equal(bad.unreadable, true);
  assert.match(bad.text, /Hold closer/);
});
