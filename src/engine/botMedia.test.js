import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoCrop, photoAnswer, problemCard, cropName, MORE_CROP_ROWS, OTHER_CROPS, yesNo, problemsOf, speakable, YES, NO, DAILY_PHOTOS } from './botMedia.js';
import { CROP_PROBLEMS } from '../data/crop_problems.js';
import { handle, keepLook, takeLooks } from '../../scripts/bot/telegram_bot.mjs';

const P = CROP_PROBLEMS.tomato[0];
const rep = (o = {}) => ({ is_crop_photo: true, image_quality: 'good', stage1: { passed: true }, abstained: false, findings: [{ key: P.key, name_bn: 'x', likelihood: 0.9, evidence: 'পাতায় বাদামি দাগ' }], actions_now: ['আক্রান্ত পাতা তুলে ফেলুন।', 'প্রতি লিটারে ২ গ্রাম ম্যানকোজেব স্প্রে করুন।', 'ছত্রাকনাশক দিন।'], ...o });

test('the crop comes from the farmer’s words, and rice from the month', () => {
  assert.equal(photoCrop('টমেটো গাছ', 12), 'tomato'); assert.equal(photoCrop('ধান', 12), 'boro'); assert.equal(photoCrop('ধান', 9), 'aman');
  assert.equal(photoCrop('আমন ধান', 12), 'aman'); assert.equal(photoCrop('আমার জমি', 12), null); assert.equal(photoCrop('আম', 5), 'mango');
});

test('a photo answer is a possibility, with no spray or dose, and sends the farmer to a person', () => {
  const a = photoAnswer(rep(), 'tomato', null, { pick: P.key, clear: true });
  assert.ok(a.name && a.text.includes(`${P.bn}” হতে পারে`)); assert.match(a.text, /ওষুধ ছাড়া:\n• [\s\S]*\nসূত্র: কৃষকের জানালা/); assert.match(a.text, /১৬১২৩/);
  assert.doesNotMatch(a.text, /ম্যানকোজেব|গ্রাম|ছত্রাকনাশক/);
});

test('an unsure, unknown, wrong-crop or unreadable photo names nothing', () => {
  for (const o of [{ findings: [{ key: 'other', name_bn: 'অজানা রোগ' }] }, { stage1: { passed: false } }, { is_crop_photo: false }, { image_quality: 'unusable' }]) {
    const a = photoAnswer(rep(o), 'tomato');
    assert.equal(a.name, null); assert.ok(!a.text.includes(P.bn) && !a.text.includes('অজানা রোগ'), JSON.stringify(o));
  }
  assert.equal(photoAnswer(null, 'tomato').name, null);
});

test('no photo leaves before the farmer says yes, and the daily limit holds', () => {
  const state = { subs: { F: { on: true, chatId: 1, sent: {}, next: 0 } } }, farmers = [{ farmerId: 'F', phone: '1' }];
  const msg = (o, now = 1e12) => handle({ chat: { id: 1, type: 'private' }, from: { id: 1 }, ...o }, { state, farmers, now, today: Date.UTC(2026, 11, 23) });
  const photo = [{ file_id: 'small', file_size: 10 }, { file_id: 'big', file_size: 1e6 }];
  assert.ok(!msg({ photo }).some((o) => o.photo));
  assert.ok(!msg({ text: 'টমেটো' }).some((o) => o.photo)); // a crop's name is not a yes
  msg({ text: NO }); assert.equal(state.subs.F.photo, null);
  msg({ photo });
  assert.ok(!msg({ text: YES }).some((o) => o.photo)); // now the crop is asked
  assert.equal(msg({ text: 'টমেটো' }).find((o) => o.photo).photo, 'big');
  for (let i = 1; i < DAILY_PHOTOS; i++) assert.ok(msg({ photo, caption: 'আলু' }).some((o) => o.crop === 'potato'));
  assert.ok(!msg({ photo, caption: 'আলু' }).some((o) => o.photo));
  assert.equal(msg({ text: 'বন্ধ' }).length, 1); assert.equal(state.subs.F.on, false);
  // "বন্ধ" stops the messages the bot sends by itself; what the farmer asks for is still answered
  assert.ok(!msg({ photo }).some((o) => o.photo)); assert.ok(msg({ voice: { file_id: 'v', duration: 5 } }).some((o) => o.voice));
});

