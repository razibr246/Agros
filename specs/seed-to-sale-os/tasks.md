# Implementation & Verification Tasks

- [x] **Phase 0–1:** Bilingual typography (`Noto Sans Bengali`, `Hind Siliguri`), responsive header fixes, and post-harvest state layer.
- [x] **Phase 2–4:** Customer/Buyer market (`#/buyer`), 3-tier delivery & escrow, Upazila Exchange (`#/officer/exchange`), and Krishi Chatal (`#/farmer/community`).
- [x] **RAG Upgrade:** `src/engine/contextualRag.js`, `db/postgres/agros_vector_rag.sql` (`pgvector` HNSW + GIN), `src/engine/tokenOptimizer.js`, and `src/engine/ragRetrieve.js`.
- [x] **MCP Servers:** `agros-mcp` (10 read-only tools over Streamable HTTP & stdio) and `agros-field-ops-mcp` (6 tools, 3 resources, 2 prompts over stdio).
- [x] **Multi-Framework Agents:** LangGraph (`api/_answerGraph.js`), Deep Agents (`api/_briefAgent.js`), Google ADK (`api/_adkAgent.js`), and Mastra (`api/_mastraAgent.js`) with unit tests.
- [x] **Validation:** `npm run build` and targeted Node test suites (`api/_adkAgent.test.js`, `api/_mastraAgent.test.js`, `api/_answerGraph.test.js`, `src/game/sim.test.js`) verified passing.
