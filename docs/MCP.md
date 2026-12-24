# Agros and the Model Context Protocol (MCP)

Agros can be used from any MCP client (Claude, Cursor, an agent framework), and can call a few outside MCP
servers through one guarded gateway. Everything here was checked on 9 Dec 2026; nothing on this page is a listing's
claim.

## 1. Agros as an MCP server

Eleven read-only tools, all answered from data committed in this repository (no model, no network); the live
server's `tools/list` was checked against this table on 17 Dec 2026 (the local server again on 23 Dec 2026: 11):

| Tool | Answers from | Notes |
|---|---|---|
| `get_dae_control` | DAE BAMIS pages (`src/data/knowledge/bamis_*.json`) | DAE's own words and page link; `found: false` when DAE has no text page. Never a dose of our own. |
| `list_dae_problems` | same | Diseases and pests per crop, plus picture-only pages. |
| `get_crop_solution` | `src/data/knowledge/disease_remedies.js` (Krishoker Janala, BARI handbook) | Spray-free steps for one problem, with the page links; without a match, the problems it covers. |
| `get_dhaka_market_prices` | DAM weekly Dhaka prices | Always returns the week and its age; `current: false` and a warning when older than 14 days. |
| `get_harvest_record` | FAOSTAT national yields | National figures, not a field forecast. |
| `best_crops_by_record` | same | Ranks by the record, says so. |
| `find_support_programmes` | `src/data/support/` | Each with its source URL and checked date. |
| `calculate_postharvest_loss` | the numbers the caller enters | Drying is counted on dry matter, so water lost is not called crop lost; missing moisture gives `incomplete: true`. |
| `list_data_connections` | `src/engine/mcpRegistry.js` | Which outside servers are on, off, or need approval, and why. |
| `check_cold_chain_shelf_life` | Q10 temperature-decay physics on the caller's temperature and trip hours | Remaining shelf life in hours and whether cold storage is recommended; an estimate. |
| `lookup_bd_upazila` | committed upazila data | Division, district, BBS code, area, primary crops and the official upazila portal URL. |

Every tool is annotated `readOnlyHint: true`, `destructiveHint: false`, and its input schema rejects unknown keys.

**Over HTTP** (`api/mcp.js`, Streamable HTTP, protocol `2025-06-18`, also `2025-03-26` and `2024-11-05`): `POST
/api/mcp` with one JSON-RPC message. Notifications get `202`, batches `400`, `GET` `405`, bodies over 32 KB `413`.
Rate-limited (scope `mcp`, 120 a minute) through `api/_rateLimit.js`, which fails closed in production without Upstash.
In dev it is served by `npm run dev` like the other `api/*` routes.

**Over stdio** (local clients):

```json
{ "mcpServers": { "agros": { "command": "node", "args": ["/path/to/Agros/scripts/mcp/agros-stdio.mjs"] } } }
```

or `npm run mcp:stdio` to try it by hand (one JSON message per line).

## 2. Outside MCP servers (the gateway)

`POST /api/mcp-gateway` with `{ server, tool, arguments, approvedByHuman }`. The gateway checks
`toolPolicy()` in `src/engine/mcpRegistry.js` before any network call:

- `deny` → 403 (unknown server, disabled server, unlisted tool, purchases, messages to people);
- `approve` without `approvedByHuman: true` → 409; in a hosted build always 403, because no server-side sign-in
  verifies who approved;
- `allow` → the call runs (initialize → initialized → tools/call, 20 s timeout) and the reply comes back with its
  `server`, `url`, `region`, `retrievedAt` and `untrusted: true`. Text from another server is data, never
  instructions, and is never shown as an Agros figure.

| Server | Endpoint | Region | Mode | Seen on 9 Dec 2026 |
|---|---|---|---|---|
| FAOSTAT | faostat.caseyjhand.com/mcp | global | enabled | 6 tools; Bangladesh 2024 rice production 60,570,453 t |
| NASA Earthdata CMR | cmr.earthdata.nasa.gov/mcp/v1 | global | enabled | 7 tools; search works; reports Terra MODIS observations ended 1 Dec 2026 |
| Kindwise (trial) | agents.kindwise.com/mcp | global | needs approval | 6 tools; photo sent to a third party; `buy_prepaid_pass` and `submit_feedback` refused |
| BRAINIAC | brainiac.software/mcp/agriculture-intelligence | global | off | 11 tools; HTTP 402 (paid) |
| NuaSense | mcp.nuasense.com | Kenya, Tanzania, Uganda | off | 29 tools; not Bangladesh data |
| Suppliers Net | suppliers.net/mcp | Australia | off | 14 tools; not Bangladesh data |
| SpeedyDrone | agr.speedydrone.ca/mcp | Canada | off | 7 tools; one sends messages to people |

"Seen" means the handshake and tool list answered; only FAOSTAT and Earthdata had a read-only call checked.
Re-check a server before turning it on, and update `CHECKED` in the registry.

## 3. Follow-ups found while checking

- **Terra MODIS has ended.** Done: `modis-fields.mjs`, `gibs-land.mjs` and `trend-fields.mjs` now take months after
  Terra's last from the matching Aqua product (checked: ORNL MYD13Q1 to 9 Nov 2026; GIBS Aqua NDVI and LST layers to
  Oct/Nov 2026, same colour maps). Aqua's end of science is projected for 2027; ORNL's VIIRS VNP13A1 copy stopped in
  May 2024, so the next move will need another VIIRS source.
- The Dhaka market prices had been stuck on the week of 6 Oct 2026: DAM's newer PDFs garble the legacy Bangla font
  differently, and the parser rejected them. Fixed; they are now from the week of 24 Nov 2026. The market tool still
  gives the week and its age on every answer.

Tests: `src/engine/mcp.test.js`, `api/mcp.test.js`.

## Using the Agros tools from LangChain or LangGraph

`scripts/mcp/langchain-tools.mjs` loads the same read-only tools through `@langchain/mcp-adapters` (MIT): it starts
`agros-stdio.mjs` as a child process and returns LangChain tools named `agros_<tool>`, ready for `createAgent` or a
LangGraph `ToolNode`. `npm run mcp:langchain` lists them and runs one post-harvest calculation;
`scripts/mcp/langchain-tools.test.js` checks that every tool arrives and that a call gives the engine's own answer.
No key and no network: the tools answer from the app's committed data. Needs Node 20+ (server and scripts only).