test('what is read aloud has no signs and says it is AI', () => {
  const s = speakable('📷 এটি “দাগ” হতে পারে।\n\n🤖 ছবি দেখেছে AI।');
  assert.doesNotMatch(s, /📷|🤖|“/); assert.match(s, /এআই/);
});

test('every known problem has a name, signs and a cause line, and no dose or product slips in from a source', () => {
  for (const [crop, list] of Object.entries(CROP_PROBLEMS)) for (const p of list) {
    const a = photoAnswer(rep({ findings: [{ key: p.key, likelihood: 0.9, evidence: '' }] }), crop, null, { pick: p.key, clear: true });
    assert.equal(a.name, p.bn); assert.match(a.text, /কারণ:/); assert.ok(a.text.length < 3000);
    assert.doesNotMatch(a.text, /গ্রাম|মি\.\s?লি|ডব্লিউপি|ইসি|ম্যানকোজেব|মেলাথিয়ন/, `${crop} ${p.key}`);
  }
  assert.equal(problemCard('mustard', 'aphid').kind, 'পোকা বা মাকড়'); assert.match(problemCard('boro', 'blast').url, /bamis\.gov\.bd/);
});

test('an unsure photo offers at most two suspects to compare, and a healthy leaf is not called sick', () => {
  const f = CROP_PROBLEMS.tomato.map((p, i) => ({ key: p.key, likelihood: 0.5 - i * 0.05, evidence: '' }));
  const a = photoAnswer(rep({ abstained: true, findings: f }), 'tomato');
  assert.equal(a.name, null); assert.equal(a.maybe.length, 2); assert.match(a.text, /নিশ্চিত হওয়া গেল না/); assert.doesNotMatch(a.text, /” হতে পারে/);
  assert.equal(photoAnswer(rep({ abstained: true, findings: [{ key: P.key, likelihood: 0.1 }] }), 'tomato').maybe.length, 0);
  const h = photoAnswer(rep({ abstained: true, findings: [{ key: 'healthy', likelihood: 0.6 }] }), 'tomato');
  assert.ok(h.healthy); assert.doesNotMatch(h.text, /হতে পারে|সমস্যাটি/);
});

test('potato, eggplant, chili, mango, banana and maize are known too, but only ever as a suspicion', () => {
  for (const crop of ['potato', 'eggplant', 'chili', 'mango', 'banana', 'maize']) {
    const list = problemsOf(crop); assert.ok(list.length >= 2, crop);
    const a = photoAnswer(rep({ findings: [{ key: list[0].key, likelihood: 0.95, evidence: '' }] }), crop);
    assert.equal(a.name, null, crop); assert.deepEqual(a.maybe, [list[0].bn]);
  }
});

test('a photo the AI could not see is kept, tried again later and later, then given up', () => {
  const state = { subs: { A: { on: true } } };
  const min = 60e3, look = { farmerId: 'A', photo: 'p', crop: 'tomato' };
  assert.equal(keepLook(state, look, 0), true);
  keepLook(state, { ...look, farmerId: 'B' }, 0);
  assert.deepEqual(takeLooks(state, 4 * min), []);
  const due = takeLooks(state, 5 * min);
  assert.deepEqual(due.map((l) => [l.farmerId, l.photo, l.crop, l.tries]), [['A', 'p', 'tomato', 1]]); // B is no longer a farmer here
  assert.equal(state.looks.length, 0); // taken once only
  assert.equal(keepLook(state, due[0], 5 * min), true);
  assert.equal(state.looks[0].next, 15 * min);
  assert.equal(keepLook(state, { ...look, tries: 5 }, 0), false);
});

