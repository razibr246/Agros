// ChakraLLM neural path: the model's answer is used only when it passes the app's checks; otherwise it is asked once
// more, repaired, or replaced by the rule engine. The model is a stub, so these tests need no GPU or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerNeural, neuralMessages, factsFor } from './chakraNeural.js';

const data = { farmer: { id: 'F1', areaDec: 33 }, today: { water: { color: 'GREEN', reasons: [{ bn: 'আগামী ৩ দিনে ১২ মিমি বৃষ্টি', en: '12 mm of rain in the next 3 days' }] }, weather: { rainNext3: 12 } } };
const stub = (...answers) => { let i = 0; const calls = []; const llm = async (m) => { calls.push(m); return answers[Math.min(i++, answers.length - 1)]; }; return { llm, calls }; };

test('a grounded answer from the model is used as it is', async () => {
  const { llm, calls } = stub('About 12 mm of rain is expected in the next 3 days, so there is no need to irrigate now.');
  const r = await answerNeural({ question: 'Should I irrigate?', data, lang: 'en', llm });
  assert.equal(r.source, 'neural');
  assert.equal(r.attempts, 1);
  assert.equal(calls.length, 1);
  assert.match(calls[0][1].content, /12 mm of rain/); // the facts reach the model
});

test('an invented number is sent back once with the problem named, and the fixed answer is used', async () => {
  const { llm, calls } = stub('Your field has 40 mm of water left.', '12 mm of rain is coming, so wait before watering.');
  const r = await answerNeural({ question: 'How much water is left?', data, lang: 'en', llm });
  assert.equal(r.source, 'neural');
  assert.equal(r.attempts, 2);
  assert.match(calls[1][1].content, /G1_UNGROUNDED_NUMBER/);
});

test('an answer that cannot be made to pass is replaced by the rule engine', async () => {
  const { llm } = stub('Your field has 40 mm of water left.', 'Still 40 mm of water left.');
  const r = await answerNeural({ question: 'How much water?', data, lang: 'en', llm, rules: () => 'RULE ANSWER' });
  assert.equal(r.source, 'rules');
  assert.equal(r.reply, 'RULE ANSWER');
  assert.equal(r.problems[0].id, 'G1_UNGROUNDED_NUMBER');
});

test('the prompt asks for the app language, forbids doses and keeps the facts short', () => {
  const m = neuralMessages({ question: 'কী করব?', data, lang: 'bn' });
  assert.match(m[0].content, /Bangla/);
  assert.match(m[0].content, /dose/);
  assert.ok(factsFor({ today: { x: 'y'.repeat(9000) } }).length < 3600);
});

test('internal markers are removed, citation markers kept', async () => {
  const { llm } = stub('Your soil pH is 7.1 [soil]. It is fine [chunk_24].');
  const r = await answerNeural({ question: 'soil?', data: { soil: { ph: 7.1 } }, lang: 'en', llm });
  assert.equal(r.reply, 'Your soil pH is 7.1. It is fine.');
});

test('passages are offered only when they share a topic with the question, crop guides only for this crop', async () => {
  const { relevantPassages } = await import('./chakraNeural.js');
  const data = { plan: { crop: { en: 'Lentil', bn: 'মসুর ডাল' } }, rotation: { best: { crop: { en: 'Mustard', bn: 'সরিষা' } } } };
  const P = [
    { id: 'a', title: 'Safe AWD, step by step', en: 'Irrigate again when the water falls 15 cm below the soil.' },
    { id: 'b', title: 'Heat watch', en: 'Above 35 °C at flowering the pollen fails.' },
    { id: 'c', title: 'Crop Guide: Winter tomato', en: 'Yield 10 tonnes per hectare.' },
    { id: 'd', title: 'Crop Guide: মসুর ডাল (Lentil)', en: 'Yield 1.5 tonnes per hectare.' },
  ];
  assert.deepEqual(relevantPassages('Is it too hot at flowering?', P, data).map((p) => p.id), ['b']);
  assert.deepEqual(relevantPassages('What yield can I expect?', P, data).map((p) => p.id), ['d']);
  assert.deepEqual(relevantPassages('Should I irrigate this week?', P, data).map((p) => p.id), ['a']);
  // A question with no known topic keeps every passage except another crop's guide.
  assert.deepEqual(relevantPassages('Tell me something', P, data).map((p) => p.id), ['a', 'b', 'd']);
});

test('the yield fact says it is for the whole field, with its size, never per bigha', () => {
  const data = { plan: { crop: { en: 'Lentil', bn: 'মসুর ডাল' }, yield: { maundLow: 11, maundHigh: 11 } }, farmer: { areaBigha: 2 } };
  const en = factsFor(data, 2500, 'en'), bn = factsFor(data, 2500, 'bn');
  assert.match(en, /whole field \(2 bigha\): 11 maunds in total/);
  assert.doesNotMatch(en, /per bigha/);
  assert.match(bn, /পুরো জমিতে \(২ বিঘা\) মোট ফলন: ১১ মণ/);
});
