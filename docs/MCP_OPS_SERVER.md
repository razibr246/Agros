# Agros Field Ops MCP Server (`agros-field-ops-mcp`)

Standalone Model Context Protocol (MCP `2025-06-18`) stdio server built for Agros Seed-to-Sale National OS.

## Capabilities
- **Tools (6):**
  - `agros_cold_chain_q10` — Q10 shelf-life & transit spoilage risk
  - `agros_spot_vs_storage` — Spot-vs-storage financial circuit breaker (`deltaPi`)
  - `agros_rank_buyer_hubs` — B2B buyer hub ranking net of freight & Q10 spoilage
  - `agros_underwrite_credit` — Warehouse-receipt agri-credit score (300–850) & loan terms
  - `agros_lookup_upazila` — Bangladesh upazila BBS metadata, primary crops & portal URL
  - `agros_dae_control` — DAE BAMIS crop disease/pest control measures & source URL
- **Resources (3):**
  - `agros://bd/divisions` — 8 Divisions & 64 Districts
  - `agros://support/programmes` — Verified Bangladesh government farmer support programmes
  - `agros://market/dhaka` — DAM weekly Dhaka retail prices
- **Prompts (2):**
  - `farmer_triage_brief`
  - `officer_exchange_plan`

## Connect in Antigravity / Claude Desktop / Cursor
```json
{
  "mcpServers": {
    "agros-ops": {
      "command": "node",
      "args": ["/Users/razib/Downloads/Agros/scripts/mcp/agros-ops-mcp.mjs"]
    }
  }
}
```
Or run manually: `npm run mcp:ops`