test('every suspect carries its cause, from a kept source or the name itself, never a guess', () => {
  const say = (crop, key) => photoAnswer({ is_crop_photo: true, image_quality: 'good', abstained: true, findings: [{ key, likelihood: 0.5 }] }, crop).text;
  assert.match(say('tomato', 'late_blight'), /কারণ: ছত্রাকের মতো জীবাণু \(Phytophthora infestans\)/);
  assert.match(say('tomato', 'early_blight'), /কারণ: ছত্রাক \(Alternaria solani\)/);
  assert.match(say('wheat', 'rodent'), /কারণ: ইঁদুর/); // not "an insect"
  assert.match(say('tomato', 'wilt'), /যাচাই করা উৎসে নেই/); // fungal or bacterial: a photo cannot tell
});

test('our own model and the cloud doctor: one name only when both see it, both shown when they differ', () => {
  const cloud = (key, likelihood = 0.6) => ({ is_crop_photo: true, image_quality: 'good', abstained: true, findings: [{ key, likelihood }] });
  const own = (key, o = {}) => ({ sure: true, healthy: false, key, prob: 0.9, ...o });
  const agree = photoAnswer(cloud('late_blight'), 'tomato', own('late_blight'));
  assert.match(agree.name, /নাবি ধসা/); assert.match(agree.text, /একই কথা বলেছে/);
  const clear = (pick, c = true) => ({ pick, clear: c });
  assert.match(photoAnswer(cloud('late_blight'), 'tomato', null, clear('late_blight')).text, /ফসল ডাক্তার ও চক্র এজেন্ট আলাদাভাবে/);
  assert.match(photoAnswer(cloud('late_blight'), 'tomato', own('late_blight'), clear('late_blight')).text, /Agros-এর নিজের মডেল, ফসল ডাক্তার ও চক্র এজেন্ট আলাদাভাবে/);
  assert.equal(photoAnswer(cloud('late_blight'), 'tomato', null, clear('late_blight', false)).name, null); // no clear sign, no vote
  assert.equal(photoAnswer(cloud('late_blight'), 'tomato', own('late_blight'), clear('early_blight')).name, null); // one clear vote against
  assert.ok(!photoAnswer(cloud('healthy', 0.8), 'tomato', null, clear('late_blight')).healthy);
  assert.equal(photoAnswer(cloud('late_blight'), 'potato', null, clear('late_blight')).name, null); // potato: all three must agree
  assert.match(photoAnswer(cloud('late_blight'), 'potato', own('late_blight'), clear('late_blight')).name, /নাবি ধসা/);
  assert.equal(photoAnswer({ ...cloud('late_blight', 0.95), abstained: false }, 'tomato').name, null); // one agent alone never names, however sure
  assert.equal(photoAnswer(cloud('late_blight'), 'tomato', own('early_blight', { sure: false }), clear('late_blight')).name, null); // our model leans elsewhere
  const calm = photoAnswer(cloud('late_blight'), 'tomato', own('healthy', { healthy: true }), clear('late_blight', false)); // our model surely sees a healthy plant
  assert.ok(calm.healthy && calm.maybe.length === 1); assert.match(calm.text, /সুস্থ মনে করছে/);
  const differ = photoAnswer({ ...cloud('late_blight', 0.9), abstained: false }, 'tomato', own('early_blight'));
  assert.equal(differ.name, null); assert.equal(differ.maybe.length, 2); assert.match(differ.maybe[0], /আগাম ধসা/);
  assert.doesNotMatch(agree.text, /Gemini|Google|API/i); // the app's own names only
  assert.doesNotMatch(photoAnswer(cloud('late_blight'), 'tomato').text, /নিজের মডেল/); // never credited when it did not look
  const alone = photoAnswer(null, 'tomato', own('late_blight')); // the cloud is busy
  assert.equal(alone.name, null); assert.equal(alone.maybe.length, 1);
  assert.doesNotMatch(alone.text, /একই কথা/);
  assert.equal(photoAnswer(null, 'tomato', own('late_blight', { sure: false })).name, null);
  assert.match(photoAnswer(null, 'tomato', { otherPlant: true, sure: false }).text, /মিলছে না/);
  assert.equal(photoAnswer(cloud('late_blight'), 'tomato', own('late_blight', { sure: false })).name, null);
});

