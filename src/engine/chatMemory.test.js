import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepable, mergeHistory, chatMemory, relatedPast, historyKey, HISTORY_MAX } from './chatMemory.js';

const msg = (id, who, text, extra = {}) => ({ id, who, text, ...extra });

test('only the person’s and Chakra’s words are kept, never tasks or restored past turns', () => {
  const k = keepable([msg('1', 'user', 'ধানে পোকা'), msg('2', 'bot', 'দেখছি'), msg('3', 'task', ''), msg('4', 'bot', '  '), msg('5', 'user', 'old', { past: true }), msg('6', 'bot', 'নমস্কার', { greeting: true })]);
  assert.deepEqual(k.map((m) => m.id), ['1', '2']);
});

test('history merges without duplicates and keeps only the newest', () => {
  const saved = [msg('a', 'user', 'x'), msg('b', 'bot', 'y')];
  const m = mergeHistory(saved, [msg('b', 'bot', 'y'), msg('c', 'user', 'z')]);
  assert.deepEqual(m.map((x) => x.id), ['a', 'b', 'c']);
  const many = Array.from({ length: HISTORY_MAX + 20 }, (_, i) => msg(`m${i}`, 'user', `q${i}`));
  const capped = mergeHistory([], many);
  assert.equal(capped.length, HISTORY_MAX);
  assert.equal(capped.at(-1).id, `m${HISTORY_MAX + 19}`);
});

test('memory names the crops and problems the person keeps asking about, most asked first', () => {
  const h = [msg('1', 'user', 'আমার বোরো ধানে পোকা লেগেছে', { at: '2026-11-01' }), msg('2', 'bot', 'টমেটো নয়'), msg('3', 'user', 'ধানে মাজরা পোকা আবার'),
    msg('4', 'user', 'টমেটোতে সেচ কখন দেব?')];
  const m = chatMemory(h);
  assert.equal(m.questionsAsked, 3);
  assert.deepEqual(m.crops.map((c) => c.key), ['rice', 'tomato']); // the bot's words are not counted
  assert.equal(m.topics[0].key, 'pests');
  assert.equal(m.recentQuestions.length, 3);
  assert.equal(m.since, '2026-11-01');
  assert.equal(chatMemory([msg('1', 'bot', 'hello')]), null);
  assert.equal(historyKey('agros', 'farmer', 'f1'), 'agros.chakra-history.farmer.f1');
});

test('an earlier chat about the same thing comes back with its answer; others and the open chat do not', () => {
  const h = [msg('1', 'user', 'বোরো ধানে মাজরা পোকা লেগেছে'), msg('2', 'bot', 'পোকার গর্ত দেখুন'), msg('3', 'user', 'আলুর দাম কত?'), msg('4', 'bot', 'দাম দেখুন'), msg('5', 'user', 'ধানের মাজরা এখন?')];
  const r = relatedPast(h, 'মাজরা পোকা আবার ধানের ক্ষেতে', { skip: new Set(['5']) });
  assert.deepEqual(r.map((x) => x.question), ['বোরো ধানে মাজরা পোকা লেগেছে']);
  assert.equal(r[0].answer, 'পোকার গর্ত দেখুন');
  assert.deepEqual(relatedPast(h, 'পেঁয়াজ সংরক্ষণ'), []);
  assert.deepEqual(relatedPast([], 'ধান'), []);
});
