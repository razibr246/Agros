import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentsByLanguage, sentenceLang, mainLanguage, speechPieces } from './langseg.js';

test('a Bangla reply with an English name in it stays one Bangla part', () => {
  assert.deepEqual(segmentsByLanguage('ফোনে Agros খোলো। Landsat দিয়ে মাঠ দেখি।').map((s) => s.lang), ['bn']);
});

test('a mixed reply is cut into Bangla and English parts in order', () => {
  const s = segmentsByLanguage('আজ সেচ দেবেন না, বৃষ্টি আসছে। In English: please do not water today, rain is coming. ধন্যবাদ।');
  assert.deepEqual(s.map((x) => x.lang), ['bn', 'en', 'bn']);
  assert.match(s[1].text, /^In English/);
});

test('plain English is English; numbers alone follow the language around them', () => {
  assert.equal(sentenceLang('Water the field this evening.'), 'en');
  assert.equal(sentenceLang('৪২°', 'en'), 'en');
  assert.equal(sentenceLang('42°'), 'en');
  assert.equal(sentenceLang('42°', 'bn'), 'bn');
  assert.deepEqual(segmentsByLanguage('').length, 0);
});

test('a reply is spoken in one voice: the language most of it is in', () => {
  assert.equal(mainLanguage('আজ সেচ লাগবে না, মাটিতে পানি আছে। See the NASA page.', 'en'), 'bn');
  assert.equal(mainLanguage('Hold the irrigation today, the soil is wet. ধন্যবাদ।', 'bn'), 'en');
  assert.equal(mainLanguage('12', 'bn'), 'bn');
});

test('a long reply is cut at sentence ends, and no word is lost', () => {
  const t = Array.from({ length: 60 }, (_, i) => `এটি ${i} নম্বর বাক্য, মাঠের কাজ নিয়ে।`).join(' ');
  const p = speechPieces(t);
  assert.ok(p.length > 1 && p.every((x) => x.length <= 800 && x.endsWith('।')));
  assert.equal(p.join(' '), t);
  const run = 'word '.repeat(400).trim();
  assert.equal(speechPieces(run).join(' '), run);
  assert.ok(speechPieces(run).every((x) => x.length <= 800));
});
