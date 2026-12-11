// Chakra's combined search (BM25 + multilingual-e5-small, reciprocal rank fusion) re-scored from the stored question
// vectors (scripts/build/chakra_embed.mjs), so no model is needed here. Floor = one below what was measured on 4 Dec
// 2026 with the int8 browser model on 65 questions and the 199-passage base: BM25 48 first / 57 top three,
// e5 alone 51 / 60, combined 55 / 63. After the tokenizer fix (5 Dec: Bangla vowel signs kept), combined 58 / 63.
// Raise the floor when search improves; never lower it to pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchRAG } from './chakraLLM.js';
import { packVector, unpackVectors, cosineRank, fuse, hybridHits } from './semanticSearch.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const evalSet = read('../../scripts/build/chakra_retrieval_eval.json');
const kb = read('../data/models/chakra_knowledge_base.json');
const emb = read('../data/models/chakra_embeddings.json');
const FLOOR = { hit1: 57, hit3: 62 };

test('int8 vectors round-trip close to the original', () => {
  const v = Array.from({ length: 384 }, (_, i) => Math.sin(i));
  const n = Math.hypot(...v);
  const u = v.map((x) => x / n);
  const back = unpackVectors([packVector(u)])[0];
  const dot = u.reduce((s, x, i) => s + x * back[i], 0);
  assert.ok(dot > 0.999, `cosine ${dot}`);
});

test('fusion rewards an id both lists rank high', () => {
  assert.deepEqual(fuse([['a', 'b', 'c'], ['b', 'c', 'a']]).slice(0, 1), ['b']);
});

test('the stored vectors belong to this knowledge base and question set', () => {
  assert.deepEqual(emb.ids, kb.rag.chunks.map((c) => c.id), 'rerun node scripts/build/chakra_embed.mjs after npm run train:chakra');
  assert.equal(emb.evalQuestions.length, evalSet.questions.length, 'rerun node scripts/build/chakra_embed.mjs after adding questions');
});

test(`combined search finds the right passage first for at least ${FLOOR.hit1}, in the top three for at least ${FLOOR.hit3}`, () => {
  const P = unpackVectors(emb.passages);
  const Q = unpackVectors(emb.evalQuestions);
  let hit1 = 0, hit3 = 0;
  evalSet.questions.forEach((q, i) => {
    const want = kb.rag.chunks.find((c) => c.title.includes(q.expect)).id;
    const bm = searchRAG(q.q, { topK: 20, threshold: 0 }).map((r) => r.id);
    const top = fuse([bm, cosineRank(Q[i], P, emb.ids, 20)]).slice(0, 3);
    if (top[0] === want) hit1++;
    if (top.includes(want)) hit3++;
  });
  assert.ok(hit1 >= FLOOR.hit1, `hit@1 ${hit1}/${evalSet.questions.length}`);
  assert.ok(hit3 >= FLOOR.hit3, `hit@3 ${hit3}/${evalSet.questions.length}`);
});

test('hybridHits returns searchRAG-shaped hits, including ones only the meaning search found', () => {
  const Q = unpackVectors(emb.evalQuestions);
  const i = evalSet.questions.findIndex((q) => /[ঀ-৿]/.test(q.q));
  const hits = hybridHits(searchRAG(evalSet.questions[i].q, { topK: 20, threshold: 0 }), Q[i], emb, kb.rag.chunks);
  assert.equal(hits.length, 3);
  for (const h of hits) {
    assert.ok(h.id && h.title && (h.en || h.bn), 'passage text kept');
    assert.ok(['both', 'words', 'meaning'].includes(h.found));
  }
});
