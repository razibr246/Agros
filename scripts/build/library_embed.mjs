// Meaning-based search for Chakra's reference library: embeds every KrishiGyan entry (src/data/knowledge/krishigyan_bn.json)
// and the questions in scripts/build/krishigyan_eval.json with the same int8 multilingual-e5 model the browser downloads
// for "Better search" (src/engine/semanticSearch.js), stored as int8. Writes src/data/knowledge/krishigyan_vectors.json.
// Run: node scripts/build/library_embed.mjs   (rerun after node scripts/fetch/krishigyan.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { pipeline, env } from '@huggingface/transformers';
import { MODEL_ID, DTYPE, packVector } from '../../src/engine/semanticSearch.js';

const ROOT = new URL('../../', import.meta.url);
env.cacheDir = new URL('.cache/transformers', ROOT).pathname;
const data = JSON.parse(readFileSync(new URL('src/data/knowledge/krishigyan_bn.json', ROOT)));
const evalSet = JSON.parse(readFileSync(new URL('scripts/build/krishigyan_eval.json', ROOT)));

const t0 = Date.now();
const embed = await pipeline('feature-extraction', MODEL_ID, { dtype: DTYPE });
const vec = async (text) => Array.from((await embed(text, { pooling: 'mean', normalize: true })).data);

const entries = [];
for (const [i, e] of data.entries.entries()) {
  entries.push(packVector(await vec(`passage: ${e.q}\n${e.a}`.slice(0, 1500))));
  if (i % 500 === 0) console.log(i, 'of', data.entries.length, Math.round((Date.now() - t0) / 1000), 's');
}
const questions = [];
for (const q of evalSet.questions) questions.push(packVector(await vec(`query: ${q.q}`)));

writeFileSync(new URL('src/data/knowledge/krishigyan_vectors.json', ROOT), JSON.stringify({
  status: 'MODEL', model: MODEL_ID, dtype: DTYPE, dims: 384, dataset: data.dataset, generated: new Date().toISOString().slice(0, 10),
  seconds: Math.round((Date.now() - t0) / 1000), ids: data.entries.map((e) => e.id), entries, evalQuestions: questions,
}));
console.log('wrote src/data/knowledge/krishigyan_vectors.json in', Math.round((Date.now() - t0) / 1000), 's');
