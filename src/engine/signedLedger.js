// Signed ledger: a permissioned, tamper-evident chain of blocks for records that must not change quietly (an office's
// decisions on land applications, sealed call notes, Chakra actions an officer approved). Pure, no React; uses the
// Web Crypto API that browsers and Node 18+ both have (globalThis.crypto.subtle).
//
// What it is:
//   - each block holds a list of entries, the SHA-256 Merkle root of those entries, the hash of the block before it,
//     and an ECDSA P-256 signature over its header by a named signer (an office key);
//   - verifyChain() recomputes every Merkle root and header hash, checks each link and each signature, and accepts only
//     signers in the trusted list it is given, so an edit, a removed or reordered block, or a forged block is caught;
//   - proveEntry()/verifyEntryProof() let someone holding one record (a farmer's receipt) check that it is in a signed
//     block using only that block's header and a short Merkle path, without the rest of the ledger.
// What it is not: not a public blockchain, no coin or token, no mining or consensus between strangers. Trust comes from
// the signers' public keys, which the office publishes; whoever holds a signing key can write. Keep private keys out of
// the repo and out of the browser bundle (AGENTS.md: secrets only in .env.local).

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Web Crypto is not available here.');
  return s;
};
const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(String(hex).match(/../g) ?? [], (h) => parseInt(h, 16));

export const GENESIS = '0'.repeat(64);
export const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
export const SIG = { name: 'ECDSA', hash: 'SHA-256' };

/** JSON with sorted keys, so the same record always hashes the same. */
export function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, canonical(v[k])]));
  return v;
}
export const canonicalJson = (v) => JSON.stringify(canonical(v));

export async function sha256Hex(text) {
  return toHex(await subtle().digest('SHA-256', typeof text === 'string' ? enc.encode(text) : text));
}

// Merkle tree with domain separation (leaf = H(0x00 ‖ data), node = H(0x01 ‖ left ‖ right)), so a leaf can never pass
// for an inner node. An odd node is carried up unchanged.
export const leafHash = (entry) => sha256Hex(`\x00${canonicalJson(entry)}`);
const nodeHash = (l, r) => sha256Hex(`\x01${l}${r}`);

export async function merkleRoot(leaves) {
  if (!leaves.length) return GENESIS;
  let level = [...leaves];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? await nodeHash(level[i], level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}

/** The sibling hashes from leaf `index` up to the root: [{ side: 'L'|'R', hash }]. */
export async function merkleProof(leaves, index) {
  if (index < 0 || index >= leaves.length) throw new Error('merkleProof: no such leaf');
  const path = [];
  let level = [...leaves], i = index;
  while (level.length > 1) {
    const sib = i % 2 ? i - 1 : i + 1;
    if (sib < level.length) path.push({ side: i % 2 ? 'L' : 'R', hash: level[sib] });
    const next = [];
    for (let j = 0; j < level.length; j += 2) next.push(j + 1 < level.length ? await nodeHash(level[j], level[j + 1]) : level[j]);
    level = next; i = Math.floor(i / 2);
  }
  return path;
}

export async function verifyMerkleProof(leaf, path, root) {
  let h = leaf;
  for (const p of path ?? []) h = p.side === 'L' ? await nodeHash(p.hash, h) : await nodeHash(h, p.hash);
  return h === root;
}

// ---- keys and signatures ---------------------------------------------------------------------------------------
/** A new signing key pair. The private key stays a CryptoKey (not extractable unless asked); the public one is JWK. */
export async function generateSigner(id, { extractable = false } = {}) {
  const kp = await subtle().generateKey(ALG, extractable, ['sign', 'verify']);
  return { id: String(id), privateKey: kp.privateKey, publicJwk: await subtle().exportKey('jwk', kp.publicKey) };
}
export async function importPublicKey(jwk) {
  return subtle().importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, ALG, false, ['verify']);
}
export async function signHex(privateKey, text) {
  return toHex(await subtle().sign(SIG, privateKey, enc.encode(text)));
}
export async function verifyHex(publicJwk, text, sigHex) {
  try { return await subtle().verify(SIG, await importPublicKey(publicJwk), fromHex(sigHex), enc.encode(text)); } catch { return false; }
}

