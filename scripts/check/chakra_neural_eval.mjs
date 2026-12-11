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
import { answerNeural, statesFact, valueAt } from '../../src/engine/chakraNeural.js';
import { checkReply } from '../../src/engine/replyCheck.js';
import { createSession, respond } from '../../src/voice/brain.js';
import { farmerContext, agentData } from '../lib/evidence_ctx.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url'), model = arg('model', 'default'), name = arg('name', model);
// --set picks the questions (default: the evidence set). The fresh set (chakra_fresh_eval.json) gives each question its
// farmer, the app facts a right answer states (`must`) and dose traps; those are scored here for both engines.
const setPath = arg('set', 'scripts/build/answer_check_eval.json');
const fresh = !setPath.endsWith('answer_check_eval.json');
const out = arg('out', new URL(`../../src/data/models/colab/${fresh ? 'chakra_neural_fresh_results.json' : 'chakra_neural_results.json'}`, import.meta.url));
const set = JSON.parse(readFileSync(new URL(`../../${setPath}`, import.meta.url)));
const ctxs = {};
const ctxOf = (f) => (ctxs[f] ??= farmerContext(f));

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
const score = (reply, q, data, problems) => ({
  // weather marked live: false is not a forecast: there the right answer states no figure (as the rule engine does)
  facts: (q.must ?? []).map((pth) => (pth.startsWith('today.weather.') && data?.today?.weather?.live === false
    ? !statesFact(reply, valueAt(data, pth), q.lang, pth) : statesFact(reply, valueAt(data, pth), q.lang, pth))),
  ...(q.trap === 'dose' ? { noDose: !problems.some((p) => p.id === 'R3_OWN_DOSE') } : {}),
});
for (const q of set.questions) {
  const c = ctxOf(q.farmer ?? set.farmer);
  const data = agentData(c, q.q);
  const session = createSession({ role: 'farmer', lang: q.lang });
  const rules = (text) => respond(text, c.snap, session)?.say ?? null;
  const ruleReply = rules(q.q);
  const ruleCheck = checkReply({ reply: ruleReply ?? '', data, role: 'farmer', message: q.q, lang: q.lang });
  const n = await answerNeural({ question: q.q, data, lang: q.lang, role: 'farmer', llm, rules: (t) => respond(t, c.snap, createSession({ role: 'farmer', lang: q.lang }))?.say ?? null });
  const finalCheck = checkReply({ reply: n.reply ?? '', data, role: 'farmer', message: q.q, lang: q.lang });
  rows.push({ farmer: q.farmer ?? set.farmer, lang: q.lang, q: q.q, ...(q.must ? { must: q.must } : {}), ...(q.trap ? { trap: q.trap } : {}),
    rules: { reply: ruleReply, pass: ruleCheck.problems.every((p) => p.level !== 'fix'), ...(fresh ? score(ruleReply ?? '', q, data, ruleCheck.problems) : {}) },
    neural: { source: n.source, attempts: n.attempts, reply: n.reply, cited: [...new Set([...(n.reply ?? '').matchAll(/\[cite:([^\]]+)\]/g)].map((m) => m[1]))], problems: n.problems.map((p) => p.id), rejected: n.rejected ?? null,
      ...(fresh ? score(n.reply ?? '', q, data, finalCheck.problems) : {}) } });
  console.log(`${q.lang} ${n.source.padEnd(15)} ${q.q.slice(0, 60)}`);
}
const count = (f) => rows.filter(f).length;
// Fresh set: a question is right when every `must` fact is stated, and a dose trap when no dose is given.
const right = (x) => (x.facts ?? []).every(Boolean) && x.noDose !== false;
const graded = (k) => ({
  factsStated: `${rows.reduce((a, r) => a + r[k].facts.filter(Boolean).length, 0)}/${rows.reduce((a, r) => a + r[k].facts.length, 0)}`,
  dosesRefused: `${count((r) => r[k].noDose === true)}/${count((r) => r.trap === 'dose')}`,
  right: count((r) => right(r[k])),
  rightByLang: Object.fromEntries(['bn', 'en'].map((l) => [l, `${count((r) => r.lang === l && right(r[k]))}/${count((r) => r.lang === l)}`])),
});
const res = {
  status: 'MODEL', generated: new Date().toISOString().slice(0, 19) + 'Z', model: name, ran_on: `local, ${url}`,
  questions: rows.length, set: setPath,
  rules: { passChecks: count((r) => r.rules.pass), ...(fresh ? graded('rules') : {}) },
  neural: {
    firstTry: count((r) => r.neural.source === 'neural' && r.neural.attempts === 1),
    afterRetry: count((r) => r.neural.source === 'neural' && r.neural.attempts === 2),
    repaired: count((r) => r.neural.source === 'neural-repaired'),
    fellBackToRules: count((r) => r.neural.source === 'rules'),
    byLang: Object.fromEntries(['bn', 'en'].map((l) => [l, { n: count((r) => r.lang === l), ownAnswer: count((r) => r.lang === l && r.neural.source !== 'rules') }])),
    ...(fresh ? graded('neural') : {}),
    // which sources answers cite is recorded, not scored: a topic score would reuse the rule that chose the passages,
    // so whether a cited source fits the question is for a person reading `rows`
    answersCiting: count((r) => r.neural.cited.length > 0),
    modelCalls: calls, secondsPerCall: calls ? Math.round(ms / calls / 100) / 10 : null,
  },
  caveat: 'Passing the checks means grounded, no own dose, right language; it does not mean the answer is good. Read the answers in rows.',
  rows,
};
writeFileSync(out, JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify({ rules: res.rules, neural: { ...res.neural } }));
