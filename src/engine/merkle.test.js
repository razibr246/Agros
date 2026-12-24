import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seal, proofFor, checkProof, FIRST_ROOT } from './merkle.js';
import { sha256Hex } from './ledgers.js';

const entries = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, chain: sha256Hex(`e${i}`) }));

test('every entry of every batch size proves itself, and only itself', () => {
  for (let n = 1; n <= 17; n++) {
    const e = entries(n), s = seal(e);
    for (const x of e) {
      const p = proofFor(e, x.seq);
      assert.ok(checkProof(x, p, s), `${x.seq} of ${n}`);
      assert.ok(!checkProof({ ...x, chain: sha256Hex('edited') }, p, s));
      assert.ok(!checkProof({ ...x, seq: x.seq + 1 }, p, s));
    }
  }
});
test('dropping, adding, editing or reordering an entry changes the root; so does the batch before', () => {
  const e = entries(5), r = seal(e).root;
  const others = [e.slice(0, 4), [...e, e[4]], [e[1], e[0], ...e.slice(2)], e.map((x, i) => (i === 2 ? { ...x, chain: sha256Hex('z') } : x))].map((x) => seal(x).root);
  assert.ok(!others.includes(r));
  assert.notEqual(seal(e, sha256Hex('another past')).root, r);
  assert.equal(seal(e).prev, FIRST_ROOT);
  assert.equal(sha256Hex(seal(e).text), r, 'the root is the hash of one plain line');
});
test('nonsense proofs are refused', () => {
  const e = entries(3), s = seal(e);
  assert.ok(!checkProof(e[0], null, s));
  assert.ok(!checkProof(e[0], [{ side: 'l', hash: 'x' }], s));
  assert.equal(proofFor(e, 99), null);
  assert.equal(seal([]), null);
});
