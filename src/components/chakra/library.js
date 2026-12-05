// Loads Chakra's reference library (KrishiGyan, src/engine/library.js) the first time Chakra answers, so the 4.6 MB of
// text and 1.6 MB of vectors never reach a page that does not use Chakra. With "Better search" on, the question's e5
// vector (same model as the stored vectors) picks the closest entries; otherwise BM25 alone answers.
import { buildLibrary, searchLibrary, libraryContext } from '../../engine/library';
import { unpackVectors, cosineRank } from '../../engine/semanticSearch';

let loading = null;

function load() {
  if (!loading) {
    loading = Promise.all([
      import('../../data/knowledge/krishigyan_bn.json').then((m) => m.default),
      import('../../data/knowledge/krishigyan_vectors.json').then((m) => m.default),
    ]).then(([data, vecs]) => ({ index: buildLibrary(data), vecs, P: null }))
      .catch((e) => { loading = null; throw e; });
  }
  return loading;
}

/** rag_context items from the library for this question: up to two by meaning (when qVec is given) and one by words. */
export async function libraryHits(text, qVec = null) {
  try {
    const lib = await load();
    const byWords = searchLibrary(lib.index, text, 3);
    let ids = byWords.map((h) => h.id);
    if (qVec) {
      lib.P ??= unpackVectors(lib.vecs.entries);
      const byMeaning = cosineRank(qVec, lib.P, lib.vecs.ids, 2);
      ids = [...new Set([...byMeaning, ...ids])];
    }
    const byId = new Map(lib.index.docs.map((e) => [e.id, e]));
    const hits = ids.slice(0, 3).map((id) => byId.get(id)).filter(Boolean);
    return libraryContext(hits, lib.index.meta);
  } catch {
    return [];
  }
}
