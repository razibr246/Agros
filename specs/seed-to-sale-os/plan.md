# Technical Implementation Plan: Agros Seed-to-Sale OS

**Spec Reference:** `specs/seed-to-sale-os/spec.md`

## 1. Architecture Layers
- **Presentation (`src/pages/`, `src/components/`):** React 19 + Vite 6 + Tailwind v4 with HashRouter (`#/`), Leaflet/MapLibre geospatial views, Recharts analytics, and Three.js 3D field twin (`src/engine/field3d.js`).
- **Pure Deterministic Engines (`src/engine/`):** Zero-React pure JS modules for FAO-56 water (`soilfuture.js`), Q10 cold-chain & financial circuit breaker (`coldChain.js`), contextual & hybrid RAG (`contextualRag.js`, `semanticSearch.js`, `ragRetrieve.js`, `tokenOptimizer.js`), and deterministic guardrails (`replyCheck.js`, `weeklyBrief.js`, `callnote.js`).
- **Agentic & MCP Layer (`api/`, `scripts/mcp/`):**
  - `api/_answerGraph.js`: `@langchain/langgraph` answer -> `replyCheck` -> 1x retry -> repair loop.
  - `api/_briefAgent.js`: `deepagents` Weekly Upazila Brief with isolated `StateBackend` and mandatory `needsApproval: true`.
  - `api/_adkAgent.js`: `@google/adk` `SequentialAgent` (`adkAgronomyAgent` -> `adkPostHarvestAgent`) with Zod `FunctionTool`s.
  - `api/_mastraAgent.js`: `@mastra/core` `Mastra` + `Agent` (`agrosPostHarvestAgent`) + `createTool` suite.
  - `api/mcp.js`, `scripts/mcp/agros-stdio.mjs`, `scripts/mcp/agros-ops-mcp.mjs`, `api/mcp-gateway.js`: Dual-transport MCP servers (`agros-mcp`, `agros-field-ops-mcp`) and policy-enforced gateway (`src/engine/mcpRegistry.js`).
- **Data & Persistence (`db/postgres/`, `src/data/`):** Neon Postgres schemas (`agros_platform.sql`, `agros_vector_rag.sql`, `land.sql`) + committed offline JSON datasets.
