// Chakra's reference library (KrishiGyan). Floors are one below what was measured on 5 Dec 2026 on the 40 held-out
// questions in scripts/build/krishigyan_eval.json (written before the search existed; scored once): BM25 10 first /
// 16 in the top three, e5 18 / 26, counting only the exact entry (or one with the identical answer). Raise them when
// search improves; never lower them to pass, and do not tune on the test split.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLibrary, searchLibrary, libraryContext } from './library.js';
import { unpackVectors, cosineRank } from './semanticSearch.js';
import { givenCitations } from './replyCheck.js';
import { tokenize } from './chakraLLM.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const data = read('../data/knowledge/krishigyan_bn.json');
const vecs = read('../data/knowledge/krishigyan_vectors.json');
const evalSet = read('../../scripts/build/krishigyan_eval.json').questions;
const index = buildLibrary(data);
const FLOOR = { bm25: [9, 15], e5: [17, 25] };

test('the tokenizer keeps Bangla vowel signs (whole words, not fragments) and drops topic-free words', () => {
  assert.deepEqual(tokenize('মাটির উর্বরতা কী? ধানের পাতা হলুদ'), ['মাটির', 'উর্বরতা', 'ধানের', 'পাতা', 'হলুদ']);
  assert.deepEqual(tokenize('মাটির উর্বরতা কী?', { keepStopwords: true }), ['মাটির', 'উর্বরতা', 'কী']);
});

test('the library keeps only grounded entries that passed the quality rule, each with its source', () => {
  assert.equal(data.license, 'CC BY 4.0');
  for (const e of data.entries) {
    assert.notEqual(e.sourceType, 'synthetic', e.id);
    assert.notEqual(e.humanCheck, 'inaccurate', e.id);
    assert.ok(e.source && e.a.replace(/\s+/g, ' ').length >= 80, e.id);
  }
  assert.deepEqual(vecs.ids, data.entries.map((e) => e.id), 'rerun node scripts/build/library_embed.mjs after the fetch');
});

test('library hits are labelled AI reference and can never be cited', () => {
  const ctx = libraryContext(searchLibrary(index, 'আউশ ধান কখন চাষ করা হয়', 3), index.meta);
  assert.equal(ctx.length, 3);
  for (const h of ctx) {
    assert.equal(h.type, 'library');
    assert.match(h.note, /do not cite/);
    assert.equal(h.cite, undefined);
  }
  assert.equal(givenCitations({ rag_context: ctx }).size, 0);
});

const score = (pick) => {
  const ans = new Map(data.entries.map((e) => [e.id, e.a]));
  let h1 = 0, h3 = 0;
  evalSet.forEach((q, i) => {
    if (q.split !== 'test') return;
    const ok = (id) => id === q.expect || ans.get(id) === ans.get(q.expect) || (q.alsoOk ?? []).includes(id);
    const top = pick(q, i);
    h1 += ok(top[0]); h3 += top.slice(0, 3).some(ok);
  });
  return [h1, h3];
};

test(`held-out questions: words alone find the entry first for at least ${FLOOR.bm25[0]} of 40`, () => {
  const [h1, h3] = score((q) => searchLibrary(index, q.q, 3).map((h) => h.id));
  assert.ok(h1 >= FLOOR.bm25[0] && h3 >= FLOOR.bm25[1], `${h1} first, ${h3} top three`);
});

test(`held-out questions: meaning search finds the entry first for at least ${FLOOR.e5[0]} of 40`, () => {
  const P = unpackVectors(vecs.entries), Q = unpackVectors(vecs.evalQuestions);
  const [h1, h3] = score((q, i) => cosineRank(Q[i], P, vecs.ids, 3));
  assert.ok(h1 >= FLOOR.e5[0] && h3 >= FLOOR.e5[1], `${h1} first, ${h3} top three`);
});