// ---- blocks ------------------------------------------------------------------------------------------------------
const headerOf = (b) => ({ v: 1, height: b.height, prevHash: b.prevHash, at: b.at, signer: b.signer, merkleRoot: b.merkleRoot, count: b.count });
const headerHash = (b) => sha256Hex(canonicalJson(headerOf(b)));

/** Seal `entries` (plain JSON records) into the next block, signed by `signer` ({ id, privateKey }). Returns the block. */
export async function sealBlock(chain, entries, { signer, at = Date.now() } = {}) {
  if (!signer?.privateKey || !signer?.id) throw new Error('sealBlock: a signer { id, privateKey } is needed');
  if (!Array.isArray(entries) || !entries.length) throw new Error('sealBlock: nothing to seal');
  const prev = chain[chain.length - 1];
  const leaves = await Promise.all(entries.map(leafHash));
  const block = { height: chain.length, prevHash: prev?.hash ?? GENESIS, at, signer: signer.id, merkleRoot: await merkleRoot(leaves), count: entries.length, entries: entries.map(canonical) };
  block.hash = await headerHash(block);
  block.sig = await signHex(signer.privateKey, block.hash);
  return block;
}

/**
 * Check every block: height and link to the one before, Merkle root of its entries, header hash, signature, and that
 * the signer is trusted (`trusted`: { [signerId]: publicJwk }). Returns { ok, blocks, entries, brokenAt?, reason? }.
 */
export async function verifyChain(chain, trusted) {
  let prevHash = GENESIS, entries = 0;
  for (let i = 0; i < chain.length; i++) {
    const b = chain[i];
    const fail = (reason) => ({ ok: false, blocks: chain.length, entries, brokenAt: i, reason });
    if (b.height !== i) return fail('height out of order');
    if (b.prevHash !== prevHash) return fail('does not link to the block before');
    if (!Array.isArray(b.entries) || b.entries.length !== b.count) return fail('entry count changed');
    if (await merkleRoot(await Promise.all(b.entries.map(leafHash))) !== b.merkleRoot) return fail('an entry was changed');
    if (await headerHash(b) !== b.hash) return fail('the header was changed');
    const key = trusted?.[b.signer];
    if (!key) return fail(`signer "${b.signer}" is not trusted`);
    if (!(await verifyHex(key, b.hash, b.sig))) return fail('signature does not match');
    prevHash = b.hash; entries += b.count;
  }
  return { ok: true, blocks: chain.length, entries };
}

/** A receipt for one entry: the entry, its block's header and signature, and the Merkle path. */
export async function proveEntry(chain, height, index) {
  const b = chain[height];
  if (!b) throw new Error('proveEntry: no such block');
  const leaves = await Promise.all(b.entries.map(leafHash));
  return { entry: b.entries[index], header: { ...headerOf(b), hash: b.hash, sig: b.sig }, path: await merkleProof(leaves, index) };
}

/** Check a receipt alone: the entry is under the block's Merkle root, the header hashes right, and a trusted key signed it. */
export async function verifyEntryProof(receipt, trusted) {
  const { entry, header, path } = receipt ?? {};
  if (!header) return { ok: false, reason: 'no header' };
  if (await sha256Hex(canonicalJson(headerOf(header))) !== header.hash) return { ok: false, reason: 'the header was changed' };
  const key = trusted?.[header.signer];
  if (!key) return { ok: false, reason: `signer "${header.signer}" is not trusted` };
  if (!(await verifyHex(key, header.hash, header.sig))) return { ok: false, reason: 'signature does not match' };
  if (!(await verifyMerkleProof(await leafHash(entry), path, header.merkleRoot))) return { ok: false, reason: 'the entry is not in this block' };
  return { ok: true, height: header.height, signer: header.signer };
}
