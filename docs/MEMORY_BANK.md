# Agros AI-DLC Memory Bank

## 1. Project Identity & Invariants
- **Product:** Agros — Bilingual (`bn` / `en`), offline-first Seed-to-Sale National Operating System for Bangladesh (`7` primary upazilas + `495` upazilas & `12` city corporations geo coverage).
- **Rule Hierarchy:** `AGENTS.md` is the canonical agent specification imported by `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, and `.aider.conf.yml`.
- **Non-Negotiable Safety Guardrails:**
  - Never fabricate pesticide spray doses (`R3_OWN_DOSE`), citations (`C1_UNKNOWN_CITATION`), or agency attributions (`C2_UNSOURCED_SOURCE`).
  - Keep LangChain, Google ADK, and Mastra server/script-only (`api/`, `scripts/`) so browser bundles and the Node 18+ client floor remain clean.
  - Keep non-underscore `api/*.js` serverless handlers within Vercel Hobby's 12-function limit by routing platform domains through `api/platform.js`.

## 2. Active AI & Data Architecture
- **RAG Stack:** `buildContextualChunk` (`src/engine/contextualRag.js`) + `dedupPassages` (`src/engine/tokenOptimizer.js`) + `Xenova/multilingual-e5-small` (`int8`) + BM25 (`RRF_K = 60` in `src/engine/semanticSearch.js`) + Neon Postgres `pgvector` (`db/postgres/agros_vector_rag.sql`) + `rewriteQuery`/`rerank`/`gradeRetrieval` (`src/engine/ragRetrieve.js`).
- **Agent Orchestration:**
  - `api/_answerGraph.js` (`@langchain/langgraph`)
  - `api/_briefAgent.js` (`deepagents`)
  - `api/_adkAgent.js` (`@google/adk`)
  - `api/_mastraAgent.js` (`@mastra/core`)
  - `src/engine/chakraCouncil.js` (multi-model council)
- **MCP Ecosystem:** `agros-mcp` (`api/mcp.js`, `scripts/mcp/agros-stdio.mjs`), `agros-field-ops-mcp` (`scripts/mcp/agros-ops-mcp.mjs`), and `api/mcp-gateway.js` (`src/engine/mcpRegistry.js`).
- **Local / On-Device Models:** Ollama (`agros-chakra` GGUF from 4-bit QLoRA `unsloth/gemma-4-E4B-it`), Apple MLX eval, WebGPU/WebLLM (`src/engine/chakraNeural.js`), and ONNX Runtime (`public/models/doctor/tomato_doctor.onnx`).
