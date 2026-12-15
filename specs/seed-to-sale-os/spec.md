# Feature Specification: Agros Seed-to-Sale National Operating System

**Spec ID:** `AGROS-SPEC-001`  
**Status:** Active (Implemented & Verified)  
**Target Domain:** AgriSphere AI — Climate Smart Farming (Bangladesh)

## 1. Problem & Scope
Smallholder farmers in Bangladesh lose harvest value to climate shocks (heatwaves, river floods, irregular Aman onset), fragmented extension support, and distress spot sales at harvest. Agros unifies NASA/Open-Meteo climate telemetry, FAO-56 soil water balance, Q10 cold-chain decay physics, Upazila-to-Upazila harvest exchange, and direct B2B/B2C escrow into a single offline-first bilingual (`bn` / `en`) platform.

## 2. Personas
1. **Farmer (`#farmer`):** Receives climate-resilient rotation plans, 16-day irrigation/spray advisories, on-device Crop Doctor diagnostics, Chakra Agent voice/text guidance, and 1-tap direct harvest listing.
2. **Upazila Agriculture Officer (`#officer`):** Monitors upazila-level pest/flood triage, drafts fact-grounded Weekly Briefs, coordinates Surplus-to-Deficit Exchange transfers, and verifies IoT field telemetry.
3. **Customer / Buyer (`#buyer`):** Filters verified harvest lots, selects 3-tier delivery (local hub, pooled truck, bulk exchange), pays into digital escrow, and inspects the SHA-256 Farm-to-Table QR Passport.

## 3. Core Functional Requirements
- **FR-1 Bilingual & Offline-First:** All UI labels, numeric formatting (`bnDigits`), and core agronomy/post-harvest engines run offline in the browser with `localStorage` and Service Worker persistence.
- **FR-2 Deterministic Guardrails:** AI outputs must pass deterministic checks (`replyCheck.js` rules `R1_RAIN_OFFSET`, `R3_OWN_DOSE`, `C1_UNKNOWN_CITATION`, `C2_UNSOURCED_SOURCE`; `weeklyBrief.js` rules `WB1_`–`WB5_`; `callnote.js` rules `CN1_`–`CN3_`).
- **FR-3 Multi-Agent & MCP Interoperability:** Expose read-only agronomy, market, and Q10 cold-chain operations over MCP (`agros-mcp` via Streamable HTTP/stdio and `agros-field-ops-mcp` via stdio) alongside LangGraph, Deep Agents, Google ADK, and Mastra pipelines.
- **FR-4 Hybrid + Contextual RAG:** Combine `Xenova/multilingual-e5-small` (`int8`) local vectors + BM25 (`RRF_K = 60`) with Neon Postgres `pgvector` (`vector(384)` HNSW + GIN `tsvector`) and `buildContextualChunk` prefixing.

## 4. Acceptance Criteria
- `npm run build` succeeds with zero Vite/module errors.
- Pure engine and API tests (`npm test`) validate guardrails, Q10 math, MCP schemas, RAG retrieval, ADK, and Mastra pipelines.
