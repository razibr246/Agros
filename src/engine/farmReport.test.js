import test from 'node:test';
import assert from 'node:assert/strict';
import { farmReport, readMessage, phoneKey, newAlerts, alertText, isQuiet, REPEAT_DAYS } from './farmReport.js';
import { detectRedLines } from './replyCheck.js';
import { handle, keepLook, keepUnsent, unsentNow, again, dueJobs, toOffice, nextDaily, dhakaHour, FIRST_AFTER } from '../../scripts/bot/telegram_bot.mjs';
import { ymd, iso, addDays, DAY } from './dates.js';

const today = ymd(2026, 12, 23);
const farmer = { name: { bn: 'করিম' } };
const parcel = { name: { bn: 'পূবের জমি' }, place: { bn: 'চৌহাট, ধামরাই' }, area_dec: 50 };
const wx = (over = {}) => ({ today: 7, rain7: 0, days: Array.from({ length: 23 }, (_, i) => ({ d: iso(addDays(today, i - 7)), rain: 0, et0: 2, tmax: 25, tmin: 13, ...(over[i - 7] ?? {}) })) });
const series = [{ d: '2026-12-06', ndvi: 0.33, sd: 0.05, ndmi: 0, water: 0 }, { d: '2026-12-11', ndvi: 0.37, sd: 0.05, ndmi: 0.1, water: 0 }, { d: '2026-12-21', ndvi: 0.69, sd: 0.05, ndmi: 0.3, water: 0 }];

test('the report states what was read, and says what was not', () => {
  const full = farmReport({ farmer, parcel, today, wx: wx(), series }).text;
  assert.match(full, /৬৯\/১০০/);
  assert.match(full, /সবুজ বেড়েছে.*৩৭/);
  assert.match(full, /ঝুঁকি নেই: ভারী বৃষ্টি/);
  assert.ok(!/ঝুঁকি নেই:[^\n]*(গরম|বন্যা|শৈত্য)/.test(full), 'an unchecked risk is never called clear');
  const none = farmReport({ farmer, parcel, today, riverCell: { applies: true } }).text;
  assert.match(none, /পাওয়া যায়নি/);
  assert.match(none, /আজ দেখা যায়নি: আবহাওয়া, নদী/);
  assert.ok(!none.includes('ঝুঁকি নেই'));
  for (const t of [full, none]) assert.ok(t.length < 4096 && !/undefined|NaN|null/.test(t));
});

test('heavy rain becomes a warning with no dose or banned product', () => {
  const r = farmReport({ farmer, parcel, today, wx: wx({ 2: { rain: 95 } }), series });
  assert.equal(r.hazards[0].id, 'rain');
  const a = alertText({ farmer, parcel, hazard: r.hazards[0] });
  assert.match(a, /জরুরি সতর্কতা: ভারী বৃষ্টি/);
  assert.equal(detectRedLines({ reply: r.text + a, checkPpePhi: false }).blocked, false);
  assert.ok(!/[০-৯]\s*(কেজি|গ্রাম|মিলি(?!মিটার))/.test(r.text + a));
});

test('a warning is not repeated unless it is old or worse', () => {
  const now = 1e12, h = [{ id: 'rain', severity: 'medium' }];
  assert.equal(newAlerts(h, {}, now).length, 1);
  assert.equal(newAlerts(h, { rain: { at: now - DAY, severity: 'medium' } }, now).length, 0);
  assert.equal(newAlerts([{ id: 'rain', severity: 'high' }], { rain: { at: now - DAY, severity: 'medium' } }, now).length, 1);
  assert.equal(newAlerts(h, { rain: { at: now - REPEAT_DAYS * DAY, severity: 'high' } }, now).length, 1);
});

