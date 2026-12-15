import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildContextualChunk,
  buildPgvectorHybridSql,
  contextualRerank,
  semanticSplitDocument,
} from './contextualRag.js';

test('buildContextualChunk prepends Anthropic-style source, crop, and region context', () => {
  const c = buildContextualChunk({
    id: 'brri-awd-1',
    source: 'BRRI Rice Guide',
    crop: 'boro',
    upazila: 'Godagari',
    title: 'AWD Pipe Threshold',
    en: 'Irrigate when water in the perforated pipe drops 15 cm below soil level.',
  });
  assert.ok(c.contextPrefix.includes('BRRI Rice Guide'));
  assert.ok(c.contextPrefix.includes('Godagari'));
  assert.ok(c.contextualText.startsWith('[Source: BRRI Rice Guide'));
});

test('buildPgvectorHybridSql generates HNSW cosine + GIN FTS RRF query and schema defines vector(384)', () => {
  const schema = readFileSync(new URL('../../db/postgres/agros_vector_rag.sql', import.meta.url), 'utf8');
  assert.match(schema, /CREATE EXTENSION IF NOT EXISTS vector/i);
  assert.match(schema, /embedding\s+vector\(384\)/i);
  assert.match(schema, /vector_cosine_ops/i);

  const { sql, params } = buildPgvectorHybridSql({
    queryVec: [0.1, 0.2, 0.3],
    queryText: 'boro irrigation 15 cm',
    cropTag: 'boro',
    limit: 5,
  });
  assert.match(sql, /embedding <=> \$1::vector/);
  assert.match(sql, /plainto_tsquery\('simple', \$2\)/);
  assert.equal(params[3], 5);
  assert.equal(params[4], 'boro');
});

test('contextualRerank boosts crop/upazila matches and deduplicates overlapping passages', () => {
  const hits = [
    { id: '1', title: 'Wheat rust', en: 'Wheat leaf rust appears in cool nights.', score: 0.9 },
    { id: '2', title: 'Boro AWD', crop: 'boro', upazila: 'Godagari', en: 'Keep 2-5 cm water at flowering and 15 cm AWD.', score: 0.75 },
    { id: '3', title: 'Boro AWD copy', crop: 'boro', upazila: 'Godagari', en: 'Keep 2-5 cm water at flowering and 15 cm AWD!', score: 0.7 },
  ];
  const ranked = contextualRerank(hits, { query: 'boro water 15 cm', crop: 'boro', upazila: 'Godagari', limit: 4 });
  assert.equal(ranked[0].id, '2');
  assert.equal(ranked.length, 2); // duplicate '3' removed
});

test('semanticSplitDocument produces variable-length chunks on topic shifts', () => {
  const doc = [
    'Boro rice irrigation uses an AWD perforated pipe at 15 cm below soil level during vegetative stage.',
    'Keep 2 to 5 cm standing water during flowering stage for Boro rice.',
    'Tomato late blight spreads rapidly in cool humid fog and requires copper fungicide.',
  ].join(' ');
  const chunks = semanticSplitDocument(doc, { minChars: 80, maxChars: 480, similarityThreshold: 0.15 });
  assert.equal(chunks.length, 2);
  assert.match(chunks[0], /AWD perforated pipe/);
  assert.match(chunks[1], /Tomato late blight/);
});
