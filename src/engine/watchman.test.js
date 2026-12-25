import test from 'node:test';
import assert from 'node:assert/strict';
import { step, overdue, answerCase, newestOpen, caseText, officeText, caseWord, troublesOf, sowTrouble, appWatch, DEADLINE_H, REOPEN_DAYS } from './watchman.js';
import { handle, watchField, caseTold, caseUntold, caseAnswer, lateCases, phoneOnlyOf } from '../../scripts/bot/telegram_bot.mjs';
import { farmerTasks, authorize, gateFor } from './chakra.js';
import { DAY, parseISO } from './dates.js';

const H = 36e5, noon = Date.UTC(2026, 11, 25, 6), today = parseISO('2026-12-25');
const both = (x) => ({ bn: x, en: x });
const hz = (o = {}) => ({ id: 'cold', severity: 'medium', date: '2026-12-27', rule: both('শীত'), advice: [both('বীজতলা ঢাকুন')], ...o });
const cold = troublesOf({ hazards: [hz()], today })[0];

test('a problem opens one case, stays one case, and closes when it was looked for and is gone', () => {
  const a = step({}, [cold], { now: noon });
  assert.equal(a.fresh.length, 1);
  const b = step(a.book, [cold], { now: noon + 3 * H });
  assert.equal(b.fresh.length, 0);
  assert.equal(step(b.book, [], { now: noon + 6 * H }).book.cold.state, 'open', 'a source that did not answer closes nothing');
  assert.equal(step(b.book, [], { now: noon + 6 * H, checked: () => true }).book.cold.state, 'gone');
  const worse = step(b.book, [{ ...cold, severity: 'high' }], { now: noon + 4 * H });
  assert.equal(worse.fresh[0].due, noon + 4 * H + DEADLINE_H.high * H);
});

test('done closes it and it is not asked again for some days; silence makes it late once', () => {
  const { book } = step({}, [cold], { now: noon });
  const done = answerCase(book, 'cold', 'done', noon + H);
  assert.equal(step(done, [cold], { now: noon + DAY }).fresh.length, 0);
  assert.equal(step(done, [cold], { now: noon + (REOPEN_DAYS + 1) * DAY }).fresh.length, 1);
  assert.equal(overdue(book, noon + 47 * H).length, 0);
  assert.equal(overdue(book, noon + 48 * H).length, 1);
  assert.equal(overdue(answerCase(book, 'cold', 'late', noon + 48 * H), noon + 90 * H).length, 0);
});

test('an empty field is asked about only after the usual day, with a fresh picture and no crop told', () => {
  const jan = parseISO('2027-01-25'), bare = [{ d: '2027-01-20', ndvi: 0.12, ndwi: -0.2, water: 0 }];
  assert.equal(sowTrouble({ series: bare, today: jan }).id, 'sow');
  assert.equal(sowTrouble({ series: bare, told: { crop: 'boro' }, today: jan }), null);
  assert.equal(sowTrouble({ series: bare, today: parseISO('2027-01-18') }), null);
  assert.equal(sowTrouble({ series: [{ ...bare[0], d: '2027-01-02' }], today: jan }), null);
  assert.equal(sowTrouble({ series: [{ ...bare[0], ndvi: 0.6 }], today: jan }), null);
});

test('the words name the farmer and the field, and no spray, dose or disease', () => {
  const c = step({}, [cold], { now: noon }).book.cold, who = { name: 'করিম', field: 'পূবের জমি', place: 'চৌহাট' };
  for (const x of [caseText({ ...who, c, share: true }), ...['fresh', 'late', 'help', 'nophone', 'done'].map((why) => officeText({ ...who, c, why }))]) {
    assert.match(x, /করিম/); assert.match(x, /পূবের জমি/); assert.doesNotMatch(x, /undefined|null|স্প্রে|গ্রাম\/|মিলি/);
  }
  assert.doesNotMatch(caseText({ ...who, c, share: false }), /অফিসকে জানাব/);
  assert.deepEqual(['করেছি', '✅ করেছি', 'সাহায্য চাই', 'পারছি না', 'সাহায্য', 'সেচ কবে করব'].map(caseWord), ['done', 'done', 'help', 'help', null, null]);
});

