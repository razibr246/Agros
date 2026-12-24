// Reads and writes OpenTimestamps proofs (.ots): a chain of small steps from a file's SHA-256 to the Merkle root of a
// Bitcoin block. With it Agros can show that its audit log existed, unchanged, before that block was made. No wallet,
// no coin and no fee: free public calendar servers put one hash for everybody into a Bitcoin transaction. Only a hash
// ever leaves the server. Pure and tested (ots.test.js) against the OpenTimestamps project's own example file.
// Format: https://github.com/opentimestamps/python-opentimestamps (core/serialize.py, op.py, notary.py)
import { sha256Hex } from './ledgers.js';

const MAGIC = Uint8Array.from([0x00, ...new TextEncoder().encode('OpenTimestamps'), 0x00, 0x00, ...new TextEncoder().encode('Proof'), 0x00, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94]);
const SHA256 = 0x08, SHA1 = 0x02, RIPEMD = 0x03, KECCAK = 0x67, APPEND = 0xf0, PREPEND = 0xf1, REVERSE = 0xf2, HEXLIFY = 0xf3;
const PENDING = '83dfe30d2ef90c8e', BITCOIN = '0588960d73d71901';
const MAX = { file: 200_000, arg: 4096, payload: 8192, depth: 256, nodes: 4000 };

// Only these calendars are ever contacted, whatever address a proof carries.
export const CALENDARS = ['https://alice.btc.calendar.opentimestamps.org', 'https://bob.btc.calendar.opentimestamps.org', 'https://finney.calendar.eternitywall.com'];

export const toHex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (h) => Uint8Array.from(String(h).match(/../g) ?? [], (x) => parseInt(x, 16));
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
export const sha256 = (b) => fromHex(sha256Hex(b));

class Reader {
  constructor(b) { this.b = b; this.i = 0; this.nodes = 0; }
  take(n) { if (n < 0 || this.i + n > this.b.length) throw new Error('ots: ends too early'); return this.b.slice(this.i, this.i += n); }
  byte() { return this.take(1)[0]; }
  uint() { let v = 0, m = 1; for (let k = 0; k < 7; k++) { const x = this.byte(); v += (x & 0x7f) * m; if (!(x & 0x80)) return v; m *= 128; } throw new Error('ots: number too large'); }
  bytes(max) { const n = this.uint(); if (n > max) throw new Error('ots: field too long'); return this.take(n); }
}
const uint = (n) => { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 0x80; out.push(b); } while (n); return Uint8Array.from(out); };
const varbytes = (b) => concat(uint(b.length), b);

function apply(op, arg, msg) {
  if (!msg) return null;
  switch (op) {
    case SHA256: return sha256(msg);
    case APPEND: return concat(msg, arg);
    case PREPEND: return concat(arg, msg);
    case REVERSE: return msg.slice().reverse();
    case HEXLIFY: return new TextEncoder().encode(toHex(msg));
    default: return null; // SHA-1, RIPEMD-160 and Keccak steps are kept but not followed
  }
}

// A node: { msg, atts: [{ kind, uri?, height?, tag, payload }], ops: [{ op, arg, next }] }
function readNode(r, msg, depth) {
  if (depth > MAX.depth || ++r.nodes > MAX.nodes) throw new Error('ots: too deep');
  const n = { msg, atts: [], ops: [] };
  const item = (tag) => {
    if (tag === 0x00) {
      const id = toHex(r.take(8)), payload = r.bytes(MAX.payload), a = { tag: id, payload, kind: 'other' };
      if (id === PENDING) { a.kind = 'pending'; a.uri = new TextDecoder().decode(new Reader(payload).bytes(1000)); }
      if (id === BITCOIN) { a.kind = 'bitcoin'; a.height = new Reader(payload).uint(); }
      n.atts.push(a);
    } else if ([SHA256, SHA1, RIPEMD, KECCAK, APPEND, PREPEND, REVERSE, HEXLIFY].includes(tag)) {
      const arg = tag === APPEND || tag === PREPEND ? r.bytes(MAX.arg) : null;
      n.ops.push({ op: tag, arg, next: readNode(r, apply(tag, arg, msg), depth + 1) });
    } else throw new Error('ots: unknown step');
  };
  let tag = r.byte();
  while (tag === 0xff) { item(r.byte()); tag = r.byte(); }
  item(tag);
  return n;
}
function writeNode(n) {
  const parts = [
    ...n.atts.map((a) => concat(Uint8Array.of(0x00), fromHex(a.tag), varbytes(a.payload))),
    ...n.ops.map((o) => concat(Uint8Array.of(o.op), o.arg ? varbytes(o.arg) : new Uint8Array(0), writeNode(o.next))),
  ];
  if (!parts.length) throw new Error('ots: empty step');
  return concat(...parts.flatMap((p, i) => (i < parts.length - 1 ? [Uint8Array.of(0xff), p] : [p])));
}

/** A calendar's answer about `msg` (bytes): the steps only, with no file header. */
export function readTimestamp(bytes, msg) {
  if (bytes.length > MAX.file) throw new Error('ots: too large');
  const r = new Reader(bytes), n = readNode(r, msg, 0);
  if (r.i !== bytes.length) throw new Error('ots: extra bytes');
  return n;
}
export function readOts(bytes) {
  if (bytes.length > MAX.file) throw new Error('ots: too large');
  const r = new Reader(bytes);
  if (toHex(r.take(MAGIC.length)) !== toHex(MAGIC) || r.uint() !== 1 || r.byte() !== SHA256) throw new Error('ots: not a SHA-256 OpenTimestamps file');
  const digest = r.take(32), root = readNode(r, digest, 0);
  if (r.i !== bytes.length) throw new Error('ots: extra bytes');
  return { digest, root };
}
export const writeOts = ({ digest, root }) => concat(MAGIC, uint(1), Uint8Array.of(SHA256), digest, writeNode(root));

/** Adds everything `b` knows to `a`; both must speak about the same message. */
export function merge(a, b) {
  if (toHex(a.msg ?? []) !== toHex(b.msg ?? [])) throw new Error('ots: different messages');
  for (const x of b.atts) if (!a.atts.some((y) => y.tag === x.tag && toHex(y.payload) === toHex(x.payload))) a.atts.push(x);
  for (const o of b.ops) {
    const same = a.ops.find((p) => p.op === o.op && toHex(p.arg ?? []) === toHex(o.arg ?? []));
    if (same) merge(same.next, o.next); else a.ops.push(o);
  }
  return a;
}
export function attestations(node, out = []) {
  for (const a of node.atts) out.push({ ...a, msg: node.msg, node });
  for (const o of node.ops) attestations(o.next, out);
  return out;
}
/** The Bitcoin blocks a proof names, each with the Merkle root the block must have (as block explorers print it). */
export const bitcoinClaims = (node) => attestations(node).filter((a) => a.kind === 'bitcoin' && a.msg?.length === 32).map((a) => ({ height: a.height, merkleRoot: toHex(a.msg.slice().reverse()) }));
