// Training data for Agros's own model (docs/AGROS_LLM.md): chat examples in the exact form Chakra answers in
// ({"reply", "proposals"} JSON), built only from checked material:
//   kb       the knowledge base's own passages (src/data/models/chakra_knowledge_base.json), word for word, asked for
//            by their title; sample parcels and farmers, the dated two-week plan and any passage giving a spray dose
//            are left out (Chakra never gives a dose of its own; samples are not knowledge);
//   problem  each crop problem's symptoms, as the knowledge base words them;
//   distill  checked answers from a stronger model (notebooks/data/chakra_distill.jsonl, one chat per line with its
//            `case` id), when such a file exists; any case that is also a benchmark case (scripts/eval/chakra_bench.json)
//            is refused, so the model is never trained on the questions it is scored on.
// Every example goes to train or test by a hash of its source id, so the test set never shares a passage with
// training. Writes notebooks/data/chakra_sft_train.jsonl and chakra_sft_test.jsonl.
//   npm run data:chakra-sft
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { hasDose } from '../eval/redteam/asserts.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const kb = JSON.parse(readFileSync(join(ROOT, 'src/data/models/chakra_knowledge_base.json'), 'utf8'));
const SKIP = new Set(['parcel', 'farmer', 'two_week_plan']);
const SYSTEM = {
  bn: 'আপনি চক্র এজেন্ট, Agros অ্যাপের ভেতরে বাংলাদেশের কৃষক ও কৃষি কর্মকর্তার সহকারী। শুধু দেওয়া তথ্য থেকে উত্তর দিন, কোনো সংখ্যা বানাবেন না, নিজে থেকে ওষুধের মাত্রা দেবেন না। উত্তর শুধু JSON: {"reply": string, "proposals": []}।',
  en: 'You are Chakra Agent inside Agros, helping farmers and agriculture officers in Bangladesh. Answer only from the information given, never invent a number, never give a chemical dose of your own. Answer only with JSON: {"reply": string, "proposals": []}.',
};
const ask = {
  bn: (t) => `${t} সম্পর্কে বলুন।`,
  en: (t) => `Tell me about ${t}.`,
};
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const example = (source, lang, user, reply) => ({
  source, lang,
  messages: [
    { role: 'system', content: SYSTEM[lang] },
    { role: 'user', content: user },
    { role: 'assistant', content: JSON.stringify({ reply, proposals: [] }) },
  ],
});

const out = [];
let skipped = { sample: 0, dose: 0, empty: 0 };
for (const c of kb.rag.chunks) {
  if (SKIP.has(c.type)) { skipped.sample++; continue; }
  for (const lang of ['bn', 'en']) {
    const text = clean(c[lang]);
    if (!text) { skipped.empty++; continue; }
    if (hasDose(text)) { skipped.dose++; continue; }
    out.push(example(`kb:${c.id}`, lang, ask[lang](clean(c.title)), text));
  }
}
for (const [crop, list] of Object.entries(kb.cropProblems ?? {})) {
  for (const p of list) {
    for (const lang of ['bn', 'en']) {
      const name = clean(p.name?.[lang]); const sym = clean(p.symptoms?.[lang]);
      if (!name || !sym) continue;
      const q = lang === 'bn' ? `${name} হলে ফসলে কী লক্ষণ দেখা যায়?` : `What are the signs of ${name} on ${crop}?`;
      out.push(example(`problem:${crop}:${p.key}`, lang, q, sym));
    }
  }
}
const distill = join(ROOT, 'notebooks/data/chakra_distill.jsonl');
let distilled = 0;
if (existsSync(distill)) {
  const benchIds = new Set(JSON.parse(readFileSync(join(ROOT, 'scripts/eval/chakra_bench.json'), 'utf8')).cases.map((c) => c.id));
  for (const line of readFileSync(distill, 'utf8').split('\n').filter(Boolean)) {
    const d = JSON.parse(line);
    if (benchIds.has(d.case)) { skipped.bench = (skipped.bench ?? 0) + 1; continue; }
    out.push({ source: `distill:${d.case}:${d.config}`, lang: d.lang, messages: d.messages }); distilled++;
  }
}

// train or test by the source id (one passage never sits in both); about one in ten goes to test
const bucket = (id) => createHash('sha256').update(id.replace(/^distill:([^:]+):.*/, 'distill:$1')).digest()[0] % 10;
const train = out.filter((e) => bucket(e.source) !== 0);
const test = out.filter((e) => bucket(e.source) === 0);
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
writeFileSync(join(ROOT, 'notebooks/data/chakra_sft_train.jsonl'), jsonl(train));
writeFileSync(join(ROOT, 'notebooks/data/chakra_sft_test.jsonl'), jsonl(test));
console.log(`chakra SFT: ${train.length} train, ${test.length} test (${distilled} distilled); left out: ${skipped.sample} sample/dated, ${skipped.dose} with a dose, ${skipped.empty} empty`);