test('messages and phone numbers are read', () => {
  assert.equal(phoneKey('+880 1700-000000'), '8801700000000');
  assert.equal(phoneKey('০১৭০০০০০০০০'), '8801700000000');
  assert.equal(phoneKey('12345'), null);
  assert.equal(readMessage('বন্ধ').kind, 'stop');
  assert.equal(readMessage('/start abc').kind, 'start');
  assert.equal(readMessage('রিপোর্ট').kind, 'report');
  assert.deepEqual(readMessage('ফসল সরিষা ১৫-১১-২০২৬', today), { kind: 'crop', ok: true, crop: 'mustard', planted: '2026-11-15' });
  for (const bad of ['ফসল সরিষা', 'ফসল সরিষা ৩১-০২-২০২৬', 'ফসল সরিষা ১৫-০১-২০২৭', 'ফসল আখ ১৫-১১-২০২৬']) assert.equal(readMessage(bad, today).ok, false, bad);
  assert.equal(readMessage('পাতায় পোকা লাগছে').kind, 'problem');
  assert.ok(isQuiet(22) && isQuiet(5) && !isQuiet(8));
});

test('only a listed farmer sharing their own number is subscribed; stop is respected', () => {
  const farmers = [{ farmerId: 'F1', parcelId: 'P1', phone: '01700000000', name: 'করিম' }];
  const state = { subs: {}, problems: [] }, now = Date.UTC(2026, 11, 23, 3), ctx = { state, farmers, now, today };
  const chat = { id: 5, type: 'private' }, from = { id: 5 };
  assert.ok(handle({ chat, from, text: 'রিপোর্ট' }, ctx)[0].reply_markup.keyboard[0][0].request_contact);
  handle({ chat, from, contact: { user_id: 9, phone_number: '8801700000000' } }, ctx);
  handle({ chat, from, contact: { user_id: 5, phone_number: '8801711111111' } }, ctx);
  handle({ chat: { id: 5, type: 'group' }, from, contact: { user_id: 5, phone_number: '8801700000000' } }, ctx);
  assert.deepEqual(state.subs, {});
  handle({ chat, from, contact: { user_id: 5, phone_number: '8801700000000' } }, ctx);
  assert.equal(state.subs.F1.next, now + FIRST_AFTER);
  assert.equal(handle({ chat, from, text: 'রিপোর্ট' }, ctx)[1].report, 'F1');
  assert.deepEqual(handle({ chat, from, text: 'রিপোর্ট' }, ctx), []);
  handle({ chat, from, text: 'ধানে সমস্যা' }, ctx);
  assert.equal(state.problems.length, 1);
  handle({ chat, from, text: 'বন্ধ' }, ctx);
  assert.equal(state.subs.F1.on, false);
});

test('the daily report is at 08:00 in Dhaka, at least 12 hours after the last', () => {
  for (let h = 0; h < 24; h++) {
    const now = Date.UTC(2026, 11, 23, h, 20), t = nextDaily(now);
    assert.equal(dhakaHour(t), 8);
    assert.ok(t - now >= 12 * 36e5 && t - now <= 36 * 36e5);
  }
});

test('jobs: a due report, a risk check between reports, nothing at night, nothing after stop', () => {
  const H = 36e5, now = Date.UTC(2026, 11, 23, 6); // noon in Dhaka
  const st = (o) => ({ subs: { F1: { on: true, next: now + H, sent: {}, ...o } } });
  assert.deepEqual(dueJobs(st({ next: now }), now), [{ farmerId: 'F1', kind: 'report' }]);
  assert.deepEqual(dueJobs(st({}), now), []);
  assert.deepEqual(dueJobs(st({ lastReport: now - 3 * H }), now), [{ farmerId: 'F1', kind: 'warnings' }]);
  assert.deepEqual(dueJobs(st({ lastReport: now - 5 * H, checked: now - H }), now), []);
  const night = now + 11 * H;
  assert.deepEqual(dueJobs(st({ next: night + H, lastReport: now }), night), []);
  assert.deepEqual(dueJobs(st({ on: false, next: now }), now), []);
});

