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
  // a fact path the model copies from the facts ("[rotation.best.why]") is internal too
  const d = stub('Your soil pH is 7.1 [soil.ph]. It is fine [rotation.best.why].');
  assert.equal((await answerNeural({ question: 'soil?', data: { soil: { ph: 7.1 } }, lang: 'en', llm: d.llm })).reply, 'Your soil pH is 7.1. It is fine.');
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
  // the AWD page says "below the soil" but is about water: not offered for a soil question
  assert.deepEqual(relevantPassages('What keeps my soil healthy?', P, data).map((p) => p.id), []);
  // A question with no known topic gets only this crop's own guide, not a water or heat page it did not ask about.
  assert.deepEqual(relevantPassages('Tell me something', P, data).map((p) => p.id), ['d']);
  assert.deepEqual(relevantPassages('What am I growing, and when is it ready?', P, data).map((p) => p.id), ['d']);
});

test('the yield fact says it is for the whole field, with its size, never per bigha', () => {
  const data = { plan: { crop: { en: 'Lentil', bn: 'মসুর ডাল' }, yield: { maundLow: 11, maundHigh: 11 } }, farmer: { areaBigha: 2 } };
  const en = factsFor(data, 2500, 'en'), bn = factsFor(data, 2500, 'bn');
  assert.match(en, /whole field \(2 bigha\): 11 maunds in total/);
  assert.doesNotMatch(en, /per bigha/);
  assert.match(bn, /পুরো জমিতে \(২ বিঘা\) মোট ফলন: ১১ মণ/);
});

test('statesFact: numbers, names and dates are found only when the reply states them', async () => {
  const { statesFact, valueAt } = await import('./chakraNeural.js');
  assert.equal(statesFact('Your soil pH is 5.7, a little sour.', 5.7), true);
  assert.equal(statesFact('আপনার মাটির pH ৫.৭।', 5.7, 'bn'), true);
  assert.equal(statesFact('pH 15.7', 5.7), false);
  assert.equal(statesFact('pH 5.75', 5.7), false);
  assert.equal(statesFact('No rain is expected in the next three days.', 0, 'en', 'today.weather.rainNext3'), true);
  assert.equal(statesFact('Sow mung bean next.', { en: 'Mungbean', bn: 'মুগ ডাল' }), true);
  assert.equal(statesFact('পরে মুগ ডাল লাগান।', { en: 'Mungbean', bn: 'মুগ ডাল' }, 'bn'), true);
  assert.equal(statesFact('Harvest from February 1.', { en: '1 Feb', bn: '১ ফেব্রুয়ারি' }), true);
  assert.equal(statesFact('Harvest in February.', { en: '1 Feb', bn: '১ ফেব্রুয়ারি' }), false);
  assert.equal(statesFact('কাটা শুরু ১ ফেব্রুয়ারি থেকে।', { en: '1 Feb', bn: '১ ফেব্রুয়ারি' }, 'bn'), true);
  assert.equal(valueAt({ a: { b: { c: 3 } } }, 'a.b.c'), 3);
});

test('weather that is not live is never handed to the model as figures', () => {
  const data = { today: { weather: { rain7: 0, rainNext3: 0, tmax: 27, live: false } } };
  const f = factsFor(data, 2500, 'en');
  assert.doesNotMatch(f, /27|rainNext3"?:\s*0/);
  assert.match(f, /could not be fetched now/);
  const live = factsFor({ today: { weather: { rain7: 4, rainNext3: 12, tmax: 31, live: true } } }, 2500, 'en');
  assert.match(live, /next 3 days 12 mm, top temperature 31°C/);
});

test('a pest or disease page is offered only for the crop in the field now', async () => {
  const { relevantPassages, pestPageCrop } = await import('./chakraNeural.js');
  const data = { plan: { crop: { en: 'Mustard', bn: 'সরিষা' } }, rotation: { best: { crop: { en: 'Mungbean', bn: 'মুগ ডাল' } } } };
  const P = [
    { id: 'chunk_47', title: 'জাব পোকা (Aphids) on Lentil', en: 'aphid pest' },
    { id: 'chunk_31', title: 'জাব পোকা (Aphids) on Mustard', en: 'aphid pest' },
    { id: 'chunk_303', title: 'মশুরের জাব পোকা — মসুর (DAE BAMIS)', bn: 'মেলাথিয়ন ২মি.লি./লিটার', cite: { id: 'bamis-pest-58-2', title: 'BAMIS বালাই তথ্য - মসুর' } },
    { id: 'chunk_297', title: 'জাব পোকা — মুগ (DAE BAMIS)', bn: 'পোকা', cite: { id: 'bamis-pest-57-1', title: 'BAMIS বালাই তথ্য - মুগ' } },
    { id: 'chunk_293', title: 'জাব পোকা — সরিষা (DAE BAMIS)', bn: 'পোকা', cite: { id: 'bamis-pest-44-2', title: 'BAMIS বালাই তথ্য - সরিষা' } },
  ];
  assert.equal(pestPageCrop(P[0]), 'lentil');
  assert.equal(pestPageCrop(P[2]), 'মসুর');
  assert.deepEqual(relevantPassages('জাব পোকা মারতে কী করব?', P, data).map((p) => p.id), ['chunk_31', 'chunk_293']);
  const rice = { plan: { crop: { en: 'Boro rice', bn: 'বোরো ধান' } } };
  assert.deepEqual(relevantPassages('blast disease', [{ id: 'b', title: 'ব্লাস্ট — ধান আমন (DAE BAMIS)', bn: 'রোগ' }], rice).map((p) => p.id), ['b']);
});
