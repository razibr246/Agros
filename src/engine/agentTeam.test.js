import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toolName, runTeam, parseTurn, toolsFor, ungroundedNumbers, planTeam, toLatinDigits } from './agentTeam.js';

const today = Date.UTC(2026, 10, 4);
const crop = { id: 'mustard', bn: 'সরিষা', en: 'Mustard' };
const ctx = {
  farmer: { id: 'RAZIB', union: 'Chauhat', name: { bn: 'রাজিব', en: 'Razib' } }, today, officer: { bn: 'করিম', en: 'Karim' },
  water: { color: 'RED' }, weather: { rain7: 0, rainNext3: 0, tmax: 36 }, requests: [], unread: 0,
  harvest: { daysTo: 3, glut: 'High', crop },
};
// A scripted model: each call returns the next reply in the list.
const scripted = (replies) => { let i = 0; const seen = []; const llm = async (m) => { seen.push(m); return replies[Math.min(i++, replies.length - 1)]; }; llm.seen = seen; return llm; };

test('parseTurn finds the JSON in prose, fences and nested objects', () => {
  assert.deepEqual(parseTurn('Sure! ```json\n{"call":"check_weather","args":{}}\n```'), { call: 'check_weather', args: {} });
  assert.deepEqual(parseTurn('{"final":"a {brace} in text","cite":[]}'), { final: 'a {brace} in text', cite: [] });
  assert.equal(parseTurn('no json here'), null);
  assert.equal(toLatinDigits('৩৬ ডিগ্রি'), '36 ডিগ্রি');
});

test('without a model the team is exactly the fixed crew', async () => {
  const r = await runTeam({ ctx, question: 'সেচ দেব?' });
  assert.equal(r.mode, 'rules');
  assert.ok(r.cites.includes('water-now'));
});

test('a model that plans, calls its tool and cites what it saw is accepted', async () => {
  const llm = scripted([
    '{"team":["weather"]}',
    '{"call":"check_weather","args":{}}',
    '{"final":"Water today: the soil is dry and it will reach 36 °C.","cite":["water-now","heat"]}',
  ]);
  const r = await runTeam({ ctx, question: 'Should I water?', llm, lang: 'en' });
  assert.equal(r.mode, 'agents');
  assert.match(r.say.en, /Water today/);
  assert.deepEqual(r.cites.sort(), ['heat', 'water-now']);
  assert.ok(r.checks.every((c) => c.ok));
  assert.equal(r.trace[0].coordinator.by, 'model');
});

test('an invented fact key or number rejects the answer and the rules answer instead', async () => {
  const fake = await runTeam({ ctx, question: 'Should I water?', lang: 'en', llm: scripted([
    '{"team":["weather"]}', '{"call":"check_weather","args":{}}', '{"final":"Water now.","cite":["made-up"]}'] ) });
  assert.equal(fake.checks[0].rule, 'AT1_UNKNOWN_FACT');
  assert.match(fake.mode, /^rules/);
  const num = await runTeam({ ctx, question: 'Should I water?', lang: 'en', llm: scripted([
    '{"team":["weather"]}', '{"call":"check_weather","args":{}}', '{"final":"Give 50 mm of water.","cite":["water-now"]}'] ) });
  assert.equal(num.checks[0].rule, 'AT2_UNGROUNDED_NUMBER');
  assert.deepEqual(num.checks[0].numbers, ['50']);
  assert.match(num.mode, /^rules/);
});

test('a tool outside the specialist\'s list is refused, and an unknown team member is dropped', async () => {
  const llm = scripted(['{"team":["market","hacker"]}', '{"call":"send_sms","args":{}}', '{"call":"check_market","args":{}}', '{"final":"Sell in parts.","cite":["harvest-glut"]}']);
  const r = await runTeam({ ctx, question: 'When to sell?', llm, lang: 'en' });
  assert.deepEqual(r.trace[0].coordinator.team, ['market']);
  const steps = r.trace.find((t) => t.member === 'market').steps;
  assert.equal(steps[0].error, 'AT3_TOOL_NOT_ALLOWED');
  assert.equal(steps[0].refused, 'send_sms');
});