test('office notices wait for the office chat, and only urgent ones go out at night', () => {
  const noon = Date.UTC(2026, 11, 23, 6), night = noon + 11 * 36e5;
  const s = { subs: { O: { on: true, next: night + 36e6, sent: {} } } };
  assert.deepEqual(dueJobs(s, noon, 'O'), []);
  toOffice(s, 'fault', { now: noon });
  assert.deepEqual(dueJobs(s, noon, 'O'), [{ farmerId: 'O', kind: 'office' }]);
  assert.deepEqual(dueJobs(s, night, 'O'), []);
  assert.deepEqual(dueJobs(s, noon, null), []);
  toOffice(s, 'event', { urgent: true, now: noon });
  assert.equal(dueJobs(s, night, 'O').length, 1);
});

test('a photo sent as a file is looked at; a file that cannot be opened is said so', () => {
  const state = { subs: { F1: { chatId: 5, on: true, photoOk: true, sent: {} } } }, ctx = { state, farmers: [], now: Date.now(), today };
  const file = (mime_type, file_size = 1e6) => handle({ chat: { id: 5, type: 'private' }, from: { id: 5 }, caption: 'আলু', document: { file_id: 'D', mime_type, file_size } }, ctx);
  const ok = file('image/png').at(-1);
  assert.deepEqual([ok.photo, ok.crop], ['D', 'potato']);
  for (const bad of [file('image/heic'), file('image/svg+xml'), file('image/jpeg', 3e7), file('application/pdf')]) assert.ok(bad.length === 1 && bad[0].text && !bad[0].photo);
});

test('a photo only our own model has seen is kept for the second check, and stays marked', () => {
  const state = { subs: {} };
  assert.ok(keepLook(state, { farmerId: 'F1', photo: 'D', crop: 'potato', partial: true }, 0));
  assert.equal(state.looks[0].partial, true);
  assert.equal(keepLook(state, { ...state.looks[0], tries: 5 }, 0), false);
});

test('an answer the internet dropped is tried again, then kept until the line is back', async () => {
  const sleep = async () => {}; let n = 0;
  assert.equal(await again(async () => { if (++n < 3) throw new Error('network'); return 'sent'; }, { sleep }), 'sent');
  n = 0;
  await assert.rejects(again(async () => { n++; throw Object.assign(new Error('blocked'), { status: 403 }); }, { sleep }));
  assert.equal(n, 1, 'a refusal is not repeated');
  const waited = []; n = 0;
  await again(async () => { if (!n++) throw Object.assign(new Error('slow down'), { status: 429, retryAfter: 9 }); }, { sleep: async (ms) => waited.push(ms) });
  assert.deepEqual(waited, [9000]);
  const state = {};
  keepUnsent(state, { body: { text: 'ক' } }, 0); keepUnsent(state, { body: { text: 'খ' } }, 10 * 36e5);
  assert.deepEqual(unsentNow(state, 1).map((m) => m.body.text), ['ক', 'খ']);
  assert.deepEqual(unsentNow(state, 13 * 36e5).map((m) => m.body.text), ['খ'], 'an old answer no longer helps');
});

test('switched on again at night, the report comes the very next morning', () => {
  const now = Date.UTC(2026, 11, 25, 22, 9), at8 = Date.UTC(2026, 11, 26, 2); // 04:09 in Dhaka
  assert.equal(nextDaily(now, 1), at8);
  assert.equal(nextDaily(at8, 1), at8 + 24 * 3600e3);
  const state = { subs: { RAZIB: { chatId: 5, on: false, sent: {}, lastReport: now - 5 * 3600e3 } } };
  handle({ chat: { id: 5, type: 'private' }, from: { id: 5 }, text: 'চালু' }, { state, farmers: [{ farmerId: 'RAZIB', name: 'x', phone: '01900000000' }], now, today: '2026-12-26' });
  assert.equal(state.subs.RAZIB.next, at8);
});
