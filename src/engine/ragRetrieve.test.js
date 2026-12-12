// The retrieval steps of engine/ragRetrieve.js on their own: word endings mapped onto the index's words, names in the
// other script, crop agreement, and the corrective-retrieval grade. Whole-pipeline numbers: chakraRetrieval.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toVocab, aliasMap, rewriteQuery, cropsIn, cropFit, rerank, gradeRetrieval } from './ragRetrieve.js';

const vocab = { মসুর: 2, সরিষা: 2, ধামরাই: 3, dhamrai: 3, test: 2, variety: 2, lentil: 2 };

test('a word ending is stripped only when the stripped word is in the index', () => {
  assert.equal(toVocab('মসুরের', vocab), 'মসুর');
  assert.equal(toVocab('সরিষার', vocab), 'সরিষা');
  assert.equal(toVocab('ধামরাইয়ে', vocab), 'ধামরাই');
  assert.equal(toVocab('ধামরাইয়ে', vocab), 'ধামরাই'); // য় written as য + nukta
  assert.equal(toVocab('tested', vocab), 'test');
  assert.equal(toVocab('varieties', vocab), 'variety');
  assert.equal(toVocab('testing', {}), null);
  assert.equal(toVocab('আমার', vocab), null); // nothing indexed: left alone, never guessed
});

test('names come in the other script at a lower weight, and every word keeps the question word it came from', () => {
  const aliases = aliasMap({ dhamrai: { bn: 'ধামরাই', en: 'Dhamrai' } });
  const terms = rewriteQuery(['ধামরাইয়ে', 'মসুরের'], vocab, aliases, { aliasWeight: 0.6 });
  assert.deepEqual(terms.find((x) => x.t === 'ধামরাই'), { t: 'ধামরাই', w: 0.9, src: 0 });
  assert.deepEqual(terms.find((x) => x.t === 'dhamrai'), { t: 'dhamrai', w: 0.6, src: 0 });
  assert.deepEqual(terms.find((x) => x.t === 'মসুর'), { t: 'মসুর', w: 0.9, src: 1 });
  assert.equal(terms.length, 3);
});

test('crop agreement: a named rice season does not fit another season, a generic rice word fits any', () => {
  assert.deepEqual([...cropsIn(['মসুরের', 'পাতায়'])], ['lentil']);
  assert.equal(cropFit(new Set(['aman']), new Set(['boro'])), 0);
  assert.equal(cropFit(new Set(['rice']), new Set(['boro'])), 1);
  assert.equal(cropFit(new Set(['wheat']), new Set(['mustard'])), 0);
  assert.equal(cropFit(new Set(), new Set(['mustard'])), 1);
  const out = rerank([{ title: 'Rats on Transplanted Aman rice', score: 10, coverage: 1 }, { title: 'Rats on Wheat', score: 9, coverage: 1 }], cropsIn(['wheat', 'rats']));
  assert.equal(out[0].title, 'Rats on Wheat');
});

test('the corrective grade: weak or off-topic is not_found, a near tie is ambiguous', () => {
  assert.equal(gradeRetrieval([]), 'not_found');
  assert.equal(gradeRetrieval([{ score: 5, infoCoverage: 0.9 }]), 'not_found');
  assert.equal(gradeRetrieval([{ score: 12, infoCoverage: 0.1 }]), 'not_found');
  assert.equal(gradeRetrieval([{ score: 12, infoCoverage: 0.6 }, { score: 11.5, infoCoverage: 0.6 }]), 'ambiguous');
  assert.equal(gradeRetrieval([{ score: 12, infoCoverage: 0.6 }, { score: 6, infoCoverage: 0.3 }]), 'confident');
});

test('evidence below the top passage grades ambiguous, not not_found', () => {
  const weakTop = { score: 14.8, infoCoverage: 0.16 };
  const answer = { score: 14.2, infoCoverage: 0.51 };
  assert.equal(gradeRetrieval([weakTop, answer]), 'ambiguous');
  assert.equal(gradeRetrieval([weakTop, { score: 14, infoCoverage: 0.1 }]), 'not_found');
});
