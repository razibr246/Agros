// Scores the Chakra team (src/engine/agentTeam.js) with a real language model against hand-written cases
// (scripts/check/agent_eval_set.json): six field situations, four questions each (two Bangla, two English), each
// labelled with the specialist that should answer and the facts a right answer cites. The labels were written before
// any model was run and are not changed to suit one.
//   right    = the answer passed the team's checks (AT1/AT2) and cites at least one expected fact
//   routed   = the coordinator's team includes the expected specialist
//   json     = share of model turns that were one valid JSON object
// The fixed crew (no model) is scored on the same cases as the baseline.
// Model: any OpenAI-style chat endpoint, e.g. MLX on a Mac:
//   .cache/venv-train/bin/python -m mlx_lm server --model mlx-community/Qwen3-1.7B-4bit --port 8090
//   node scripts/check/agent_eval.mjs --url http://127.0.0.1:8090/v1 --model mlx-community/Qwen3-1.7B-4bit --name "Qwen3 1.7B (MLX 4-bit)" [--out file.json]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { runTeam, parseTurn } from '../../src/engine/agentTeam.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', null), name = arg('name', url ?? 'rules'), out = arg('out', null), model = arg('model', 'default');
const set = JSON.parse(readFileSync(new URL('./agent_eval_set.json', import.meta.url)));
const today = Date.UTC(2026, 10, 4);
const base = {
  farmer: { id: 'EVAL', union: 'Chauhat', name: { bn: 'রহিম', en: 'Rahim' } }, today, officer: { bn: 'করিম', en: 'Karim' },
  water: { color: 'GREEN' }, weather: { rain7: 0, rainNext3: 0, tmax: 30 }, requests: [], unread: 0,
};

let turns = 0, jsonTurns = 0, ms = 0;
const llm = url ? async (msgs) => {
  const t = Date.now();
  // Same as src/ai/localLLM.js: Qwen3 is told not to think aloud, so the eval scores what the app runs.
  const messages = /qwen3/i.test(model) ? msgs.map((m, i) => (i === 0 && m.role === 'system' ? { ...m, content: `${m.content}\n/no_think` } : m)) : msgs;
  const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 320 }) });
  const j = await r.json();
  // A server error is a broken run, never a wrong answer: stop rather than score it.
  if (!r.ok || j.error || !j.choices) throw new Error(`model server error: ${JSON.stringify(j).slice(0, 300)}`);
  let text = j.choices?.[0]?.message?.content ?? '';
  text = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  turns++; if (parseTurn(text)) jsonTurns++; ms += Date.now() - t;
  return text;
} : null;

const rows = [];
for (const sc of set.scenarios) {
  const ctx = { ...base, ...sc.ctx, weather: { ...base.weather, ...sc.ctx.weather } };
  for (const q of sc.questions) {
    const r = await runTeam({ ctx, tasks: sc.tasks ?? [], question: q.q, llm, lang: q.lang });
    const plan = r.trace.find((t) => t.coordinator)?.coordinator?.team ?? r.trace.filter((t) => t.asked).map((t) => t.member);
    const right = r.mode !== 'rules (no model answer passed the checks)' && r.cites.some((k) => q.expect.includes(k));
    rows.push({ scenario: sc.id, q: q.q, lang: q.lang, expectMember: q.member, plan, mode: r.mode, cites: r.cites, right, routed: plan.includes(q.member),
      checks: r.checks, answer: r.say.en || r.say.bn });
    process.stdout.write(right ? '.' : 'x');
  }
}
const n = rows.length, pct = (k) => rows.filter(k).length / n;
const res = { name, cases: n, right: pct((r) => r.right), routed: pct((r) => r.routed), agentAnswers: pct((r) => r.mode === 'agents'),
  json: turns ? jsonTurns / turns : null, turns, secondsPerTurn: turns ? ms / turns / 1000 : null,
  byLang: Object.fromEntries(['bn', 'en'].map((l) => [l, rows.filter((r) => r.lang === l && r.right).length / rows.filter((r) => r.lang === l).length])), rows };
console.log(`\n${name}: right ${(res.right * 100).toFixed(1)}% (bn ${(res.byLang.bn * 100).toFixed(0)}%, en ${(res.byLang.en * 100).toFixed(0)}%), routed ${(res.routed * 100).toFixed(1)}%, `
  + `model answers kept ${(res.agentAnswers * 100).toFixed(1)}%, valid JSON turns ${res.json == null ? '-' : (res.json * 100).toFixed(1) + '%'}, ${res.secondsPerTurn?.toFixed(2) ?? '-'} s/turn`);
if (out) { const all = existsSync(out) ? JSON.parse(readFileSync(out)) : { generated: null, runs: {} }; all.generated = new Date().toISOString(); all.runs[name] = res; writeFileSync(out, JSON.stringify(all, null, 1)); }
