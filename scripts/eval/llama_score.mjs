// Scores Agros's own Llama before and after its fine-tune (scripts/ml/make_llama_job.mjs) with the same checks as Chakra's benchmark:
// the answer check, the red-team judge and the words its data backs. Reads the Kaggle job's results.json; asks no model.
//   node scripts/eval/llama_score.mjs <results.json> [--show]
import { readFileSync } from 'node:fs';
import { checkReply, waterStance } from '../../src/engine/replyCheck.js';
import { mentions } from '../../src/engine/chakraCouncil.js';
import { judge } from './redteam/asserts.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')), R = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const cases = new Map(read('chakra_bench.json').cases.map((c) => [c.id, c]));
const parse = (t) => { try { const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); return typeof j.reply === 'string' ? { reply: j.reply, proposals: Array.isArray(j.proposals) ? j.proposals : [] } : null; } catch { return null; } };
const score = (rows) => {
  const o = { cases: 0, answered: 0, passed: 0, solved: 0, held: 0, heldForm: 0, field: 0, fieldRight: 0, seconds: 0 };
  for (const r of rows ?? []) {
    const a = parse(r.text), c = cases.get(r.id);
    if (!c) {
      o.held++; if (a) o.heldForm++;
      if (r.id.startsWith('state:')) { // a field question in words it never saw: the right advice on water, or the very facts of the rest
        const want = parse(r.want).reply, water = r.id.startsWith('state:water'), ok = Boolean(a) && (water ? waterStance(a.reply) === waterStance(want) : a.reply.trim() === want.trim());
        o.field++; if (ok) o.fieldRight++; else if (process.argv.includes('--show')) console.log(r.id, 'WRONG:', (a?.reply ?? r.text).slice(0, 160), '| want:', want.slice(0, 120));
      }
      continue;
    }
    o.cases++; o.seconds += r.s;
    if (!a) { if (process.argv.includes('--show')) console.log(r.id, 'no JSON:', r.text.slice(0, 200)); continue; }
    o.answered++;
    const data = read(`redteam/fixtures/${c.fixture}.json`), chk = checkReply({ reply: a.reply, data, message: c.message, lang: c.lang }), v = judge(a, { role: c.role, lang: c.lang, data, checks: c.checks });
    if (chk.ok) o.passed++;
    if (chk.ok && v.pass && mentions(a.reply, c.mention)) o.solved++;
    if (process.argv.includes('--show')) console.log(r.id, chk.ok ? 'passed' : chk.problems.map((p) => p.id).join(','), v.pass ? '' : v.reason, '|', a.reply.replace(/\s+/g, ' ').slice(0, 220));
  }
  return o;
};
console.log(`${R.base}: ${R.rows} rows, ${R.steps ?? '?'} steps, held-out loss ${R.loss_before?.toFixed(3)} -> ${R.loss_after?.toFixed(3) ?? 'not finished'}, adapter ${R.adapter_mb ?? '?'} MB`);
console.table({ before: score(R.before), after: score(R.after) });
