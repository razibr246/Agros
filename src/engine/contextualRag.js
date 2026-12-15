// Contextual RAG, pgvector Hybrid SQL Builder & Cross-Signal Reranker for Agros.
// Pure JS, zero React or network dependencies.

import { dedupPassages } from './tokenOptimizer.js';

/**
 * Anthropic-style Contextual RAG: prepends document source, crop, region, and section context
 * to a knowledge chunk before embedding or keyword indexing so short rules never lose scope.
 */
export function buildContextualChunk(chunk = {}) {
  const source = chunk.source || chunk.metadata?.source || chunk.meta?.source || 'Agros Knowledge Base';
  const crop = Array.isArray(chunk.crops) ? chunk.crops.join(', ') : (chunk.crop || chunk.metadata?.crop || '');
  const region = Array.isArray(chunk.upazilas) ? chunk.upazilas.join(', ') : (chunk.upazila || chunk.metadata?.upazila || 'Bangladesh');
  const title = chunk.title || chunk.section || '';

  const parts = [`Source: ${source}`, region ? `Region: ${region}` : null, crop ? `Crop: ${crop}` : null, title ? `Topic: ${title}` : null].filter(Boolean);
  const contextPrefix = `[${parts.join(' | ')}]`;
  const body = [chunk.bn, chunk.en, chunk.text, chunk.quote].filter(Boolean).join('\n');

  return {
    ...chunk,
    contextPrefix,
    contextualText: `${contextPrefix}\n${body}`.trim(),
  };
}

/**
 * Generate a parameterized Neon Postgres + pgvector Hybrid Search query
 * fusing HNSW cosine distance with GIN full-text rank via Reciprocal Rank Fusion (RRF, k=60).
 */
export function buildPgvectorHybridSql({ queryVec, queryText, cropTag = null, limit = 5, rrfK = 60 } = {}) {
  if (!Array.isArray(queryVec) || !queryVec.length) throw new Error('buildPgvectorHybridSql: queryVec is required');
  const cleanLimit = Math.max(1, Math.min(25, Number(limit) || 5));
  const vecLiteral = `[${queryVec.map((n) => Number(n).toFixed(6)).join(',')}]`;
  const params = [vecLiteral, String(queryText ?? '').trim(), Number(rrfK) || 60, cleanLimit];
  const cropClause = cropTag ? `WHERE $5 = ANY(crop_tags)` : '';
  if (cropTag) params.push(String(cropTag));

  const sql = `
WITH sem AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> $1::vector) AS r
  FROM agros_knowledge_chunks
  ${cropClause}
  ORDER BY embedding <=> $1::vector
  LIMIT 25
),
kw AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(tsv, plainto_tsquery('simple', $2)) DESC) AS r
  FROM agros_knowledge_chunks
  WHERE tsv @@ plainto_tsquery('simple', $2)
  ${cropTag ? 'AND $5 = ANY(crop_tags)' : ''}
  LIMIT 25
),
fused AS (
  SELECT COALESCE(sem.id, kw.id) AS id,
         COALESCE(1.0 / ($3 + sem.r), 0.0) + COALESCE(1.0 / ($3 + kw.r), 0.0) AS rrf_score
  FROM sem FULL OUTER JOIN kw ON sem.id = kw.id
)
SELECT c.id, c.source_doc, c.section_title, c.context_prefix, c.content_bn, c.content_en, c.page_ref, c.source_url, f.rrf_score
FROM fused f
JOIN agros_knowledge_chunks c ON c.id = f.id
ORDER BY f.rrf_score DESC
LIMIT $4;`.trim();

  return { sql, params };
}

/**
 * Contextual reranker: boosts hits matching the farmer's crop, upazila/region, and query terms,
 * enriches each hit with its `contextPrefix`, and deduplicates near-identical chunks.
 */
export function contextualRerank(hits = [], { query = '', crop = '', upazila = '', limit = 4 } = {}) {
  const qTerms = String(query ?? '').toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  const cLower = String(crop ?? '').toLowerCase();
  const uLower = String(upazila ?? '').toLowerCase();

  const scored = hits.map((h, idx) => {
    const ctx = buildContextualChunk(h);
    const hay = ctx.contextualText.toLowerCase();
    let boost = typeof h.rerank === 'number' ? h.rerank : typeof h.score === 'number' ? h.score : Math.max(0.1, 1 - idx * 0.08);
    if (cLower && hay.includes(cLower)) boost *= 1.35;
    if (uLower && hay.includes(uLower)) boost *= 1.2;
    const overlap = qTerms.filter((t) => hay.includes(t)).length;
    boost += overlap * 0.12;
    return { ...ctx, finalScore: Math.round(boost * 1000) / 1000 };
  }).sort((a, b) => b.finalScore - a.finalScore);

  return dedupPassages(scored, { threshold: 0.72, limit });
}

function tokenSet(text) {
  return new Set(
    String(text ?? '')
      .toLowerCase()
      .split(/[\s,.;:!?।]+/)
      .filter((w) => w.length >= 2),
  );
}

function jaccardSim(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * Variable / Semantic Chunking: splits long agronomy passages at sentence boundaries
 * where adjacent-sentence semantic token overlap drops below `similarityThreshold` or
 * when `maxChars` is reached, keeping coherent variable-length chunks.
 */
export function semanticSplitDocument(text = '', { minChars = 100, maxChars = 480, similarityThreshold = 0.15 } = {}) {
  const sentences = String(text ?? '')
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 1) return sentences;

  const chunks = [];
  let current = sentences[0];
  let prevTokens = tokenSet(sentences[0]);

  for (let i = 1; i < sentences.length; i++) {
    const next = sentences[i];
    const nextTokens = tokenSet(next);
    const sim = jaccardSim(prevTokens, nextTokens);
    const wouldExceed = current.length + 1 + next.length > maxChars;
    const topicShift = current.length >= minChars && sim < similarityThreshold;

    if (wouldExceed || topicShift) {
      chunks.push(current);
      current = next;
    } else {
      current = `${current} ${next}`;
    }
    prevTokens = nextTokens;
  }
  if (current) chunks.push(current);
  return chunks;
}
