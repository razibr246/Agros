import test from 'node:test';
import assert from 'node:assert/strict';
import { smallTalk, TALK } from './smallTalk.js';
import { officerMessage, messageTask, authorize } from './chakra.js';

test('ordinary talk is answered; a line with a real question is left for the real answer', () => {
  for (const [t, k] of [['আসসালামু আলাইকুম', 'salam'], ['সালাম, কেমন আছেন?', 'how'], ['ধন্যবাদ ভাই', 'thanks'], ['তুমি কে?', 'who'], ['আমার মনটা খারাপ', 'sad'], ['মনটা ভালো নেই', 'sad'], ['আল্লাহ হাফেজ', 'bye'], ['how are you', 'how']]) assert.equal(smallTalk(t)?.kind, k, t);
  for (const t of ['সালাম, আমার ধানে পোকা', 'জমি কেমন আছে', 'আজ সেচ দেব?', 'হাইব্রিড কী', 'আজ মনটা ভালো, নাতি হয়েছে', '']) assert.equal(smallTalk(t), null, t);
});
test('small talk holds no numbers and never claims to be a person', () => {
  for (const k of Object.values(TALK)) for (const s of k.say) assert.doesNotMatch(s.bn + s.en, /[0-9০-৯]/);
  assert.match(TALK.who.say[0].en, /not a person/);
});
test('"tell the officer ..." carries the farmer’s own words, and a question about the officer does not', () => {
  assert.equal(officerMessage('অফিসারকে জানাও আমার বীজ লাগবে').body, 'আমার বীজ লাগবে');
  assert.equal(officerMessage('সেচ পাম্প নষ্ট, এটা কৃষি অফিসারকে জানিয়ে দাও').body.startsWith('সেচ পাম্প নষ্ট'), true);
  assert.equal(officerMessage('ছবিটা অফিসারের কাছে পাঠাও').body, '');
  for (const t of ['অফিসার কী বলেছে?', 'অফিসে কবে যাব?', 'সার কত দেব']) assert.equal(officerMessage(t), null, t);
  const farmer = { id: 'F1', union: 'U', village: 'v', villageBn: 'v' };
  const t = messageTask('পাম্প নষ্ট', { farmer, cropNow: 'boro', today: 0, now: 1, field: { bn: 'পূবের জমি', en: 'East field' }, parcel: 'A-1' });
  assert.match(t.body.bn, /পূবের জমি.*পাম্প নষ্ট/);
  assert.ok(authorize('farmer', t.effects[0], { farmerId: 'F1', union: 'U' }).ok);
});
