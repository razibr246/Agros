// Chakra's meaning-based search: embeds every knowledge-base passage with multilingual-e5-small (the int8 ONNX the
// browser downloads, run here through the same transformers.js), stores the vectors as int8, and scores BM25 alone,
// e5 alone and the two fused (reciprocal rank fusion, k = 60, fixed before scoring) on the hand-written questions in
// scripts/build/chakra_retrieval_eval.json. The question vectors are stored too, so src/engine/semanticSearch.test.js
// can re-check the score without the model. Writes src/data/models/chakra_embeddings.json.
// Run: node scripts/build/chakra_embed.mjs   (regenerate after npm run train:chakra)
import { readFileSync, writeFileSync } from 'node:fs';
import { pipeline, env } from '@huggingface/transformers';
import { searchRAG } from '../../src/engine/chakraLLM.js';
import { MODEL_ID, DTYPE, passageText, packVector, unpackVectors, cosineRank, fuse } from '../../src/engine/semanticSearch.js';

const ROOT = new URL('../../', import.meta.url);
env.cacheDir = new URL('.cache/transformers', ROOT).pathname;
const kb = JSON.parse(readFileSync(new URL('src/data/models/chakra_knowledge_base.json', ROOT)));
const evalSet = JSON.parse(readFileSync(new URL('scripts/build/chakra_retrieval_eval.json', ROOT)));
const chunks = kb.rag.chunks;

const t0 = Date.now();
const embed = await pipeline('feature-extraction', MODEL_ID, { dtype: DTYPE });
const vec = async (text) => Array.from((await embed(text, { pooling: 'mean', normalize: true })).data);

const passages = [];
for (const c of chunks) passages.push(packVector(await vec(passageText(c))));
const questions = [];
for (const q of evalSet.questions) questions.push(packVector(await vec(`query: ${q.q}`)));

const ids = chunks.map((c) => c.id);
const P = unpackVectors(passages);
const score = { bm25: [0, 0], e5: [0, 0], fused: [0, 0] };
const misses = { bm25: [], e5: [], fused: [] };
evalSet.questions.forEach((q, i) => {
  const want = chunks.find((c) => c.title.includes(q.expect)).id;
  const bm = searchRAG(q.q, { topK: 20, threshold: 0 }).map((r) => r.id);
  const se = cosineRank(unpackVectors([questions[i]])[0], P, ids, 20);
  const fu = fuse([bm, se]).slice(0, 3);
  for (const [k, list] of [['bm25', bm], ['e5', se], ['fused', fu]]) {
    if (list[0] === want) score[k][0]++; else misses[k].push(q.q);
    if (list.slice(0, 3).includes(want)) score[k][1]++;
  }
});
const n = evalSet.questions.length;
const results = Object.fromEntries(Object.entries(score).map(([k, [h1, h3]]) =>
  [k, { hit1: h1, hit3: h3, of: n, hit1Share: Math.round((h1 / n) * 1000) / 1000, misses: misses[k] }]));
console.log(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, `${v.hit1}/${n} first, ${v.hit3}/${n} top 3`])));

writeFileSync(new URL('src/data/models/chakra_embeddings.json', ROOT), JSON.stringify({
  status: 'MODEL', model: MODEL_ID, dtype: DTYPE, dims: 384, encoding: 'int8 per vector: [scale, ...bytes as base64]',
  generated: new Date().toISOString().slice(0, 10), seconds: Math.round((Date.now() - t0) / 1000),
  method: 'mean-pooled, normalised e5 vectors; fusion = reciprocal rank fusion of BM25 (searchRAG) and e5 cosine, k = 60, chosen before scoring',
  ids, passages, evalQuestions: questions, results,
}));
console.log('wrote src/data/models/chakra_embeddings.json');
