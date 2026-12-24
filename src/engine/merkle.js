// Seals a batch of audit-log entries under one hash, and proves later that one entry was in the batch without showing
// the others. Pure and tested (merkle.test.js); used by the server (api/_anchor.js) and by the page that checks a proof.
//
// Each hash starts with what it is (leaf, node, root), so a node can never be passed off as an entry. The root also
// covers how many entries there were and the root before it, so a dropped entry or a dropped batch shows.
import { sha256Hex } from './ledgers.js';

const HEX = /^[0-9a-f]{64}$/;
export const leafOf = ({ seq, chain }) => sha256Hex(`agros-leaf|${seq}|${chain}`);
const node = (l, r) => sha256Hex(`agros-node|${l}|${r}`);
export const FIRST_ROOT = '0'.repeat(64);
// The text whose SHA-256 is the root. It is also the "file" an OpenTimestamps proof speaks about, so anyone can check
// the proof with the official tool: save this line, with no newline, next to the .ots file.
export const rootText = ({ count, prev = FIRST_ROOT, top }) => `agros-root|${count}|${prev}|${top}`;

// An odd node at the end of a row moves up as it is (never paired with itself, which would let two lists share a root).
function rows(leaves) {
  const out = [leaves];
  while (out.at(-1).length > 1) {
    const row = out.at(-1), next = [];
    for (let i = 0; i < row.length; i += 2) next.push(i + 1 < row.length ? node(row[i], row[i + 1]) : row[i]);
    out.push(next);
  }
  return out;
}

export function seal(entries, prev = FIRST_ROOT) {
  if (!entries.length) return null;
  const top = rows(entries.map(leafOf)).at(-1)[0];
  const text = rootText({ count: entries.length, prev, top });
  return { count: entries.length, prev, top, text, root: sha256Hex(text) };
}

/** The hashes next to an entry's path, from the bottom up: [{ side: 'l'|'r', hash }]. */
export function proofFor(entries, seq) {
  let i = entries.findIndex((e) => e.seq === seq);
  if (i < 0) return null;
  const path = [];
  for (const row of rows(entries.map(leafOf)).slice(0, -1)) {
    const j = i ^ 1;
    if (j < row.length) path.push({ side: j < i ? 'l' : 'r', hash: row[j] });
    i >>= 1;
  }
  return path;
}

export function checkProof(entry, path, { count, prev, root }) {
  if (!Array.isArray(path) || path.length > 40 || !HEX.test(root ?? '')) return false;
  let h = leafOf(entry);
  for (const p of path) {
    if (!HEX.test(p?.hash ?? '')) return false;
    h = p.side === 'l' ? node(p.hash, h) : node(h, p.hash);
  }
  return sha256Hex(rootText({ count, prev, top: h })) === root;
}
