# Running Agros outside Vercel, and what automates what

The live site runs on Vercel (`vercel.json`). The same app also runs as one container; `deploy/server.mjs` serves the
pages and `api/`, reading its rewrites and headers from `vercel.json` so both hosts behave alike.

```bash
docker compose -f deploy/compose.yaml up --build     # http://localhost:8080
kubectl apply -k deploy/k8s                          # after setting your registry in kustomization.yaml
kubectl -n agros create secret generic agros-env --from-env-file=production.env   # optional: AI, database keys
```

- The image runs as a normal user on a read-only disk and holds no key. Without keys, pages work and AI answers 503.
- Behind an ingress set `TRUST_PROXY=1`, or every visitor shares one rate limit. Never set it without a proxy.
- In production mode the AI endpoints need a rate-limit store (Upstash or Postgres), as on Vercel.
- The network policy allows https out to public addresses only; a database on another port needs its own rule.

| Need | Used in Agros |
|---|---|
| LangChain, LangGraph, Deep Agents | `api/_answerGraph.js` (answer → check → one retry), `api/_briefAgent.js`, `scripts/mcp/langchain-tools.mjs` |
| MCP | `api/mcp.js`, `api/mcp-gateway.js`, `scripts/mcp/` ([MCP.md](MCP.md)) |
| n8n | `workflows/n8n/`: farmer reports, office notices from every role, site watch ([TELEGRAM_BOT.md](TELEGRAM_BOT.md)) |
| Docker | `deploy/Dockerfile`, `deploy/compose.yaml`; training image `notebooks/local/Dockerfile` |
| Kubernetes | `deploy/k8s/`: 2 to 6 copies, health checks, disruption budget, network policy |
| CI/CD | `.github/workflows/`: tests, build, audit, image and manifests on every push; daily data; Vercel deploys |
| MLOps | Kaggle training queue → `scripts/ml/promote_doctor.mjs` (measured gate) → `doctor_registry.json` → tests |
| AI governance | `docs/governance/ai_register.json`, checked by `scripts/ml/ai_register.test.js`; [ETHICAL_AI.md](ETHICAL_AI.md), [threat model](AGENTIC_THREAT_MODEL.md) |
