// Which of Chakra's models answer on the live site? Sends a few benchmark questions in deep mode, where every model is asked
// at once, and prints who answered, passed the check, how long it took and who failed with which status. It uses the free quota:
//   node scripts/eval/council_live.mjs [--n 3] [--url https://…]
import { readFileSync } from 'node:fs';

const HERE = new URL('./', import.meta.url), args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const url = opt('--url', 'https://agroscongress.vercel.app'), n = Number(opt('--n', 3));
const all = JSON.parse(readFileSync(new URL('chakra_bench.json', HERE), 'utf8')).cases, step = Math.max(1, Math.floor(all.length / n));
const by = {};
const add = (name, k, ms) => { const b = (by[name] ??= { answered: 0, passed: 0, late: 0, failed: [], ms: [] }); if (k.late) b.late++; else if (k.failed !== undefined) b.failed.push(k.failed); else { b.answered++; b.passed += k.ok ? 1 : 0; b.ms.push(ms); } };
for (const c of all.filter((_, i) => i % step === 0).slice(0, n)) {
  const f = JSON.parse(readFileSync(new URL(`redteam/fixtures/${c.fixture}.json`, HERE), 'utf8')), t = Date.now();
  try {
    const r = await fetch(`${url}/api/agent`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(80_000), body: JSON.stringify({ role: c.role, lang: c.lang, deep: true, message: c.message, data: f.data ?? f }) });
    const j = await r.json().catch(() => ({}));
    console.log(`${c.id}: ${r.status} in ${Date.now() - t} ms, sent ${j.provider ?? '-'}${j.error ? ` (${j.error})` : ''}: ${String(j.reply ?? '').replace(/\s+/g, ' ').slice(0, 140)}`);
    for (const x of j.council ?? []) { add(x.provider, x, x.ms); if (!x.ok) console.log(`   ${x.provider} did not pass: ${x.problems.join(', ')}`); }
    for (const x of j.missed ?? []) add(x.name, { failed: x.status }, 0);
    for (const x of j.late ?? []) add(x, { late: true }, 0);
  } catch (e) { console.log(`${c.id}: ${e.name}`); }
}
console.table(Object.fromEntries(Object.entries(by).map(([k, b]) => [k, { answered: b.answered, passed: b.passed, 'too late': b.late, failed: b.failed.join(' ') || '-', 'typical ms': b.ms.sort((a, z) => a - z)[b.ms.length >> 1] ?? '-' }])));
