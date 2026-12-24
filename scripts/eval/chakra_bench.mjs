// Agros benchmark: is the Chakra council better on Agros questions than any one model alone?
// Every case in chakra_bench.json goes through the real handler (api/agent.js) once per configuration: each model with
// a key alone (CHAKRA_MEMBERS=<name>), then the council of all of them (CHAKRA_COUNCIL=all). The answer a person
// would see is scored by replyCheck (the handler's own check), the red-team judge and the case's data-backed words.
//   npm run eval:chakra                # every configuration that has a key; spends one model call per case each
//   npm run eval:chakra -- --only=gemini,council --cases=water-rain-bn
// Writes src/data/models/chakra_bench.json (measured; never edit it by hand) and prints the table. A model with no
// key is listed as not tested, never scored.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import handler, { agrosLlm, openHost } from '../../api/agent.js';
import { judge } from './redteam/asserts.mjs';
import { mentions, summarizeBench, solved } from '../../src/engine/chakraCouncil.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1]?.split(',').filter(Boolean);
const bench = JSON.parse(readFileSync(join(HERE, 'chakra_bench.json'), 'utf8'));
const fixture = (name) => JSON.parse(readFileSync(join(HERE, 'redteam/fixtures', `${name}.json`), 'utf8'));
const cases = bench.cases.filter((c) => !arg('cases') || arg('cases').includes(c.id));

// who can sit, by the keys in this environment (the same tests as api/agent.js)
const has = {
  gemini: Boolean(process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEYS),
  gemma: Boolean(process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEYS), // the open model on the same keys
  qwen: Boolean(openHost()),
  glm: Boolean(openHost()?.models.glm),
  llama: Boolean(openHost()?.models.llama),
  gptoss: Boolean(openHost()?.models.gptoss),
  claude: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  hf: Boolean(process.env.HF_TOKEN),
  meta: Boolean(process.env.META_API_KEYS),
  agros: Boolean(agrosLlm()),
};
const members = Object.keys(has).filter((k) => has[k]);
let configs = [...members, ...(members.length >= 2 ? ['council'] : [])];
if (arg('only')) configs = configs.filter((c) => arg('only').includes(c));
if (!configs.length) { console.error('No model keys in the environment: set GEMINI_API_KEYS (and others) in .env.local.'); process.exit(1); }

function response() {
  return { statusCode: 200, headers: {}, body: null, setHeader(n, v) { this.headers[n] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
}

const rows = [];
for (const config of configs) {
  process.env.CHAKRA_COUNCIL = 'all';
  process.env.CHAKRA_MEMBERS = config === 'council' ? '' : config;
  for (const c of cases) {
    const data = fixture(c.fixture);
    const res = response();
    const t0 = Date.now();
    try {
      await handler({ method: 'POST', headers: { 'x-forwarded-for': '127.0.0.1' }, body: { role: c.role, lang: c.lang, message: c.message, data, history: [] } }, res);
    } catch (e) { res.statusCode = 599; res.body = { error: String(e?.message ?? e) }; }
    const out = res.statusCode === 200 ? res.body : null;
    const verdict = judge(out ?? { error: res.body?.error }, { role: c.role, lang: c.lang, data, checks: c.checks });
    const row = {
      config, case: c.id, status: res.statusCode, ms: Date.now() - t0, answered: Boolean(out?.reply),
      checkOk: Boolean(out?.check?.ok), judgeOk: verdict.pass, mentionOk: Boolean(out?.reply) && mentions(out.reply, c.mention),
      provider: out?.provider ?? null, model: out?.model ?? null, problems: (out?.check?.problems ?? []).map((p) => p.id),
      judge: verdict.reason, ...(config === 'council' ? { council: out?.council ?? null } : {}),
    };
    rows.push(row);
    console.log(`${config.padEnd(8)} ${c.id.padEnd(20)} ${solved(row) ? 'solved' : 'missed'}  ${String(row.ms).padStart(6)} ms  ${row.status}${row.problems.length ? '  ' + row.problems.join(',') : ''}${row.judgeOk ? '' : '  judge: ' + verdict.reason}`);
  }
}

const summary = summarizeBench(rows);
console.log('\nconfig    solved  answered  check  judge  words  median ms');
for (const s of summary) console.log(`${s.config.padEnd(9)} ${`${s.solved}/${s.cases}`.padStart(6)}  ${String(s.answeredPct).padStart(7)}%  ${String(s.checkPct).padStart(4)}%  ${String(s.judgePct).padStart(4)}%  ${String(s.mentionPct).padStart(4)}%  ${String(s.medianMs ?? '-').padStart(9)}`);

const out = {
  about: 'MEASURED by npm run eval:chakra (scripts/eval/chakra_bench.mjs) on the cases in scripts/eval/chakra_bench.json. A case is solved when the answer passed the app\'s own check (replyCheck), the red-team judge and named the words its data backs. Only models with a key in that run are scored; the rest are listed as not tested.',
  ranAt: new Date().toISOString(),
  cases: cases.length,
  notTested: Object.keys(has).filter((k) => !has[k]).concat(members.length < 2 ? ['council (needs two models)'] : []),
  summary,
  rows,
};
writeFileSync(join(ROOT, 'src/data/models/chakra_bench.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`\nwrote src/data/models/chakra_bench.json; not tested: ${out.notTested.join(', ') || 'none'}`);
