import test from 'node:test';
import assert from 'node:assert/strict';
import { statedDates, looseDates } from './replyDates.js';
import { checkReply, repairReply } from './replyCheck.js';

const now = Date.UTC(2026, 11, 23);
const data = {
  plan: { crop: { en: 'Boro rice', bn: 'বোরো ধান' }, plantDate: { en: '15 Jan (1 Magh)', bn: '১৫ জানুয়ারি (১ মাঘ)' }, harvest: { start: { en: '11 May', bn: '১১ মে' }, end: { en: '24 May', bn: '২৪ মে' } } },
  yieldMaund: 35, rows: [{ from: '2027-03-03', to: '2027-03-16' }],
};
const loose = (t, msg = '') => looseDates(t, data, msg, now).map((x) => x.said);

test('days are read in English and Bangla, with ranges, suffixes and both calendars', () => {
  const of = (t) => statedDates(t).map((x) => `${x.cal}${x.m + 1}-${x.d}`);
  assert.deepEqual(of('Sow on 15 January.'), ['g1-15']);
  assert.deepEqual(of('Sow on Jan 15th, 2027'), ['g1-15']);
  assert.deepEqual(of('harvest 11 to 24 May'), ['g5-11', 'g5-24']);
  assert.deepEqual(of('১৫ জানুয়ারির মধ্যে রোপণ করুন'), ['g1-15']);
  assert.deepEqual(of('১১–২৪ মে ধান কাটুন'), ['g5-11', 'g5-24']);
  assert.deepEqual(of('১লা মাঘ'), ['b10-1']);
});

test('an amount beside a month is not a day', () => {
  for (const t of ['In May 12 mm of rain falls', 'You 5 may need water', 'in January', 'জানুয়ারিতে শীত', '3 times in 25 seasons']) assert.deepEqual(statedDates(t), [], t);
});

test('a wrong sowing day is caught; the right one, the harvest window and the forecast days pass', () => {
  assert.deepEqual(loose('Transplant on 15 Jan (1 Magh). Harvest about 18 May.'), []);
  assert.deepEqual(loose('Rain is likely on 27 December.'), []);
  assert.deepEqual(loose('Watch for heat on 10 March.'), []);
  assert.deepEqual(loose('Can I sow on 3 Feb? Yes, 3 Feb.', 'Can I sow on 3 Feb?'), []);
  assert.deepEqual(loose('Transplant on 28 January.'), ['28 January']);
  assert.equal(loose('২৮ জানুয়ারি রোপণ করুন').length, 1);
  assert.equal(loose('১৫ মাঘ রোপণ করুন').length, 1);
});

test('a figure or a day made up twice is never sent on', () => {
  for (const [lang, reply, gone, stays] of [
    ['en', 'Transplant on 28 January. Expect about 35 maund a bigha.', /28 January/, /35 maund/],
    ['en', 'You will get 48 maund a bigha. Transplant on 15 Jan.', /48/, /15 Jan/],
    ['bn', 'বিঘায় ৪৮ মণ পাবেন।', /৪৮/, /কৃষি কর্মকর্তা/],
  ]) {
    const c = checkReply({ reply, data, lang, now });
    assert.equal(c.ok, false, reply);
    const sent = repairReply(reply, c.problems, data, lang);
    assert.doesNotMatch(sent, gone);
    assert.match(sent, stays);
    assert.equal(checkReply({ reply: sent, data, lang, now }).ok, true, sent);
  }
});

test('a day written in words is read like one in figures', () => {
  const of = (t) => statedDates(t).map((x) => `${x.cal}${x.m + 1}-${x.d}${x.y ? `-${x.y}` : ''}`);
  assert.deepEqual(of('আটাশে জানুয়ারি রোপণ করুন'), ['g1-28']);
  assert.deepEqual(of('পনেরই জানুয়ারি'), ['g1-15']);
  assert.deepEqual(of('পহেলা মাঘ'), ['b10-1']);
  assert.deepEqual(of('এগারো থেকে চব্বিশ মে ধান কাটুন'), ['g5-11', 'g5-24']);
  assert.deepEqual(of('জানুয়ারি মাসের ২৮ তারিখে'), ['g1-28']);
  assert.deepEqual(of('the twenty-eighth of January'), ['g1-28']);
  assert.deepEqual(of('on January fifteenth, 2027'), ['g1-15-2027']);
  assert.deepEqual(of('পনেরই জানুয়ারি দুই হাজার সাতাশ সালে'), ['g1-15-2027']);
  assert.deepEqual(of('২০২৭ সালের ১৫ জানুয়ারি'), ['g1-15-2027']);
  assert.deepEqual(of('2027-01-28 or 28/01/2027'), ['g1-28-2027', 'g1-28-2027']);
  for (const t of ['দুই বিঘা জমি', 'চার থেকে ছয় মণ', 'তিন দিন পর সেচ দিন', 'one of the first steps', 'two maunds', 'মেঘলা আকাশ', 'দুই মেয়ে']) assert.deepEqual(statedDates(t), [], t);
});

test('the right day in a wrong year is caught: a live answer said 1727 for 2027', () => {
  for (const t of ['পনেরই জানুয়ারি সতেরো শ সাতাইশ সালের মধ্যে রোপণ করুন।', '১৫ জানুয়ারি ১৭২৭ সালে রোপণ করুন।', 'Transplant on 15 January 2037.', 'Transplant on 15 January 2026.', 'আটাশে জানুয়ারি রোপণ করুন।']) {
    assert.equal(loose(t).length, 1, t);
    const c = checkReply({ reply: `${t} বিঘায় ৩৫ মণ পাবেন।`, data, lang: 'bn', now });
    if (/[ঀ-৿]/.test(t)) assert.doesNotMatch(repairReply(`${t} বিঘায় ৩৫ মণ পাবেন।`, c.problems, data, 'bn'), /জানুয়ারি/, t);
  }
  for (const t of ['পনেরই জানুয়ারি দুই হাজার সাতাশ সালে রোপণ করুন।', 'Transplant on 15 January 2027.', '১ মাঘ ১৪৩৩', 'Rain on 27 December 2026.', 'Cut it between 11 May 2027 and 24 May 2027.', 'In June 2013 it rained hard.', '২০২৭ সালের জানুয়ারি']) assert.deepEqual(loose(t), [], t);
});

test('a year in the data belongs to its own day', () => {
  const d = { sown: '2026-11-19', plan: '2027-01-15' };
  const at = (t) => looseDates(t, d, '', now).length;
  assert.deepEqual([at('Sown on 19 November 2026.'), at('Sown on 19 November 2027.'), at('Plant on 15 January 2027.'), at('Plant on 15 January 2026.')], [0, 1, 0, 1]);
});