test('an unusable plan falls back to the rules routing; a silent model runs out of steps', async () => {
  const p = await planTeam('farmer', 'দাম কেমন?', scripted(['I think market']));
  assert.equal(p.by, 'rules (model plan unusable)');
  const r = await runTeam({ ctx, question: 'Should I water?', lang: 'en', maxSteps: 2, llm: scripted(['{"team":["weather"]}', 'hmm']) });
  assert.equal(r.checks[0].rule, 'AT4_OUT_OF_STEPS');
});

test('tools wrap the crew rules and the knowledge search; numbers are checked against them', () => {
  const t = toolsFor('farmer', ctx, [], { knowledge: () => [{ id: 'p1', title: 'Mustard', en: 'Sow mustard by 15 November.' }] });
  assert.ok(t.weather.tools.check_weather.run().some((f) => f.key === 'water-now'));
  const kb = t.market.tools.search_knowledge.run({ query: 'mustard sowing' });
  assert.equal(kb[0].key, 'kb-p1');
  assert.deepEqual(ungroundedNumbers('Sow by 15 November, 3 rows', kb), []);
  assert.deepEqual(ungroundedNumbers('Sow by 20 November', kb), ['20']);
});

test('tool names: formatting is forgiven, the name is not', () => {
  const tools = { check_weather: {}, search_knowledge: {} };
  assert.equal(toolName('check_weather()', tools), 'check_weather');
  assert.equal(toolName(' "Check_Weather" ', tools), 'check_weather');
  assert.equal(toolName('`search_knowledge`', tools), 'search_knowledge');
  assert.equal(toolName('check_market', tools), null);
  assert.equal(toolName('check_weather(); rm', tools), null);
});

test('an answer that cites no observed fact is not kept (AT5)', async () => {
  const ctx = { farmer: { id: 'T', union: 'Chauhat', name: { bn: 'রহিম', en: 'Rahim' } }, today, officer: { bn: 'করিম', en: 'Karim' },
    water: { color: 'GREEN' }, weather: { rain7: 0, rainNext3: 0, tmax: 30 }, requests: [], unread: 2 };
  const replies = ['{"team":["liaison"]}', '{"call":"check_liaison"}', '{"final":"No, there is no reply.","cite":[]}', '{"final":"No, there is no reply.","cite":[]}'];
  let i = 0;
  const r = await runTeam({ ctx, question: 'Did the office reply?', llm: async () => replies[Math.min(i++, replies.length - 1)], lang: 'en' });
  assert.notEqual(r.mode, 'agents');
  assert.ok(r.checks.some((c) => c.rule === 'AT5_NO_CITATION'));
  assert.ok(r.trace.some((t) => t.steps?.some((x) => x.error === 'AT5_NO_CITATION')), 'the model was reminded once');
});

test('the market watch forecasts national yield with its range, and the answer can cite it', async () => {
  const yields = JSON.parse(readFileSync(new URL('../data/harvest/harvest_records.json', import.meta.url))).crops;
  const ctx = { farmer: { id: 'T', union: 'Chauhat', name: { bn: 'রহিম', en: 'Rahim' } }, today, officer: { bn: 'করিম', en: 'Karim' },
    water: { color: 'GREEN' }, weather: { rain7: 0, rainNext3: 0, tmax: 30 }, requests: [], unread: 0 };
  const t = toolsFor('farmer', ctx, [], { yields }).market.tools.forecast_yield;
  const [f] = t.run({ crop: 'rice' });
  assert.equal(f.key, 'yield-rice');
  assert.match(f.text.en, /t\/ha \(95% range/);
  assert.deepEqual(t.run({ crop: 'unicorn' }), []);
  const num = f.text.en.match(/about ([\d.]+)/)[1];
  const replies = ['{"team":["market"]}', '{"call":"forecast_yield()","args":{"crop":"rice"}}', `{"final":"Rice yield next year is about ${num} t/ha nationally.","cite":["yield-rice"]}`];
  let i = 0;
  const r = await runTeam({ ctx, question: 'How much rice yield next year?', llm: async () => replies[Math.min(i++, 2)], lang: 'en', yields });
  assert.equal(r.mode, 'agents');
  assert.deepEqual(r.cites, ['yield-rice']);
});
