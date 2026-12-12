// The Chakra agent finds the right knowledge-base passage for hand-written farmer questions
// (scripts/build/chakra_retrieval_eval.json). The counts below are a floor measured on the BM25 retriever: a rebuild of
// the knowledge base (npm run train:chakra) or a change to searchRAG that finds fewer fails here. When a better
// retriever passes more, raise the floor; when a question fails, add more questions rather than tuning to this list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchRAG, correctiveSearch } from './chakraLLM.js';

const evalSet = JSON.parse(readFileSync(new URL('../../scripts/build/chakra_retrieval_eval.json', import.meta.url)));
const kb = JSON.parse(readFileSync(new URL('../data/models/chakra_knowledge_base.json', import.meta.url)));
// Floor = one below the count measured on 43 questions with the 149-passage base of 27 Nov 2026 (34 first, 38 in the
// top three). The 175-passage base (harvest records added) scores 33 first: "winter tomato, how much fertiliser" now
// ranks the two-week plan above the tomato guide. Raise the floor when retrieval improves; never lower it to pass.
// 3 Dec 2026, 60 questions (17 added, 12 of them for the cited passages of src/data/knowledge/) on the 194-passage
// base: 45 first, 53 in the top three; the first 43 still score 33 and 38. Misses kept, not tuned away: Bangla
// questions on arsenic and on rats under AWD, and the Boro AWD and methane questions land second or third.
// 4 Dec 2026, 65 questions (5 added for the research-paper passages: Ray 2015, Shamsudduha 2009, Islam 2016) on the
// 199-passage base: 48 first, 57 in the top three. "How much of crop yield swing is weather" lands on the harvest-model
// passage first; kept as a miss.
// 11 Dec 2026, same 65 questions and 199-passage base: BM25 alone 57 first, 62 in the top three (MRR 0.916); with the
// title-match fix (a title's words without brackets) and query rewriting (engine/ragRetrieve.js: word endings stripped
// to the index's own words, crop and upazila names in the other script) 60 first, 63 in the top three (MRR 0.947).
// The feature reranker was measured and left off: tuned on this set it reached MRR 0.954 but put fewer in the top
// three (62), and on the held-out set below it lost two from the top three.
const FLOOR = { hit1: 59, hit3: 62 };
// Held-out set, written before the rewriting was built and never tuned on: BM25 alone 28 first, 29 in the top three
// (MRR 0.827); with rewriting 28 and 33 (MRR 0.869).
const heldout = JSON.parse(readFileSync(new URL('../../scripts/build/chakra_retrieval_heldout.json', import.meta.url)));
const HELDOUT_FLOOR = { hit1: 27, hit3: 32 };

test('every retrieval question names exactly one passage', () => {
  for (const q of evalSet.questions) {
    const n = kb.rag.chunks.filter((c) => c.title.includes(q.expect)).length;
    assert.equal(n, 1, `${q.expect}: ${n} passages`);
  }
});

function hits(questions, opts = {}) {
  let hit1 = 0, hit3 = 0;
  for (const q of questions) {
    const r = searchRAG(q.q, { topK: 3, ...opts });
    const titles = (r.results ?? r).map((c) => (c.chunk ?? c).title);
    if (titles[0]?.includes(q.expect)) hit1++;
    if (titles.some((t) => t?.includes(q.expect))) hit3++;
  }
  return { hit1, hit3 };
}

test(`retrieval finds the right passage first for at least ${FLOOR.hit1}, in the top three for at least ${FLOOR.hit3}`, () => {
  const { hit1, hit3 } = hits(evalSet.questions);
  assert.ok(hit1 >= FLOOR.hit1, `hit@1 ${hit1}/${evalSet.questions.length}`);
  assert.ok(hit3 >= FLOOR.hit3, `hit@3 ${hit3}/${evalSet.questions.length}`);
});

test('every held-out question names exactly one passage', () => {
  for (const q of heldout.questions) {
    const n = kb.rag.chunks.filter((c) => c.title.includes(q.expect)).length;
    assert.equal(n, 1, `${q.expect}: ${n} passages`);
  }
});

test(`held-out questions: at least ${HELDOUT_FLOOR.hit1} first and ${HELDOUT_FLOOR.hit3} in the top three`, () => {
  const { hit1, hit3 } = hits(heldout.questions);
  assert.ok(hit1 >= HELDOUT_FLOOR.hit1, `hit@1 ${hit1}/${heldout.questions.length}`);
  assert.ok(hit3 >= HELDOUT_FLOOR.hit3, `hit@3 ${hit3}/${heldout.questions.length}`);
});

test('query rewriting finds at least as many as plain BM25 on both sets', () => {
  for (const set of [evalSet.questions, heldout.questions]) {
    const on = hits(set), off = hits(set, { rewrite: false });
    assert.ok(on.hit1 >= off.hit1 && on.hit3 >= off.hit3, JSON.stringify({ on, off }));
  }
});

test('corrective retrieval grades no answerable main-set question not_found, and keeps the passages it grades', () => {
  for (const q of evalSet.questions) assert.notEqual(correctiveSearch(q.q, { topK: 3 }).grade, 'not_found', q.q);
  const off = correctiveSearch('what is the capital of France', { topK: 3 });
  assert.equal(off.grade, 'not_found');
  assert.equal(off.retried, true);
  assert.ok(off.results.length > 0); // passed on with the grade, never dropped
});
