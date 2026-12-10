// ChakraLLM neural path against the rule engine, on the fixed questions the evidence uses
// (scripts/build/answer_check_eval.json, demo farmer, same app data as scripts/build/evidence.mjs).
//   rules   = the voice brain (src/voice/brain.js, rule engine + BM25), the offline answer today
//   neural  = src/engine/chakraNeural.js with a local model; counted: passed the checks first time, after one retry,
//             after repair, or replaced by the rule engine
// Passing the checks means no ungrounded number, no own dose, right language, sources and water advice consistent:
// it is not the same as a good answer, so every answer is saved for a person to read.
// Model: any OpenAI-style endpoint, e.g. MLX on a Mac:
//   .cache/venv-train/bin/python -m mlx_lm server --model mlx-community/gemma-4-e2b-it-4bit --port 8091
//   node scripts/check/chakra_neural_eval.mjs --url http://127.0.0.1:8091/v1 --model mlx-community/gemma-4-e2b-it-4bit --name "Gemma 4 E2B (MLX 4-bit)"
import { readFileSync, writeFileSync } from 'node:fs';
import { answerNeural } from '../../src/engine/chakraNeural.js';
import { checkReply } from '../../src/engine/replyCheck.js';
import { createSession, respond } from '../../src/voice/brain.js';
import { farmerContext, agentData } from '../lib/evidence_ctx.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url'), model = arg('model', 'default'), name = arg('name', model);
const out = arg('out', new URL('../../src/data/models/colab/chakra_neural_results.json', import.meta.url));
const set = JSON.parse(readFileSync(new URL('../build/answer_check_eval.json', import.meta.url)));
const c = farmerContext(set.farmer);

let calls = 0, ms = 0;
const llm = async (messages) => {
  const t = Date.now();
  const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 300, chat_template_kwargs: { enable_thinking: false } }) });   // Gemma 4 / Qwen3 think aloud otherwise and fill the token budget
  const j = await r.json();
  if (!r.ok || j.error || !j.choices) throw new Error(`model server error: ${JSON.stringify(j).slice(0, 300)}`);
  calls++; ms += Date.now() - t;
  return j.choices[0].message?.content ?? '';
};

const rows = [];
for (const q of set.questions) {
  const data = agentData(c, q.q);
  const session = createSession({ role: 'farmer', lang: q.lang });
  const rules = (text) => respond(text, c.snap, session)?.say ?? null;
  const ruleReply = rules(q.q);
  const ruleCheck = checkReply({ reply: ruleReply ?? '', data, role: 'farmer', message: q.q, lang: q.lang });
  const n = await answerNeural({ question: q.q, data, lang: q.lang, role: 'farmer', llm, rules: (t) => respond(t, c.snap, createSession({ role: 'farmer', lang: q.lang }))?.say ?? null });
  rows.push({ lang: q.lang, q: q.q, rules: { reply: ruleReply, pass: ruleCheck.problems.every((p) => p.level !== 'fix') },
    neural: { source: n.source, attempts: n.attempts, reply: n.reply, problems: n.problems.map((p) => p.id), rejected: n.rejected ?? null } });
  console.log(`${q.lang} ${n.source.padEnd(15)} ${q.q.slice(0, 60)}`);
}
const count = (f) => rows.filter(f).length;
const res = {
  status: 'MODEL', generated: new Date().toISOString().slice(0, 19) + 'Z', model: name, ran_on: `local, ${url}`,
  questions: rows.length, set: 'scripts/build/answer_check_eval.json',
  rules: { passChecks: count((r) => r.rules.pass) },
  neural: {
    firstTry: count((r) => r.neural.source === 'neural' && r.neural.attempts === 1),
    afterRetry: count((r) => r.neural.source === 'neural' && r.neural.attempts === 2),
    repaired: count((r) => r.neural.source === 'neural-repaired'),
    fellBackToRules: count((r) => r.neural.source === 'rules'),
    byLang: Object.fromEntries(['bn', 'en'].map((l) => [l, { n: count((r) => r.lang === l), ownAnswer: count((r) => r.lang === l && r.neural.source !== 'rules') }])),
    modelCalls: calls, secondsPerCall: calls ? Math.round(ms / calls / 100) / 10 : null,
  },
  caveat: 'Passing the checks means grounded, no own dose, right language; it does not mean the answer is good. Read the answers in rows.',
  rows,
};
writeFileSync(out, JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify({ rules: res.rules, neural: { ...res.neural } }));
