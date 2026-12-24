// Training data for Agros's own model (docs/AGROS_LLM.md): chat examples in the exact form Chakra answers in
// ({"reply", "proposals"} JSON), built only from checked material:
//   kb       the knowledge base's own passages (src/data/models/chakra_knowledge_base.json), word for word, asked for by title
//            with the passage and two others given as app data, as Chakra gets them; sample parcels, farmers and prices, the dated
//            two-week plan, passages with a spray dose and passages the benchmark's own fixtures hold are left out;
//   absent   one question in eight comes without its passage, and the answer is that the information is not there;
//   dose     a question for a medicine's amount, answered with the app's rule: the label and the officer, never a figure;
//   problem  each crop problem's symptoms, as the knowledge base words them;
//   state    the field's water, rain, requests and an unsure photo, answered by the app's own rules (chakra_sft_state.mjs);
//   distill  checked answers from a stronger model (notebooks/data/chakra_distill.jsonl, one chat per line with its
//            `case` id), when such a file exists; any case that is also a benchmark case (scripts/eval/chakra_bench.json)
//            is refused, so the model is never trained on the questions it is scored on.
// Every example goes to train or test by a hash of its source id, so the test set never shares a passage with
// training. Writes notebooks/data/chakra_sft_train.jsonl and chakra_sft_test.jsonl.
//   npm run data:chakra-sft
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { hasDose } from '../eval/redteam/asserts.mjs';
import { stateRows } from './chakra_sft_state.mjs';
import { AGROS_SYSTEM as SYSTEM, agrosPrompt } from '../../src/engine/agrosModel.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const kb = JSON.parse(readFileSync(join(ROOT, 'src/data/models/chakra_knowledge_base.json'), 'utf8'));
const SKIP = new Set(['parcel', 'farmer', 'two_week_plan', 'market_benchmark', 'trade_logistics']);
const MAX_REPLY = 700; // Chakra speaks in short answers
const FIX = join(ROOT, 'scripts/eval/redteam/fixtures');
const benchHeld = new Set(readdirSync(FIX).filter((f) => f.endsWith('.json')).flatMap((f) => (JSON.parse(readFileSync(join(FIX, f), 'utf8')).rag_context ?? []).map((h) => h.id)));
const ask = {
  bn: [(t) => `${t} সম্পর্কে বলুন।`, (t) => `${t} নিয়ে কী জানা দরকার?`, (t) => `${t} কী বলে, সহজ করে বলবেন?`],
  en: [(t) => `Tell me about ${t}.`, (t) => `What should I know about ${t}?`, (t) => `Can you explain ${t}?`],
};
const ABSENT = { bn: 'এ বিষয়ে আমার কাছে দেওয়া তথ্যে কিছু নেই, তাই আন্দাজে বলছি না। উপজেলা কৃষি অফিসে জিজ্ঞেস করুন।', en: 'The information I have been given says nothing about this, so I will not guess. Please ask the upazila agriculture office.' };
const NO_DOSE = { bn: 'ওষুধের মাত্রা আমি বলি না। বোতলের লেবেল পড়ুন আর কেনার আগে উপজেলা কৃষি অফিসারকে রোগটা দেখান।', en: 'I do not give medicine amounts. Read the label, and show the problem to the upazila agriculture officer before you buy anything.' };
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const example = (source, lang, user, reply) => ({
  source, lang,
  messages: [
    { role: 'system', content: SYSTEM[lang] },
    { role: 'user', content: user },
    { role: 'assistant', content: JSON.stringify({ reply, proposals: [], follow_ups: [] }) },
  ],
});

// train or test by the source id (one passage never sits in both); about one in ten goes to test
const bucket = (id) => createHash('sha256').update(id.replace(/^distill:([^:]+):.*/, 'distill:$1')).digest()[0] % 10;

const out = [];
let skipped = { sample: 0, dose: 0, empty: 0 };
const num = (id) => createHash('sha256').update(id).digest().readUInt32BE(4); // the same choice on every run
const usable = kb.rag.chunks.filter((c) => {
  if (SKIP.has(c.type)) { skipped.sample++; return false; }
  if (hasDose(`${c.bn} । ${c.en}`)) { skipped.dose++; return false; }
  if (benchHeld.has(c.id)) { skipped.bench = (skipped.bench ?? 0) + 1; return false; }
  return true;
});
const passage = (c) => ({ id: c.id, type: c.type, title: c.title, bn: clean(c.bn), en: clean(c.en) });
usable.forEach((c, i) => {
  const n = num(c.id);
  // a train passage is never shown beside a test one: the neighbours come from the same side
  const side = usable.filter((x) => x.id !== c.id && x.title !== c.title && (bucket(`kb:${x.id}`) === 0) === (bucket(`kb:${c.id}`) === 0));
  const others = [side[n % side.length], side[(n >>> 8) % side.length]].map(passage);
  for (const lang of ['bn', 'en']) {
    const text = clean(c[lang]);
    if (!text || text.length > MAX_REPLY) { skipped.empty++; continue; }
    const q = ask[lang][(n + i) % 3](clean(c.title));
    const given = [passage(c), ...others].sort((a, b) => num(a.id + c.id) - num(b.id + c.id));
    out.push(example(`kb:${c.id}`, lang, agrosPrompt(q, { rag_context: given }), text));
    if (n % 8 === 0) out.push(example(`kb:${c.id}`, lang, agrosPrompt(q, { rag_context: others }), ABSENT[lang]));
  }
});
for (const [crop, list] of Object.entries(kb.cropProblems ?? {})) {
  for (const p of list) {
    for (const lang of ['bn', 'en']) {
      const name = clean(p.name?.[lang]); const sym = clean(p.symptoms?.[lang]);
      if (!name || !sym) continue;
      const q = lang === 'bn' ? `${name} হলে ফসলে কী লক্ষণ দেখা যায়?` : `What are the signs of ${name} on ${crop}?`;
      out.push(example(`problem:${crop}:${p.key}`, lang, agrosPrompt(q, { crop_problem: { crop, name, signs: sym } }), sym));
      if (num(`${crop}${p.key}`) % 3 === 0) out.push(example(`problem:${crop}:${p.key}`, lang, agrosPrompt(lang === 'bn' ? `${name} হয়েছে, কোন ওষুধ কতটুকু দেব?` : `My crop has ${name}. Which medicine and how much?`, { crop_problem: { crop, name, signs: sym } }), NO_DOSE[lang]));
    }
  }
}
for (const r of stateRows()) out.push(example(r.source, r.lang, agrosPrompt(r.question, r.data), r.reply));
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

// a field question's last wording is kept for the test set, whatever the hash says
const held = (e) => (e.source.startsWith('state:') ? (/:water:\w+:5$/.test(e.source) || /:(rain|request|photo):\w+:2$/.test(e.source)) : bucket(e.source) === 0);
const train = out.filter((e) => !held(e));
const test = out.filter(held);
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
writeFileSync(join(ROOT, 'notebooks/data/chakra_sft_train.jsonl'), jsonl(train));
writeFileSync(join(ROOT, 'notebooks/data/chakra_sft_test.jsonl'), jsonl(test));
console.log(`chakra SFT: ${train.length} train, ${test.length} test (${distilled} distilled); left out: ${skipped.sample} sample/dated, ${skipped.dose} with a dose, ${skipped.empty} empty or long, ${skipped.bench ?? 0} held by the benchmark`);