test('a typed yes is a yes: the first real user wrote পাঠাও and got the wrong reply', () => {
  for (const t of ['পাঠাও', 'হ্যাঁ', 'হা', 'জি পাঠান', 'ok', 'Pathao', 'ঠিক আছে', 'দেখুন', YES]) assert.equal(yesNo(t), true, t);
  for (const t of ['না', 'থাক', 'না, থাক', 'no', 'লাগবে না']) assert.equal(yesNo(t), false, t);
  for (const t of ['টমেটো', 'রিপোর্ট', 'আমার জমিতে কাল অনেক বৃষ্টি হয়েছে, এখন কী করব?']) assert.equal(yesNo(t), null, t);
});

test('a fruit trouble our leaf model never learned: its guess does not block the answer, and the cause is not a germ', () => {
  const cloud = { is_crop_photo: true, image_quality: 'good', abstained: false, findings: [{ key: 'blossom_end_rot', likelihood: 0.9, evidence: 'ফলের নিচে কালো দাগ' }] };
  const a = photoAnswer(cloud, 'tomato', { sure: true, healthy: false, key: 'late_blight', prob: 0.9 }, { pick: 'blossom_end_rot', clear: true });
  assert.match(a.name, /ফলের নিচ পচা/); assert.match(a.text, /জীবাণু নয়/); assert.match(a.text, /সমান সেচ/); assert.match(a.text, /extension\.umd\.edu/);
  assert.doesNotMatch(a.text, /নিজের মডেল ও ফসল ডাক্তার আলাদা/);
  const off = photoAnswer({ ...cloud, abstained: true, findings: [{ key: 'other', name_bn: 'ফল ফেটে যাওয়া', likelihood: 0.6 }] }, 'tomato');
  assert.deepEqual(off.maybe, ['ফল ফেটে যাওয়া']);
});

test('photo, then a typed পাঠাও, then the crop: the photo is looked at, never filed as a complaint', () => {
  const state = { subs: { A: { chatId: 1, on: true, sent: {} } } }, now = Date.parse('2026-12-23T04:00:00Z'), today = new Date('2026-12-23T00:00:00Z');
  const msg = (m) => handle({ chat: { id: 1, type: 'private' }, from: { id: 1 }, ...m }, { state, farmers: [{ farmerId: 'A', name: 'ক', phone: '1' }], now, today });
  assert.match(msg({ photo: [{ file_id: 'f' }] })[0].text, /দেখব\?/);
  assert.match(msg({ text: 'পাঠাও' })[0].text, /কোন ফসলের/);
  const out = msg({ text: 'টমেটো' });
  assert.deepEqual([out[1].photo, out[1].crop], ['f', 'tomato']);
  assert.equal(state.problems, undefined);
});

test('a plant is not called healthy when Agros\'s own model clearly sees a problem', () => {
  const report = { is_crop_photo: true, stage1: { passed: true }, image_quality: 'good', abstained: false, findings: [{ key: 'healthy', likelihood: 0.65 }] };
  const a = photoAnswer(report, 'aman', { sure: true, healthy: false, key: 'hispa', prob: 0.97 }, { pick: 'healthy', clear: true });
  assert.ok(!a.healthy && a.name === null && a.maybe.length === 1);
  assert.match(a.text, /স্পষ্ট লক্ষণ পায়নি/);
  // the crop doctor did not recognise the plant, our own check did: a suspect, never one name; a different plant stays a different plant
  const no = { ...report, stage1: { passed: false }, abstained: true, findings: [] };
  assert.equal(photoAnswer(no, 'aman', { sure: true, healthy: false, key: 'hispa', prob: 0.97 }, null).maybe.length, 1);
  assert.match(photoAnswer(no, 'aman', { otherPlant: true, sure: false }, null).text, /মিলছে না/);
});

test('the other crops are known by whole word, and a yellow leaf is not turmeric', () => {
  for (const row of MORE_CROP_ROWS) for (const { text } of row) assert.equal(cropName(photoCrop(text, 12)), text);
  for (const t of ['চারা মরে যাচ্ছে', 'পানি জমেছে', 'পাতা হলুদ হয়ে যাচ্ছে']) assert.equal(photoCrop(t, 12), null, t);
  assert.equal(photoCrop('চায়ের পাতা', 12), 'tea'); assert.equal(photoCrop('মাষকলাই', 12), 'blackgram');
  assert.ok(problemsOf('onion').length > 1);
  assert.equal(photoAnswer(rep({ findings: [{ key: 'purple_blotch', likelihood: 0.95 }] }), 'onion').name, null); // not measured: suspects only
});

