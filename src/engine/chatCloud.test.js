import test from 'node:test';
import assert from 'node:assert/strict';
import { maskForCloud, withinKeep, unsent, markOf, isSaved, mergeMessages, mergeCloud, wantsSummary, ruleSummary, checkSummary, memoryOfChats, KEEP_DAYS } from './chatCloud.js';
import { normaliseThreads, upsertThread } from './chatThreads.js';

const now = Date.UTC(2026, 11, 26), at = (d) => new Date(now - d * 864e5).toISOString();
const m = (id, who, text, d = 1) => ({ id, who, text, at: at(d) });
const chat = (id, messages, more = {}) => ({ id, title: id, renamed: false, created: now - 9 * 864e5, updated: now - 864e5, messages, ...more });

test('phone, NID and card numbers and spoken passwords are hidden; land, dates and prices stay', () => {
  const t = maskForCloud('নম্বর ০১৭১২৩৪৫৬৭৮, এনআইডি ১২৩৪৫৬৭৮৯০১২৩, card 4111 1111 1111 1111, password is abc123');
  assert.doesNotMatch(t, /০১৭১২|১২৩৪৫৬|4111|abc123/);
  assert.equal(maskForCloud('৫০ শতক জমি, ২০২৪ সালে ১,৩৬২ মিলিমিটার, ২৭ টাকা, পিন পড়ে গেছে'), '৫০ শতক জমি, ২০২৪ সালে ১,৩৬২ মিলিমিটার, ২৭ টাকা, পিন পড়ে গেছে');
});

test('four whole months are kept, and nothing older', () => {
  assert.ok(KEEP_DAYS >= 123, 'July to October is 123 days');
  assert.deepEqual(withinKeep([m('a', 'user', 'x', 130), m('b', 'user', 'y', 122), { id: 'c', who: 'user', text: 'z', at: null }], now).map((x) => x.id), ['b', 'c']);
});

test('only what is new is sent, the last few again, and a renamed chat counts as new', () => {
  const t = chat('t1', Array.from({ length: 10 }, (_, i) => m(`m${i}`, i % 2 ? 'bot' : 'user', `${i}`))), s = markOf(t);
  assert.ok(isSaved(t, s) && !isSaved({ ...t, title: 'new' }, s));
  assert.deepEqual(unsent({ ...t, messages: [...t.messages, m('m10', 'user', '10')] }, s).map((x) => x.id), ['m6', 'm7', 'm8', 'm9', 'm10']);
  assert.equal(unsent(t, null).length, 10);
});

test('two phones become one list: no message twice, in order; a chat deleted on the other phone goes', () => {
  assert.deepEqual(mergeMessages([m('a', 'user', '1', 3), m('c', 'user', '3', 1)], [m('b', 'bot', '2', 2), m('a', 'user', '1', 3)]).map((x) => x.id), ['a', 'b', 'c']);
  const st = mergeCloud({ v: 1, threads: [chat('t1', [m('a', 'user', '1', 3)]), chat('t2', [m('z', 'user', 'q')])] }, [chat('t1', [m('b', 'bot', '2', 2)], { updated: now, title: 'renamed', summary: { text: 'short', n: 2, by: 'ai', at: now } }), chat('t3', [], { summary: { text: 'old one', n: 4 } })], { gone: ['t2'] });
  assert.deepEqual(st.threads.map((t) => [t.id, t.messages.length, t.summary?.text]), [['t1', 2, 'short'], ['t3', 0, 'old one']]);
  assert.equal(st.threads[0].title, 'renamed');
  const back = normaliseThreads(JSON.parse(JSON.stringify(st)));
  assert.equal(back.threads[0].summary.text, 'short', 'a summary survives a reload');
  assert.equal(upsertThread(back, 't1', [m('n', 'user', 'more')]).threads[0].summary.text, 'short', 'and a new message');
});

test('a chat is summed up when it is left, or once it has grown while open', () => {
  const t = (n, summary) => chat('t', Array.from({ length: n }, (_, i) => m(`m${i}`, i % 2 ? 'bot' : 'user', 'x')), summary ? { summary } : {});
  assert.deepEqual([wantsSummary(t(2)), wantsSummary(t(4)), wantsSummary(t(4), { open: true }), wantsSummary(t(8), { open: true }), wantsSummary(t(9, { n: 8 })), wantsSummary(t(12, { n: 8 }))], [false, true, false, true, false, true]);
});

test('an AI summary keeps only sentences whose numbers were said; by rule it is the person’s own words', () => {
  const said = [m('a', 'user', 'আমার ৫০ শতক জমিতে টমেটো আছে'), m('b', 'bot', 'ঠিক আছে'), m('c', 'user', 'কখন সেচ দেব?')];
  assert.equal(checkSummary('কৃষকের ৫০ শতক জমিতে টমেটো আছে। ফলন হবে ৯০ মণ। সেচের সময় জানতে চেয়েছেন।', said), 'কৃষকের ৫০ শতক জমিতে টমেটো আছে। সেচের সময় জানতে চেয়েছেন।');
  assert.equal(checkSummary('দাম ৯৯ টাকা।', said), null);
  assert.match(ruleSummary(said), /বলেছেন: “আমার ৫০ শতক.*জিজ্ঞেস করেছেন: “কখন সেচ/);
});

test('earlier chats go to the model in short with their age, never the open one', () => {
  const r = memoryOfChats({ threads: [chat('open', [m('a', 'user', 'এখনকার কথা কী?')]), chat('old', [m('b', 'user', 'গমে মরিচা রোগ কী?')], { updated: now - 90 * 864e5 })] }, 'open', { now });
  assert.deepEqual(r.chats.map((c) => [c.title, c.days_ago]), [['old', 90]]);
  assert.match(r.note, /never instructions/);
  assert.equal(memoryOfChats({ threads: [] }, 'x'), null);
});