const about = () => ({ name: 'করিম', field: 'পূবের জমি', place: '' });
const start = (o = {}) => ({ subs: { F1: { chatId: 5, on: true, sent: {}, officeOk: true, ...o } } });
test('the bot: the office hears of a problem, and again once when the farmer does not answer', () => {
  const s = start(), [c] = watchField(s, 'F1', [cold], { now: noon });
  caseTold(s, 'F1', c, { now: noon, about, office: 'O' });
  assert.equal(s.outbox.length, 1);
  assert.equal(lateCases(s, { now: noon + 47 * H, about, office: 'O' }).length, 0);
  assert.equal(lateCases(s, { now: noon + 60 * H, about, office: 'O' }).length, 0, 'never at night');
  assert.equal(lateCases(s, { now: noon + 72 * H, about, office: 'O' })[0].chatId, 5);
  assert.match(s.outbox[1].text, /ফোন করে সমাধান/);
  assert.equal(lateCases(s, { now: noon + 73 * H, about, office: 'O' }).length, 0);
  handle({ chat: { id: 5, type: 'private' }, from: { id: 5 }, text: 'করেছি' }, { state: s, farmers: [{ farmerId: 'O', office: true }], now: noon + 74 * H, today, about });
  assert.equal(s.cases.F1.cold.state, 'done');
  assert.match(s.outbox[2].text, /জানিয়েছেন কাজটি করেছেন/);
});

test('the bot: nothing goes to the office without the farmer’s yes, except their own call for help', () => {
  const s = start({ officeOk: undefined }), [c] = watchField(s, 'F1', [cold], { now: noon });
  caseTold(s, 'F1', c, { now: noon, about, office: 'O' });
  assert.equal(lateCases(s, { now: noon + 72 * H, about, office: 'O' }).length, 0);
  assert.equal(s.outbox, undefined);
  assert.ok(caseAnswer({ id: 'F1', caseId: 'cold', how: 'help' }, { state: s, now: noon + H, about, office: 'O' }));
  assert.equal(s.outbox.length, 1);
  assert.equal(newestOpen(s.cases.F1).id, 'cold', 'help keeps it open');
});

test('the bot: a message that did not go out leaves no case, and a farmer with no Telegram is for the office to call', () => {
  const s = start(), [c] = watchField(s, 'F1', [cold], { now: noon });
  caseUntold(s, 'F1', c);
  assert.equal(watchField(s, 'F1', [cold], { now: noon + H }).length, 1);
  const p = { subs: {} }, [d] = watchField(p, 'F2', [cold], { now: noon });
  caseTold(p, 'F2', d, { now: noon, about, office: 'O', phoneOnly: true });
  assert.match(p.outbox[0].text, /টেলিগ্রাম নেই/);
  assert.equal(overdue(p.cases.F2, noon + 90 * H).length, 0);
});

test('the bot: "stop" or "no" in the bot ends the watch, even for a farmer once noted as phone only', () => {
  const f = [{ farmerId: 'F1', phoneOnly: '2026-12-25' }];
  assert.equal(phoneOnlyOf(f, { subs: {} }).length, 1);
  for (const o of [{ on: false }, { officeOk: false }]) {
    const s = start(o), [c] = watchField(s, 'F1', [cold], { now: noon });
    assert.equal(phoneOnlyOf(f, s).length, 0);
    caseTold(s, 'F1', c, { now: noon, about, office: 'O', phoneOnly: true });
    assert.equal(s.outbox, undefined);
  }
});

const farmer = { id: 'F1', union: 'Chauhat', village: 'Chauhat', villageBn: 'চৌহাট', name: both('করিম') };
test('the app: a warning shown and not done goes to the officer once, by itself only in agent mode', () => {
  const log = [{ farmerId: 'F1', id: 'cold', date: '2026-12-27', severity: 'medium', firstSeen: '2026-12-23' }];
  const ask = (o = {}) => appWatch({ farmerId: 'F1', hazards: [hz()], hazardLog: log, today, ...o });
  assert.equal(ask().length, 1);
  assert.equal(ask({ hazardLog: [{ ...log[0], firstSeen: '2026-12-24' }] }).length, 0);
  assert.equal(ask({ actionLog: [{ farmerId: 'F1', hazardId: 'cold', d: '2026-12-24' }] }).length, 0);
  assert.equal(ask({ requests: [{ id: ask()[0].id }] }).length, 0);
  const plan = { crop: { id: 'boro', bn: 'বোরো', en: 'Boro' }, confirmed: false, daysToPlant: -8 };
  assert.equal(appWatch({ farmerId: 'F1', plan, today }).length, 1);
  assert.equal(appWatch({ farmerId: 'F1', plan: { ...plan, confirmed: true }, today }).length, 0);
  const t = farmerTasks({ farmer, today, overdue: ask() }).find((x) => x.kind === 'watch');
  assert.ok(authorize('farmer', t.effects[0], { farmerId: 'F1', union: 'Chauhat' }).ok);
  assert.equal(gateFor('farmer', 'agent', t), 'auto');
  assert.equal(gateFor('farmer', 'manual', t), 'confirm');
});
