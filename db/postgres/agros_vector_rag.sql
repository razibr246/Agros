-- Agros Contextual Hybrid RAG Store (Neon Postgres + pgvector 384-dim for multilingual-e5-small)
-- Supports:
--   1. Contextual RAG (Anthropic-style document/crop/region context prefix stored per chunk)
--   2. Hybrid Search (HNSW vector cosine similarity + GIN full-text keyword search fused via RRF)

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS agros_knowledge_chunks (
  id             TEXT PRIMARY KEY,
  source_doc     TEXT NOT NULL,              -- e.g. 'BRRI', 'BARI', 'SRDI', 'DAE-BAMIS', 'BMD', 'FAO'
  section_title  TEXT NOT NULL DEFAULT '',
  crop_tags      TEXT[] NOT NULL DEFAULT '{}',
  upazila_tags   TEXT[] NOT NULL DEFAULT '{}',
  context_prefix TEXT NOT NULL DEFAULT '',   -- Anthropic-style contextualized chunk header
  content_bn     TEXT NOT NULL DEFAULT '',
  content_en     TEXT NOT NULL DEFAULT '',
  page_ref       TEXT NOT NULL DEFAULT '',
  source_url     TEXT NOT NULL DEFAULT '',
  embedding      vector(384),                -- Xenova/multilingual-e5-small normalized 384-d vector
  tsv            tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(context_prefix, '') || ' ' || coalesce(section_title, '') || ' ' || coalesce(content_en, '') || ' ' || coalesce(content_bn, ''))
  ) STORED,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agros_rag_embedding_hnsw
  ON agros_knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_agros_rag_tsv_gin
  ON agros_knowledge_chunks USING gin (tsv);

CREATE INDEX IF NOT EXISTS idx_agros_rag_crops
  ON agros_knowledge_chunks USING gin (crop_tags);
