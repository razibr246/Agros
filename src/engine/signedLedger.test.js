import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSigner, sealBlock, verifyChain, proveEntry, verifyEntryProof, merkleRoot, merkleProof, verifyMerkleProof, leafHash, sha256Hex } from './signedLedger.js';

const recs = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ kind: 'land-decision', id: `LA-${from + i}`, status: 'confirmed', by: 'officer-demo' }));
const clone = (x) => JSON.parse(JSON.stringify(x));

async function setup() {
  const office = await generateSigner('upazila-office-demo');
  const chain = [];
  chain.push(await sealBlock(chain, recs(3), { signer: office, at: 1 }));
  chain.push(await sealBlock(chain, recs(5, 3), { signer: office, at: 2 }));
  chain.push(await sealBlock(chain, recs(1, 8), { signer: office, at: 3 }));
  return { office, chain, trusted: { [office.id]: office.publicJwk } };
}

test('sha256 matches the known test vector', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('a sealed chain verifies', async () => {
  const { chain, trusted } = await setup();
  assert.deepEqual(await verifyChain(chain, trusted), { ok: true, blocks: 3, entries: 9 });
});

test('changing an entry, a header, the order, or removing a block is caught', async () => {
  const { chain, trusted } = await setup();
  const a = clone(chain); a[1].entries[2].status = 'rejected';
  assert.equal((await verifyChain(a, trusted)).reason, 'an entry was changed');
  const b = clone(chain); b[0].at = 99;
  assert.equal((await verifyChain(b, trusted)).reason, 'the header was changed');
  const c = clone(chain); [c[0], c[1]] = [c[1], c[0]];
  assert.equal((await verifyChain(c, trusted)).ok, false);
  const d = clone(chain); d.splice(1, 1);
  assert.equal((await verifyChain(d, trusted)).reason, 'height out of order');
});

test('a block re-signed by an untrusted key, or with a forged signature, is refused', async () => {
  const { chain, trusted } = await setup();
  const intruder = await generateSigner('intruder');
  const forged = clone(chain.slice(0, 2));
  forged.push(await sealBlock(forged, recs(1, 50), { signer: intruder, at: 4 }));
  assert.match((await verifyChain(forged, trusted)).reason, /not trusted/);
  const imposter = clone(chain.slice(0, 2));
  const blk = await sealBlock(imposter, recs(1, 60), { signer: { ...intruder, id: 'upazila-office-demo' }, at: 4 });
  imposter.push(blk);
  assert.equal((await verifyChain(imposter, trusted)).reason, 'signature does not match');
});

test('a receipt proves one entry with only its block header, and fails when the entry is altered', async () => {
  const { chain, trusted } = await setup();
  const r = await proveEntry(chain, 1, 3);
  assert.equal(r.entry.id, 'LA-6');
  assert.deepEqual(await verifyEntryProof(clone(r), trusted), { ok: true, height: 1, signer: 'upazila-office-demo' });
  const bad = clone(r); bad.entry.status = 'rejected';
  assert.equal((await verifyEntryProof(bad, trusted)).reason, 'the entry is not in this block');
  assert.match((await verifyEntryProof(clone(r), {})).reason, /not trusted/);
});

test('Merkle proofs hold for every leaf of odd and even trees', async () => {
  for (const n of [1, 2, 3, 7, 8]) {
    const leaves = await Promise.all(recs(n).map(leafHash));
    const root = await merkleRoot(leaves);
    for (let i = 0; i < n; i++) assert.ok(await verifyMerkleProof(leaves[i], await merkleProof(leaves, i), root), `n=${n} i=${i}`);
  }
});
