// Retrieval steps around the Chakra knowledge base's BM25 index (pure: the index and name lists are passed in; no
// model, nothing fetched). searchRAG in chakraLLM.js uses them in this order:
//   1. rewriteQuery   a question's words mapped onto the index's own words: Bangla and English word endings stripped
//                     only when the stripped word is in the index ("মসুরের" -> "মসুর", "tested" -> "test"), and crop
//                     and upazila names added in the other script ("ধামরাই" -> "dhamrai"), at a lower weight.
//   2. BM25 over those weighted words (chakraLLM.js).
//   3. rerank         the top candidates re-ordered by two things the score cannot see: whether the passage is about
//                     the crop the question names, and how many of the question's words it covers.
//   4. gradeRetrieval corrective retrieval (CRAG): "confident", "ambiguous" or "not_found"; on not_found the caller
//                     searches again with the rewritten words at full weight, and if that still finds nothing it says
//                     the knowledge base has no passage for it instead of answering from an unrelated one.
// Measured on scripts/build/chakra_retrieval_eval.json and the held-out set written before these steps
// (chakra_retrieval_heldout.json); numbers in src/engine/chakraRetrieval.test.js.

// Bangla case and plural endings, longest first; য় is written both precomposed (U+09DF) and as য + nukta.
const BN_SUFFIXES = ['গুলোর', 'গুলো', 'দেরকে', 'দের', 'য়ের', 'য়ে', 'য়', 'েরা', 'ের', 'তে', 'কে', 'টি', 'টা', 'রা', 'র', 'ে']
  .flatMap((s) => [s, s.replace(/য়/g, 'য়')])
  .filter((s, i, a) => a.indexOf(s) === i)
  .sort((a, b) => b.length - a.length);
const EN_SUFFIXES = [['ies', 'y'], ['ing', ''], ['ed', ''], ['es', ''], ['s', '']];

/** The index's own form of a question word, or null when neither it nor a stripped form is indexed. */
export function toVocab(token, vocab) {
  if (vocab[token] != null) return token;
  if (/^[a-z]+$/.test(token)) {
    for (const [s, r] of EN_SUFFIXES) {
      if (token.endsWith(s) && token.length - s.length >= 3) {
        const t = token.slice(0, -s.length) + r;
        if (vocab[t] != null) return t;
      }
    }
    return null;
  }
  for (const s of BN_SUFFIXES) {
    if (token.endsWith(s) && token.length - s.length >= 2) {
      const t = token.slice(0, -s.length);
      if (vocab[t] != null) return t;
    }
  }
  return null;
}

/** Alias groups from name lists: { key: { bn, en } } -> word -> other words naming the same thing. */
export function aliasMap(...nameLists) {
  const out = new Map();
  for (const list of nameLists) {
    for (const n of Object.values(list ?? {})) {
      const words = [n.bn, n.en].filter(Boolean).flatMap((s) => String(s).toLowerCase().split(/\s+/)).filter((w) => w.length >= 2);
      for (const w of words) out.set(w, [...new Set([...(out.get(w) ?? []), ...words.filter((x) => x !== w)])]);
    }
  }
  return out;
}

/**
 * The words to score, each with a weight and the question word it came from:
 * [{ t, w, src }]. Indexed question words weigh 1, a stripped form 0.9, a name in the other script `aliasWeight`.
 */
export function rewriteQuery(tokens, vocab, aliases = new Map(), { aliasWeight = 0.6 } = {}) {
  const out = new Map();
  const add = (t, w, src) => { if (t && vocab[t] != null && (out.get(t)?.w ?? 0) < w) out.set(t, { t, w, src }); };
  tokens.forEach((tok, src) => {
    const v = toVocab(tok, vocab);
    if (v) add(v, v === tok ? 1 : 0.9, src);
    for (const a of aliases.get(v ?? tok) ?? aliases.get(tok) ?? []) add(toVocab(a, vocab) ?? a, aliasWeight, src);
  });
  return [...out.values()];
}

// Crops a question or a passage is about. A generic rice word fits any rice season; a named season does not fit
// another season's passage.
const CROP_KEYS = {
  tomato: ['টমেটো', 'tomato'], mustard: ['সরিষা', 'সরষে', 'mustard'], wheat: ['গম', 'wheat'], lentil: ['মসুর', 'lentil'],
  potato: ['আলু', 'potato'], maize: ['ভুট্টা', 'maize'], jute: ['পাট', 'jute'],
  boro: ['বোরো', 'boro'], aman: ['আমন', 'aman'], aus: ['আউশ', 'aus'], rice: ['ধান', 'rice', 'paddy'],
};
const RICE = new Set(['boro', 'aman', 'aus', 'rice']);

/** Crop keys named by these words (a word naming a crop starts with one of its names: "মসুরের", "tomatoes"). */
export function cropsIn(words) {
  const found = new Set();
  for (const w of words) for (const [k, names] of Object.entries(CROP_KEYS)) if (names.some((n) => w.startsWith(n))) found.add(k);
  return found;
}

/** 1 when the passage fits the crops the question names, <1 when it is about a different crop, 1 when unknown. */
export function cropFit(qCrops, cCrops) {
  if (!qCrops.size || !cCrops.size) return 1;
  for (const c of cCrops) {
    if (qCrops.has(c)) return 1;
    if (RICE.has(c) && qCrops.has('rice') && ![...qCrops].some((q) => RICE.has(q) && q !== 'rice')) return 1;
    if (c === 'rice' && [...qCrops].some((q) => RICE.has(q))) return 1;
  }
  return 0;
}

/**
 * Re-order BM25 candidates: score × crop agreement × coverage of the question's words.
 * candidates: [{ score, title, coverage }]; qCrops from cropsIn(question words).
 */
export function rerank(candidates, qCrops, { cropPenalty = 0.55, coverageWeight = 0.5 } = {}) {
  return candidates
    .map((c) => {
      const fit = cropFit(qCrops, cropsIn(String(c.title ?? '').toLowerCase().split(/[^\p{L}\p{M}]+/u)));
      const factor = (fit ? 1 : cropPenalty) * (1 - coverageWeight + coverageWeight * (c.coverage ?? 1));
      return { ...c, rerank: Math.round(c.score * factor * 100) / 100 };
    })
    .sort((a, b) => b.rerank - a.rerank);
}

/**
 * Corrective retrieval grade for ranked results: "not_found" when the best passage scores under `minScore` or matches
 * under `minInfo` of the question's information (IDF-weighted, an unknown word counting as the most informative);
 * "ambiguous" when the first two are within 10%; else "confident".
 * Thresholds chosen on the main question set and eight off-topic questions so that no answerable main-set question is
 * graded not_found; on questions not used to choose them it is a hint, not a gate: it graded 4 of 35 held-out
 * answerable questions not_found and caught 4 of 8 new off-topic ones (11 Dec 2026). So the grade is passed to the
 * answering model and the passages are kept; nothing is dropped on it.
 */
export function gradeRetrieval(results, { minScore = 6.75, minInfo = 0.21 } = {}) {
  const [a, b] = results;
  const sc = (x) => x.rerank ?? x.score;
  const good = (x) => x && sc(x) >= minScore && (x.infoCoverage ?? x.coverage ?? 0) >= minInfo;
  if (!a) return 'not_found';
  // The first passage can win on a common word ("lentil") while the one that answers the question ("4% loans for
  // pulses") sits second: evidence below the top is still evidence, but not a confident answer.
  if (!good(a)) return results.some(good) ? 'ambiguous' : 'not_found';
  if (b && sc(b) >= 0.9 * sc(a)) return 'ambiguous';
  return 'confident';
}
