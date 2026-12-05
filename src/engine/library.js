// Chakra's reference library (pure): BM25 search over the KrishiGyan Bangla Q&A (src/data/knowledge/krishigyan_bn.json,
// scripts/fetch/krishigyan.mjs). Those answers were drafted by an AI model from named Bangladeshi sources and reviewed
// (a 200-entry human check found 96.5% accurate), so a hit is reference text tagged AI: it is never a cited passage
// (it carries no `cite`, so replyCheck's C1 rule strips any [cite:] to it) and the agent is told so.
// The file is about 4.6 MB, so the app loads it only when Chakra is used (components/chakra/library.js).
//   buildLibrary(data)            -> index (built once in the browser, about 3,000 entries)
//   searchLibrary(index, q, k)    -> [{ id, q, a, source, score }]
//   libraryContext(hits)          -> rag_context items for api/agent.js
import { tokenize, normalizeQuery } from './chakraLLM.js';

export const K1 = 1.2;
export const B = 0.75;
export const Q_WEIGHT = 2;   // the entry's own question counts twice: people ask in question form
// KrishiGyan's stored questions are phrased like a person's ("…কী?", "…কেন?"), so question words help matching here:
// the library keeps them (held-out keyword search found 10 first without the stopword filter, 8 with it).
const toks = (t) => tokenize(t, { keepStopwords: true });

export function buildLibrary(data) {
  const docs = data.entries;
  const postings = new Map();
  const lengths = new Float32Array(docs.length);
  docs.forEach((e, i) => {
    const words = [...Array(Q_WEIGHT).fill(toks(e.q)).flat(), ...toks(e.a)];
    lengths[i] = words.length;
    const tf = new Map();
    for (const t of words) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const [t, n] of tf) {
      if (!postings.has(t)) postings.set(t, []);
      postings.get(t).push([i, n]);
    }
  });
  const N = docs.length;
  const idf = new Map([...postings].map(([t, p]) => [t, Math.log(1 + (N - p.length + 0.5) / (p.length + 0.5))]));
  const avgdl = lengths.reduce((s, x) => s + x, 0) / N;
  return { docs, postings, idf, lengths, avgdl, meta: { dataset: data.dataset, license: data.license, attribution: data.attribution } };
}

export function searchLibrary(index, query, k = 3) {
  const q = [...new Set(toks(normalizeQuery(query)))];
  const score = new Map();
  for (const t of q) {
    const p = index.postings.get(t);
    if (!p) continue;
    const idf = index.idf.get(t);
    for (const [i, tf] of p) {
      const s = idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + B * index.lengths[i] / index.avgdl));
      score.set(i, (score.get(i) ?? 0) + s);
    }
  }
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, k).map(([i, s]) => {
    const e = index.docs[i];
    return { id: e.id, q: e.q, a: e.a, source: e.source, score: Math.round(s * 100) / 100 };
  });
}

/** What the agent is sent: reference text, labelled as AI-written and not citable. */
export function libraryContext(hits, meta = {}) {
  return hits.map((h) => ({
    id: h.id, type: 'library', title: h.q, bn: h.a, found: 'library',
    note: `Reference from ${meta.attribution ?? 'KrishiGyan'}: AI-drafted from "${h.source}", human-checked sample 96.5% accurate. Use as background only; do not cite.`,
  }));
}
