import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  keepMessage, threadTitle, normaliseThreads, upsertThread, deleteThread, renameThread, allMessages, groupThreads, searchThreads,
  threadsToCSV, threadsToJSON, parseCSV, importThreads, emptyThreads, threadsKey, THREADS_MAX,
} from './chatThreads.js';

const NOW = Date.parse('2026-12-11T10:00:00Z');
const u = (id, text, extra = {}) => ({ id, who: 'user', text, at: '2026-12-11T09:00:00Z', ...extra });
const b = (id, text, extra = {}) => ({ id, who: 'bot', text, at: '2026-12-11T09:00:05Z', ...extra });

test('a saved message keeps its words and the details shown under it, never a greeting, card or picture', () => {
  const m = keepMessage(b('b1', 'Hold irrigation; 12 mm rain is due.', { tags: ['AI', 'MODEL'], model: 'gemini-4-hydrogen', checkOk: true, cites: [{ id: 'p1' }], sources: [{ url: 'https://dae.gov.bd/x', title: 'DAE' }, { url: 'javascript:alert(1)', title: 'bad' }], nav: '/farmer/today' }));
  assert.deepEqual(m.tags, ['AI', 'MODEL']);
  assert.equal(m.model, 'gemini-4-hydrogen');
  assert.equal(m.checkOk, true);
  assert.equal(m.sources.length, 1, 'only https sources are kept');
  assert.equal(m.nav, '/farmer/today');
  assert.equal(keepMessage(b('g', 'Hello', { greeting: true })), null);
  assert.equal(keepMessage({ id: 't', who: 'task', text: 'x' }), null);
  const photo = keepMessage(u('p', '', { photo: { crop: 'tomato', dataUrl: 'data:image/jpeg;base64,AAAA' } }));
  assert.deepEqual(photo.photo, { crop: 'tomato', kept: false });
  assert.ok(!JSON.stringify(photo).includes('base64'), 'the picture itself is never saved');
});

test('chats are titled from the first question, merged by message id, newest first, and capped', () => {
  let s = emptyThreads();
  s = upsertThread(s, 'a', [b('g', 'hi', { greeting: true })], { now: NOW });
  assert.equal(s.threads.length, 0, 'a chat starts with a question');
  s = upsertThread(s, 'a', [u('1', 'আজ কি সেচ দিতে হবে?'), b('2', 'না, বৃষ্টি আসছে।')], { now: NOW });
  s = upsertThread(s, 'a', [u('1', 'আজ কি সেচ দিতে হবে?'), b('2', 'না, বৃষ্টি আসছে।'), u('3', 'কবে দেব?')], { now: NOW + 1 });
  assert.equal(s.threads[0].messages.length, 3);
  assert.equal(s.threads[0].title, 'আজ কি সেচ দিতে হবে?');
  const same = upsertThread(s, 'a', [u('3', 'কবে দেব?')], { now: NOW + 2 });
  assert.equal(same, s, 'nothing new: the same store, no needless write');
  s = upsertThread(s, 'b', [u('4', 'Tomato leaves have spots')], { now: NOW + 3 });
  assert.equal(s.threads[0].id, 'b');
  s = renameThread(s, 'a', '  Irrigation  plan ');
  s = upsertThread(s, 'a', [u('5', 'more')], { now: NOW + 4 });
  assert.equal(s.threads.find((t) => t.id === 'a').title, 'Irrigation plan', 'a renamed chat keeps its name');
  assert.equal(allMessages(s).length, 5);
  s = deleteThread(s, 'b');
  assert.deepEqual(s.threads.map((t) => t.id), ['a']);
  let many = emptyThreads();
  for (let i = 0; i < THREADS_MAX + 5; i++) many = upsertThread(many, `t${i}`, [u(`m${i}`, `q${i}`)], { now: NOW + i });
  assert.equal(many.threads.length, THREADS_MAX);
  assert.equal(many.threads[0].id, `t${THREADS_MAX + 4}`);
  assert.equal(threadTitle([u('x', 'x'.repeat(100))]).length, 58);
  assert.equal(threadsKey('agros', 'farmer', 'f1'), 'agros.chakra-threads.farmer.f1');
});

test('an old flat history becomes one chat; junk in storage is dropped', () => {
  const legacy = [u('1', 'old question'), b('2', 'old answer')];
  const s = normaliseThreads(null, { legacy, now: NOW });
  assert.equal(s.threads.length, 1);
  assert.equal(s.threads[0].messages.length, 2);
  assert.equal(normaliseThreads({ threads: [null, { id: 5 }, { id: 'ok', messages: 'x' }] }).threads.length, 1);
});

test('the sidebar groups chats by day and finds them by words', () => {
  const D = 86400000;
  const ts = [{ id: '1', title: 'a', updated: NOW, messages: [] }, { id: '2', title: 'b', updated: NOW - D, messages: [] }, { id: '3', title: 'c', updated: NOW - 3 * D, messages: [] }, { id: '4', title: 'd', updated: NOW - 90 * D, messages: [u('x', 'blast on rice')] }];
  assert.deepEqual(groupThreads(ts, NOW).map((g) => g.key), ['today', 'yesterday', 'week', 'older']);
  assert.deepEqual(searchThreads(ts, 'BLAST').map((t) => t.id), ['4']);
});

test('export to Excel CSV keeps Bangla, quotes, commas and newlines, and defuses formulas; import reads it back', () => {
  let s = upsertThread(emptyThreads(), 'a', [u('1', 'দাম কত, ৳৫০০?'), b('2', 'Line one\n"quoted", =SUM(A1)', { tags: ['AI'], checkOk: true }), u('3', '=HYPERLINK("http://x")')], { now: NOW });
  const csv = threadsToCSV(s);
  assert.ok(csv.startsWith('﻿'), 'byte-order mark so Excel reads UTF-8');
  assert.match(csv, /'=HYPERLINK/, 'a cell starting with = is not run as a formula');
  const rows = parseCSV(csv);
  assert.equal(rows.length, 4);
  assert.equal(rows[1][4], 'দাম কত, ৳৫০০?');
  assert.equal(rows[2][4], 'Line one\n"quoted", =SUM(A1)');
  const into = importThreads(emptyThreads(), csv, { now: NOW });
  assert.equal(into.chats, 1);
  assert.equal(into.store.threads[0].messages[1].text, 'Line one\n"quoted", =SUM(A1)');
  assert.equal(into.store.threads[0].messages[0].who, 'user');
  assert.equal(into.store.threads[0].messages[2].text, '=HYPERLINK("http://x")', 'the apostrophe is removed on import');
  // importing the same chats again adds nothing
  const again = importThreads(into.store, csv, { now: NOW });
  assert.equal(again.messages, 0);
});

test('export to JSON round-trips; bad files are refused', () => {
  const s = upsertThread(emptyThreads(), 'a', [u('1', 'q'), b('2', 'a', { sources: [{ url: 'https://x.org', title: 'X' }] })], { now: NOW });
  const json = threadsToJSON(s, { role: 'farmer', person: 'f1', now: NOW });
  const r = importThreads(emptyThreads(), json, { now: NOW });
  assert.equal(r.chats, 1);
  assert.equal(r.store.threads[0].messages[1].sources[0].url, 'https://x.org');
  assert.equal(importThreads(emptyThreads(), '{"x":1}').error, 'bad_file');
  assert.equal(importThreads(emptyThreads(), 'a,b\n1,2').error, 'bad_file');
  assert.equal(importThreads(emptyThreads(), '').error, 'empty');
});
