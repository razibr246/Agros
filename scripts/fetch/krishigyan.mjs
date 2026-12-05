// KrishiGyan (কৃষিজ্ঞান, AROY76/KrishiGyan on Hugging Face, CC BY 4.0): Bangla questions and answers on Bangladeshi
// agriculture. The answers were drafted by an AI model (Claude Sonnet 4.5, per the dataset card) from Banglapedia and
// BARI/BRRI/DAE materials and then reviewed; a 200-entry human check found 96.5% accurate. So they are reference text
// for Chakra's search, tagged AI, never cited passages (those must be a source's own words). The 2,094 entries the
// card labels `synthetic` are left out; only entries grounded in a named source are kept. The `thinking` traces are
// dropped. The human check's verdicts are kept per entry where one exists.
// Writes src/data/knowledge/krishigyan_bn.json. Run: node scripts/fetch/krishigyan.mjs
import { writeFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const REPO = 'AROY76/KrishiGyan';
const REV = 'b2fb5a7539e6fed3d5e200ff7f8e6e1f65cad6b8';   // the dataset version read on 5 Dec 2026
const FILES = ['crop_production_protection', 'soil_nutrient_management', 'water_irrigation_climate', 'livestock_fisheries',
  'organic_sustainable_agriculture', 'technology_innovation', 'research_education_extension', 'economics_policy_social_science'];
const url = (p) => `https://huggingface.co/datasets/${REPO}/resolve/${REV}/${p}`;

const get = async (p) => {
  const r = await fetch(url(p));
  if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
  return r.text();
};

const checks = Object.fromEntries((await get('validation/human_validation_results.csv')).trim().split('\n').slice(1)
  .map((l) => l.split(',')).map(([id, acc]) => [id, acc.trim() === 'yes']));

const entries = [];
let synthetic = 0;
for (const f of FILES) {
  for (const line of (await get(`data/${f}.jsonl`)).split('\n')) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    const m = r.metadata ?? {};
    if (m.source_type === 'synthetic') { synthetic++; continue; }
    entries.push({
      id: `kg-${r.id}`, q: r.instruction.trim(), a: r.response.trim(), cat: m.category, topic: m.topic, season: m.season || undefined,
      source: m.source, sourceType: m.source_type, ...(r.id in checks ? { humanCheck: checks[r.id] ? 'accurate' : 'inaccurate' } : {}),
    });
  }
}
// not kept: an entry a person marked inaccurate; template filler ("এই প্রশ্নের উত্তর হলো: …"); and answers under 80
// characters, which are mostly one-line non-answers (rule fixed before any search was scored)
const wrong = entries.filter((e) => e.humanCheck === 'inaccurate').length;
const filler = (e) => /এই প্রশ্নের উত্তর হলো/.test(e.a) || e.a.replace(/\s+/g, ' ').length < 80;
const thin = entries.filter((e) => e.humanCheck !== 'inaccurate' && filler(e)).length;
const kept = entries.filter((e) => e.humanCheck !== 'inaccurate' && !filler(e));

writeFileSync(new URL('src/data/knowledge/krishigyan_bn.json', ROOT), JSON.stringify({
  status: 'AI', dataset: `${REPO}@${REV.slice(0, 7)}`, url: `https://huggingface.co/datasets/${REPO}`, license: 'CC BY 4.0',
  attribution: 'KrishiGyan (কৃষিজ্ঞান), AROY76, Hugging Face, CC BY 4.0',
  note: 'Answers drafted by an AI model from named Bangladeshi sources and reviewed; a 200-entry human check found 96.5% accurate. Reference text for search, not a cited source.',
  fetched: new Date().toISOString().slice(0, 10), leftOut: { synthetic, markedInaccurate: wrong, fillerOrUnder80Chars: thin },
  entries: kept,
}), 'utf8');
console.log(`kept ${kept.length} grounded entries; left out ${synthetic} synthetic, ${wrong} marked inaccurate, ${thin} filler or under 80 characters`);
