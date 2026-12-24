import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readOts, writeOts, readTimestamp, merge, attestations, bitcoinClaims, toHex, fromHex, sha256, CALENDARS } from './ots.js';

// examples/different-blockchains.txt.ots from github.com/opentimestamps/opentimestamps-client.
const EXAMPLE = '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';
const bytes = (b64) => Uint8Array.from(Buffer.from(b64, 'base64'));

test('the project’s own example leads to the real Merkle root of Bitcoin block 455605', () => {
  const o = readOts(bytes(EXAMPLE));
  // merkle_root of block 455605 as blockstream.info prints it (checked 24 Dec 2026)
  assert.deepEqual(bitcoinClaims(o.root), [{ height: 455605, merkleRoot: '2a19192cf00fb1baeea516b69b3a62195849589b4caafeb6ad6ebba58b9ae69a' }]);
});
test('writing a proof back gives the same bytes', () => {
  assert.equal(Buffer.from(writeOts(readOts(bytes(EXAMPLE)))).toString('base64'), EXAMPLE);
});
test('one changed byte in the path no longer leads to the block', () => {
  const b = bytes(EXAMPLE); b[60] ^= 1;
  let claims = []; try { claims = bitcoinClaims(readOts(b).root); } catch { /* unreadable is fine too */ }
  assert.ok(!claims.some((c) => c.merkleRoot === '2a19192cf00fb1baeea516b69b3a62195849589b4caafeb6ad6ebba58b9ae69a'));
});
test('damaged or foreign files are refused, never half read', () => {
  const b = bytes(EXAMPLE);
  assert.throws(() => readOts(b.slice(0, 60)));
  assert.throws(() => readOts(Uint8Array.from([...b, 0])));
  assert.throws(() => readOts(new TextEncoder().encode('not a proof at all, only some text here')));
});
test('two calendars’ answers join into one proof, and joining twice adds nothing', () => {
  const digest = sha256(new TextEncoder().encode('x'));
  const pending = (uri, salt) => { // append salt, sha256, pending attestation at uri
    const u = new TextEncoder().encode(uri);
    return readTimestamp(Uint8Array.from([0xf0, 1, salt, 0x08, 0x00, ...fromHex('83dfe30d2ef90c8e'), u.length + 1, u.length, ...u]), digest);
  };
  const root = merge(pending(CALENDARS[0], 1), pending(CALENDARS[1], 2));
  merge(root, pending(CALENDARS[1], 2));
  const back = readOts(writeOts({ digest, root }));
  assert.deepEqual(attestations(back.root).map((a) => a.uri), CALENDARS.slice(0, 2));
  assert.deepEqual(bitcoinClaims(back.root), [], 'waiting is not the same as proven');
});
