// Meaning-based search for the Chakra agent (pure; no model here). The passage vectors are made offline by
// scripts/build/chakra_embed.mjs with multilingual-e5-small; the browser embeds only the question, with the same int8
// model, after the person chooses to download it (about 118 MB). Until then, and offline, BM25 (searchRAG) answers alone.
//   packVector / unpackVectors  int8 storage of unit vectors
//   cosineRank(q, P, ids, k)    passage ids by cosine similarity
//   fuse(lists, k)              reciprocal rank fusion of ranked id lists
export const MODEL_ID = 'Xenova/multilingual-e5-small';
export const DTYPE = 'int8';
export const RRF_K = 60;
// BM25 slightly outweighs e5 in hybrid fusion: exact Bangla crop/pest tokens outperform multilingual-e5-small
// on domain terms (59/65 vs 47/65 hit@1 on the 371-chunk KB), while e5 rescues paraphrased queries (65/65 top 3).
export const RRF_WEIGHTS = [1.25, 1];

import { buildContextualChunk } from './contextualRag.js';

/** The text a passage is embedded from (e5 expects the "passage: " prefix + Contextual RAG header). */
export function passageText(c) {
  const ctx = buildContextualChunk(c);
  return `passage: ${ctx.contextualText}`;
}

/** Unit vector -> base64 of [float32 scale][int8 x dims]. */
export function packVector(v) {
  const scale = Math.max(...v.map(Math.abs)) / 127 || 1;
  const buf = new ArrayBuffer(4 + v.length);
  new DataView(buf).setFloat32(0, scale, true);
  const q = new Int8Array(buf, 4);
  v.forEach((x, i) => { q[i] = Math.round(x / scale); });
  return toBase64(new Uint8Array(buf));
}

export function unpackVectors(list) {
  return list.map((s) => {
    const bytes = fromBase64(s);
    const scale = new DataView(bytes.buffer, bytes.byteOffset, 4).getFloat32(0, true);
    const q = new Int8Array(bytes.buffer, bytes.byteOffset + 4, bytes.length - 4);
    const v = Float32Array.from(q, (x) => x * scale);
    const norm = Math.hypot(...v) || 1;
    return v.map((x) => x / norm);
  });
}

export function cosineRank(q, P, ids, k = 20) {
  const s = P.map((p, i) => {
    let d = 0;
    for (let j = 0; j < p.length; j++) d += p[j] * q[j];
    return [ids[i], d];
  });
  return s.sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => id);
}

/** Reciprocal rank fusion: each list adds weight / (k + rank); ties keep the first list's order. */
export function fuse(lists, k = RRF_K, weights = lists.length === 2 ? RRF_WEIGHTS : null) {
  const score = new Map();
  lists.forEach((list, idx) => {
    const w = weights?.[idx] ?? 1;
    list.forEach((id, r) => score.set(id, (score.get(id) ?? 0) + w / (k + r + 1)));
  });
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

function toBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}

function fromBase64(s) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

/**
 * The agent's passages when the question has been embedded: BM25 hits and e5 neighbours fused, shaped like searchRAG
 * results. bmHits = searchRAG(text, { topK: 20, threshold: 0 }); qVec = the question's unit vector; emb = the parsed
 * chakra_embeddings.json; chunks = the knowledge base's rag.chunks. Each hit keeps how it was found.
 */
export function hybridHits(bmHits, qVec, emb, chunks, k = 3) {
  const P = emb._P ?? (emb._P = unpackVectors(emb.passages));
  const sem = cosineRank(qVec, P, emb.ids, 20);
  const byId = new Map(chunks.map((c) => [c.id, c]));
  const bmById = new Map(bmHits.map((h) => [h.id, h]));
  return fuse([bmHits.map((h) => h.id), sem]).slice(0, k).map((id) => {
    if (bmById.has(id)) return { ...bmById.get(id), found: sem.includes(id) ? 'both' : 'words' };
    const c = byId.get(id);
    return { id, type: c.type || c.cat, title: c.title, bn: c.bn, en: c.en, tags: c.tags, metadata: c.metadata || c.meta, score: null, matchedTokens: [], found: 'meaning' };
  });
}
