// Chakra's meaning-based search in the browser. Nothing is downloaded until the person turns "Better search" on:
// then transformers.js fetches multilingual-e5-small (int8, about 118 MB, kept in the browser cache) and embeds each
// question; the passage vectors ship with the app (src/data/models/chakra_embeddings.json). Any failure or a slow
// first load returns null, and BM25 answers alone, as it always does offline.
import { MODEL_ID, DTYPE } from '../../engine/semanticSearch';

let loading = null;
let embeddings = null;

export function loadEncoder(onProgress) {
  if (!loading) {
    loading = (async () => {
      const [{ pipeline }, emb] = await Promise.all([
        import('@huggingface/transformers'),
        import('../../data/models/chakra_embeddings.json').then((m) => m.default),
      ]);
      embeddings = emb;
      return pipeline('feature-extraction', MODEL_ID, { dtype: DTYPE, progress_callback: onProgress });
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

/** The question's unit vector and the passage vectors, or null when the model is not ready within `ms`. */
export async function encodeQuery(text, ms = 4000) {
  if (!loading) return null;
  try {
    const embed = await Promise.race([loading, new Promise((r) => setTimeout(() => r(null), ms))]);
    if (!embed) return null;
    const out = await embed(`query: ${text}`, { pooling: 'mean', normalize: true });
    return { qVec: Array.from(out.data), emb: embeddings };
  } catch {
    return null;
  }
}
