// Outside MCP servers Agros may call through api/mcp-gateway.js, and the rule for each tool. Pure, tested
// (mcp.test.js). Every entry records what was actually seen when it was checked (handshake, tool list, one
// read-only call), never what a listing claims. A server is called only if it is `enabled`; a tool only if the policy
// allows it. Anything that buys, sends a message to people, or may cost money is refused or needs a person's approval.
// Regional servers (Kenya, Australia, Canada) stay off: their data is not Bangladesh data.

export const CHECKED = '2026-12-09';

export const SERVERS = [
  {
    id: 'faostat', name: 'FAOSTAT (faostat-mcp-server 0.7.2)', url: 'https://faostat.caseyjhand.com/mcp',
    region: 'global', covers: 'FAO statistics: production, trade, prices, land use, food security, by country and year',
    mode: 'enabled', auth: 'none',
    checked: { date: CHECKED, initialize: true, tools: 6, readOnlyCall: 'faostat_commodity_profile (Rice): Bangladesh 2024 production 60,570,453 t' },
    allow: ['faostat_list_domains', 'faostat_resolve_codes', 'faostat_query_observations', 'faostat_commodity_profile', 'faostat_dataframe_query', 'faostat_dataframe_describe'],
    note: 'A third-party server over FAO data (source code: github.com/cyanheads/faostat-mcp-server); national figures, not field data.',
  },
  {
    id: 'earthdata', name: 'NASA Earthdata CMR (earthdata-mcp)', url: 'https://cmr.earthdata.nasa.gov/mcp/v1',
    region: 'global', covers: 'Finding NASA Earth-observation datasets, granules, services and variables (search only, no pixels)',
    mode: 'enabled', auth: 'none',
    checked: { date: CHECKED, initialize: true, tools: 7, readOnlyCall: 'get_collections (MODIS NDVI 16-day 250 m): 3 hits; notes Terra MODIS stopped on 1 Dec 2026' },
    allow: ['get_collections', 'get_granules', 'get_services', 'get_tools', 'get_variables', 'get_keywords', 'get_citations'],
  },
  {
    id: 'kindwise', name: 'Kindwise agent trial', url: 'https://agents.kindwise.com/mcp',
    region: 'global', covers: 'Plant, crop disease, insect and mushroom identification from photo URLs',
    mode: 'approval', auth: 'trial; images are downloaded by Kindwise',
    checked: { date: CHECKED, initialize: true, tools: 6, readOnlyCall: null },
    approve: ['diagnose_crop', 'identify_plant', 'identify_insect'],
    deny: { buy_prepaid_pass: 'buys credits with cryptocurrency', submit_feedback: 'sends a message', identify_mushroom: 'not a farm question' },
    note: 'No tool is marked read-only. Each call sends the farmer\'s photo to a third party, so a person approves every call; never in a hosted build until sign-in is verified on the server.',
  },
  {
    id: 'brainiac', name: 'BRAINIAC agriculture-intelligence', url: 'https://www.brainiac.software/mcp/agriculture-intelligence',
    region: 'global', covers: 'Calculators over data the caller supplies (yield, fertiliser cost, grain spec, price spreads)',
    mode: 'disabled', auth: 'paid (HTTP 402 without payment)', reason: 'paid; off until billing is set up and approved',
    checked: { date: CHECKED, initialize: true, tools: 11, readOnlyCall: null },
  },
  {
    id: 'nuasense', name: 'NuaSense', url: 'https://mcp.nuasense.com',
    region: 'Kenya, Tanzania, Uganda', covers: 'East African fertiliser and crop prices, county briefs',
    mode: 'disabled', reason: 'East Africa only; not Bangladesh data',
    checked: { date: CHECKED, initialize: true, tools: 29, readOnlyCall: null },
  },
  {
    id: 'suppliersnet', name: 'Suppliers Net', url: 'https://suppliers.net/mcp',
    region: 'Australia', covers: 'Australian wholesale food prices and suppliers',
    mode: 'disabled', reason: 'Australia only; not Bangladesh data',
    checked: { date: CHECKED, initialize: true, tools: 14, readOnlyCall: null },
  },
  {
    id: 'speedydrone', name: 'SpeedyDrone', url: 'https://agr.speedydrone.ca/mcp',
    region: 'Canada (southern Ontario)', covers: 'Agricultural drone hire costs and articles',
    mode: 'disabled', reason: 'Canada only; one tool (ask_expert) sends a message to people',
    checked: { date: CHECKED, initialize: true, tools: 7, readOnlyCall: null },
  },
];

const BY_ID = Object.fromEntries(SERVERS.map((s) => [s.id, s]));
export const serverOf = (id) => BY_ID[id] ?? null;

/**
 * May the gateway call `tool` on server `id`? Returns { decision: 'allow' | 'approve' | 'deny', reason }.
 * `approve` means only with a person's explicit approval, and never in a hosted build (no verified identity yet).
 */
export function toolPolicy(id, tool, { hosted = false } = {}) {
  const s = BY_ID[id];
  if (!s) return { decision: 'deny', reason: 'unknown server' };
  if (s.mode === 'disabled') return { decision: 'deny', reason: s.reason ?? 'disabled' };
  if (typeof tool !== 'string' || !/^[A-Za-z0-9_.-]{1,80}$/.test(tool)) return { decision: 'deny', reason: 'bad tool name' };
  if (s.deny?.[tool]) return { decision: 'deny', reason: s.deny[tool] };
  if (s.allow?.includes(tool)) return { decision: 'allow', reason: 'read-only tool, checked' };
  if (s.approve?.includes(tool)) {
    return hosted
      ? { decision: 'deny', reason: 'needs a person\'s approval, and a hosted build cannot verify who approved yet' }
      : { decision: 'approve', reason: 'sends data to a third party; a person must approve this call' };
  }
  return { decision: 'deny', reason: 'tool not on the checked list' };
}

/** A copy safe to show or hand to a model: no policy internals beyond what a person needs to know. */
export const registrySummary = () => SERVERS.map((s) => ({
  id: s.id, name: s.name, url: s.url, region: s.region, covers: s.covers, mode: s.mode, reason: s.reason ?? null,
  checked: { ...s.checked }, tools: s.allow ?? s.approve ?? [],
}));
