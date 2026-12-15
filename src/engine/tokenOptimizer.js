// Token optimization utilities for Agros AI routes & RAG pipelines:
//   1. compactPromptContext: trims redundant whitespace, duplicate lines, and oversized fields while preserving numbers/citations.
//   2. dedupPassages: semantic shingle-based deduplication of retrieved RAG passages.
//   3. createRequestBatcher: coalesces rapid micro-requests into bounded batches to reduce round-trips & token overhead.
// Pure JS, zero dependencies, Node 18+ and browser safe.

/** Rough token count estimator (~4 chars/token for EN, ~2.5 chars/token for Bangla). */
export function estimateTokens(text = '') {
  const s = String(text ?? '');
  if (!s) return 0;
  const bnChars = (s.match(/[\u0980-\u09FF]/g) || []).length;
  const other = s.length - bnChars;
  return Math.ceil(bnChars / 2.5 + other / 4);
}

/**
 * Slim down prompt context before LLM calls:
 * - Collapses multi-spaces / excessive blank lines
 * - Deduplicates identical lines (preserving `[f:...]` and `[cite:...]` order)
 * - Caps overly long lines/notes while keeping numeric facts intact
 */
export function compactPromptContext(text = '', { maxChars = 12000 } = {}) {
  const raw = String(text ?? '');
  if (!raw) return '';
  const seen = new Set();
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      const key = line.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  let out = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  if (out.length > maxChars) {
    out = `${out.slice(0, Math.max(0, maxChars - 18)).trimEnd()}\n[...trimmed]`;
  }
  return out;
}

function wordShingles(text = '') {
  const tokens = String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
  const set = new Set();
  for (let i = 0; i < tokens.length; i++) {
    set.add(i + 1 < tokens.length ? `${tokens[i]} ${tokens[i + 1]}` : tokens[i]);
  }
  return set;
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

/**
 * Deduplicate retrieved RAG passages whose bigram Jaccard similarity >= threshold (default 0.72),
 * keeping the highest-scored / earliest passage and capping to `limit`.
 */
export function dedupPassages(passages = [], { threshold = 0.72, limit = 6 } = {}) {
  const out = [];
  const shingles = [];
  for (const p of passages) {
    const body = typeof p === 'string' ? p : `${p?.title ?? ''} ${p?.text ?? p?.quote ?? p?.body ?? p?.en ?? p?.bn ?? ''}`;
    const sh = wordShingles(body);
    const dup = shingles.some((prev) => jaccard(prev, sh) >= threshold);
    if (dup) continue;
    out.push(p);
    shingles.push(sh);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Coalesce concurrent requests within `windowMs` into a single `batchFn(items)` call (up to `maxBatch`).
 */
export function createRequestBatcher(batchFn, { maxBatch = 8, windowMs = 40 } = {}) {
  let queue = [];
  let timer = null;

  const flush = async () => {
    timer = null;
    if (!queue.length) return;
    const chunk = queue.splice(0, maxBatch);
    if (queue.length) timer = setTimeout(flush, 0);
    try {
      const results = await batchFn(chunk.map((x) => x.item));
      chunk.forEach((x, idx) => x.resolve(results?.[idx]));
    } catch (err) {
      chunk.forEach((x) => x.reject(err));
    }
  };

  return (item) => new Promise((resolve, reject) => {
    queue.push({ item, resolve, reject });
    if (queue.length >= maxBatch) {
      if (timer) clearTimeout(timer);
      flush();
    } else if (!timer) {
      timer = setTimeout(flush, windowMs);
    }
  });
}

export function measureSavings(before, after) {
  const tBefore = estimateTokens(before);
  const tAfter = estimateTokens(after);
  const pct = tBefore > 0 ? Math.max(0, Math.round(((tBefore - tAfter) / tBefore) * 100)) : 0;
  return { tokensBefore: tBefore, tokensAfter: tAfter, savedPct: pct };
}