test('a photo of another crop: said only when two agents agree, then the farmer picks, and is believed', () => {
  const other = { crop_seen: 'potato', crop_ok: false, pick: 'late_blight', clear: true };
  const a = photoAnswer(rep({ stage1: { passed: false }, findings: [] }), 'tomato', null, other);
  assert.equal(a.otherCrop, 'potato'); assert.match(a.text, /আলু মনে হচ্ছে/); assert.equal(a.name, null);
  const one = photoAnswer(rep(), 'tomato', null, other); // only the second look doubts it: answered, with a warning
  assert.equal(one.otherCrop, undefined); assert.match(one.text, /ফসলের নাম ঠিক দিয়েছেন কি না/);
  assert.equal(photoAnswer(rep({ stage1: { passed: false }, findings: [] }), 'tomato', { otherPlant: true }, other, { cropSure: true }).otherCrop, undefined);
  const state = { subs: { F: { on: false, chatId: 1, sent: {}, photoOk: true, photo: { id: 'p', at: 1e12, crop: null, doubted: 'tomato' } } } };
  const say = (text) => handle({ chat: { id: 1, type: 'private' }, from: { id: 1 }, text }, { state, farmers: [{ farmerId: 'F', phone: '1' }], now: 1e12, today: Date.UTC(2026, 11, 23) });
  assert.ok(say(OTHER_CROPS)[0].reply_markup.keyboard.flat().some((k) => k.text === 'পেঁয়াজ'));
  const go = say('টমেটো').find((o) => o.photo); assert.deepEqual([go.crop, go.cropSure], ['tomato', true]);
  state.subs.F.photo = { id: 'p', at: 1e12, crop: null, doubted: 'tomato' };
  const alu = say('আলু').find((o) => o.photo); assert.deepEqual([alu.crop, alu.cropSure], ['potato', false]);
});

test('the answer says what each agent saw, without naming a disease the answer does not', () => {
  const report = { is_crop_photo: true, stage1: { passed: true }, findings: [{ key: 'late_blight', likelihood: 0.8 }] };
  const both = photoAnswer(report, 'potato', { key: 'late_blight', sure: true, prob: 0.8 }, null).text;
  assert.match(both, /নিজের মডেল: “.*ধসা/); assert.match(both, /ফসল ডাক্তার: “.*ধসা/); assert.match(both, /চক্র এজেন্ট: এখনো দেখতে পারেনি/);
  const stray = photoAnswer(report, 'potato', { key: 'early_blight', sure: false, prob: 0.3 }, null);
  assert.match(stray.text, /নিজের মডেল: নিশ্চিত হতে পারেনি/);
});

test('a named problem gets its checked steps now and for the next crop; an AI idea is named as one and is never drastic', () => {
  const report = { is_crop_photo: true, stage1: { passed: true }, findings: [{ key: 'early_blight', likelihood: 0.9, evidence: 'গোল দাগ' }], actions_now: ['আক্রান্ত পাতা কেটে পুড়িয়ে ফেলুন।', 'সকালে গাছের গোড়ায় সেচ দিন।', 'ম্যানকোজেব স্প্রে করুন।'] };
  const a = photoAnswer(report, 'tomato', { sure: true, key: 'early_blight', prob: 0.97 }, { clear: true, pick: 'early_blight', crop_ok: true });
  assert.ok(a.name);
  assert.match(a.text, /সমাধান, ওষুধ ছাড়া:\n• /);
  assert.match(a.text, /পরের ফসলে যেন না হয়:\n• .+\n• /);
  assert.match(a.text, /AI-এর ধারণা, সরকারি সূত্রে নেই\):\n• সকালে গাছের গোড়ায় সেচ দিন/);
  assert.doesNotMatch(a.text, /পুড়িয়ে|ম্যানকোজেব/);
});
