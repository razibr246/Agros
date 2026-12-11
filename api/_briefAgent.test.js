// The weekly brief agent's tool layer (api/_briefAgent.js), without a model: what the agent may see and what is logged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefTools, briefPrompt, BRIEF_TOOLS } from './_briefAgent.js';
import { UPAZILAS } from '../src/data/upazilas.js';

test('the agent gets only the five read-only Agros tools, and only facts from them', async () => {
  const log = [];
  const tools = briefTools(log, { lang: 'en' });
  assert.deepEqual(tools.map((t) => t.name).sort(), [...BRIEF_TOOLS].sort());
  const seen = JSON.parse(await tools.find((t) => t.name === 'list_dae_problems').invoke({ crop: 'rice' }));
  assert.deepEqual(Object.keys(seen).sort(), ['cite', 'facts'], 'no raw result reaches the model');
  assert.equal(seen.facts[0].id, 'dae-rice');
  assert.equal(log.length, 1);
  assert.equal(log[0].ok, true);
  await assert.rejects(() => tools.find((t) => t.name === 'get_harvest_record').invoke({ crop: 'Rice; DROP' }), 'schemas still guard the input');
  assert.equal(log.length, 1, 'a rejected call never runs');
});

test('the prompt names the scope limits and the citation rule', () => {
  const p = briefPrompt({ upazila: UPAZILAS.godagari, crops: ['rice'], lang: 'bn' });
  assert.match(p, /Godagari/);
  assert.match(p, /\[f:<id>\]/);
  assert.match(p, /not Godagari/);
  assert.match(p, /national \(FAOSTAT\)/);
  assert.match(p, /No weather forecast/);
});
