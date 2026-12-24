// The governance gate (docs/governance/ai_register.json): no model or AI endpoint ships without an entry that says
// what it does, how risky it is, who is in charge, what leaves the phone, and which test or record backs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { systems } = JSON.parse(readFileSync(`${ROOT}docs/governance/ai_register.json`, 'utf8'));
const files = systems.flatMap((s) => s.files);
const listed = (p) => files.some((f) => f === p || (f.endsWith('/') && p.startsWith(f)));
const list = (dir, re) => readdirSync(ROOT + dir, { recursive: true }).map((f) => `${dir}/${f}`).filter((f) => re.test(f));

test('every model file and every module that calls a model is in the register', () => {
  const models = [...list('public/models', /\.(onnx|gguf|task|tflite)$/), ...readdirSync(`${ROOT}src/data/models`).filter((f) => f.endsWith('.json')).map((f) => `src/data/models/${f}`), ...list('src/ai', /\.js$/)];
  const callers = list('api', /(?<!\.test)\.js$/).filter((f) => /generativelanguage|gemini-|claude-|@anthropic-ai|ollama|LlmAgent|router\.huggingface/i.test(readFileSync(ROOT + f, 'utf8')));
  assert.ok(models.length > 15 && callers.length > 5);
  assert.deepEqual([...models, ...callers].filter((f) => !listed(f)), []);
});

test('every entry is complete, and a high-risk one names a test that exists', () => {
  assert.equal(new Set(systems.map((s) => s.id)).size, systems.length);
  for (const s of systems) {
    for (const k of ['name', 'kind', 'does', 'oversight', 'dataLeaves', 'limits']) assert.ok(s[k]?.length > 5, `${s.id}: ${k}`);
    assert.ok(['low', 'medium', 'high'].includes(s.risk), s.id);
    for (const f of [...s.files, ...s.evidence]) assert.ok(existsSync(ROOT + f), `${s.id}: ${f} does not exist`);
    if (s.risk !== 'low') assert.ok(s.evidence.some((f) => f.endsWith('.test.js')), `${s.id} needs a test`);
  }
});

test('tests named as evidence really run in npm test', () => {
  const run = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8')).scripts.test.split(' ');
  for (const f of new Set(systems.flatMap((s) => s.evidence).filter((x) => x.endsWith('.test.js')))) assert.ok(run.includes(f), f);
});
