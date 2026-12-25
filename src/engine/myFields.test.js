import test from 'node:test';
import assert from 'node:assert/strict';
import { findField, fieldsForChat, fieldSay } from './myFields.js';

const F = (id, bn, en, vbn, ven, o = {}) => ({ id, name: { bn, en }, village: { bn: vbn, en: ven }, union: { bn: vbn, en: ven }, dec: 50, active: false, irrigation: null, story: null, ageDays: null, requests: [], ...o });
const story = { day: '2026-12-20', title: { bn: 'সরিষা', en: 'Mustard' }, sure: 'likely', level: 'ok', green: 61, lines: [{ key: 'crop', bn: 'সরিষা দাঁড়িয়ে আছে।', en: 'Mustard is standing.' }], problems: [], risks: [] };
const fields = [F('A-1', 'বাড়ির পূবের জমি', 'Field east of the house', 'চৌহাট', 'Chauhat', { active: true, story, ageDays: 5 }), F('A-2', 'রাস্তার দক্ষিণের জমি', 'Field south of the road', 'তেলিগাঁও', 'Teligaon'), F('A-3', 'বালিয়ার মাঠের জমি', 'The Balia field', 'বালিয়া', 'Balia')];
const ask = (t, o) => { const f = findField(t, fields, o); return [f.ask, f.field?.id ?? null]; };

test('a field is found by name, side, village, spelling and romanised words', () => {
  assert.deepEqual(ask('জমি দক্ষিণ পাড়া ওই জমিটা আমার কীরকম অবস্থা'), ['one', 'A-2']);
  assert.deepEqual(ask('দখিনের খেতটা কেমন আছে'), ['one', 'A-2']);
  assert.deepEqual(ask('বাড়ির পূবের জমির অবস্থা কী'), ['one', 'A-1']);
  assert.deepEqual(ask('How is the Balia field?'), ['one', 'A-3']);
  assert.deepEqual(ask('তেলিগাঁওয়ের জমির খবর কী'), ['one', 'A-2']);
});
test('no such field, all fields, the one just spoken of, and talk of other things', () => {
  assert.equal(ask('উত্তর পাড়ার জমিটা কেমন')[0], 'unknown');
  assert.equal(ask('আমার জমির কী অবস্থা')[0], 'all');
  assert.deepEqual(ask('ওই জমিতে কী আছে', { lastId: 'A-3' }), ['one', 'A-3']);
  for (const t of ['আজ বৃষ্টি হবে?', 'সরিষার দাম কত', 'আমার প্রশ্নের উত্তর দাও']) assert.equal(ask(t)[0], null, t);
});
test('the model gets every field in short and the asked one in full; offline the same is said', () => {
  const found = findField('পূবের জমির অবস্থা', fields), d = fieldsForChat(found, fields, 'bn');
  assert.equal(d.my_fields.length, 3);
  assert.match(JSON.stringify(d.asked_field), /সরিষা/);
  assert.match(fieldSay(found).bn, /পূবের জমি/);
  assert.match(fieldSay(findField('রাস্তার দক্ষিণের জমির অবস্থা', fields)).bn, /উপগ্রহের ছবি/);
  assert.equal(fieldSay({ ask: null }), null);
});
