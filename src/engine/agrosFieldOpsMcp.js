// Agros Field-to-Market Operations MCP Server (built from scratch for Agros).
// Exposes Tools, Resources, and Prompts over JSON-RPC 2.0 (MCP 2025-06-18 / 2025-03-26 / 2024-11-05).
// Strictly read-only, deterministic, offline-capable, and backed by committed Agros data & engines.

import MARKET from '../data/market/market_dhaka.json' with { type: 'json' };
import { BD_SUPPORT, CHECKED as SUPPORT_CHECKED } from '../data/support/bd_support.js';
import { getDivisions, getDistricts, getUpazilaInfo } from './bdGeo.js';
import {
  q10ShelfLife,
  spotVsStorageCircuitBreaker,
  rankBuyerHubBids,
  underwriteWarehouseCredit,
} from './coldChain.js';
import { controlFor, BAMIS_FETCHED } from './diseaseControl.js';

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

export const SERVER_INFO = {
  name: 'agros-field-ops-mcp',
  title: 'Agros Seed-to-Sale National OS MCP Server',
  version: '1.0.0',
};

export const OPS_TOOLS = [
  {
    name: 'agros_cold_chain_q10',
    title: 'Q10 Cold-Chain Shelf-Life & Transit Risk',
    description: 'Calculate remaining shelf life (hours/days), spoilage %, and safe-to-arrive status using Q10 biological decay.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['cropId', 'tempC', 'tripHours'],
      properties: {
        cropId: { type: 'string', minLength: 2, maxLength: 30 },
        grade: { type: 'string', enum: ['A', 'B', 'C'] },
        tempC: { type: 'number', minimum: -5, maximum: 50 },
        rhPct: { type: 'number', minimum: 10, maximum: 100 },
        tripHours: { type: 'number', minimum: 0, maximum: 2000 },
      },
    },
    run: (args) => ({ ...q10ShelfLife(args), source: 'Agros Q10 Cold-Chain Engine' }),
  },
  {
    name: 'agros_spot_vs_storage',
    title: 'Spot-vs-Storage Financial Circuit Breaker',
    description: 'Compare immediate distress spot sale against pooled truck & cold-storage holding arbitrage (deltaPiVsSpotTk) and check cost-floor protection.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['quantityKg', 'costFloorTk', 'spotOfferTk', 'expectedPostStorageTk'],
      properties: {
        quantityKg: { type: 'number', minimum: 1 },
        costFloorTk: { type: 'number', minimum: 0 },
        spotOfferTk: { type: 'number', minimum: 0 },
        pooledNetTk: { type: 'number', minimum: 0 },
        storageTariffTk: { type: 'number', minimum: 0 },
        expectedPostStorageTk: { type: 'number', minimum: 0 },
      },
    },
    run: (args) => ({ ...spotVsStorageCircuitBreaker(args), source: 'Agros Financial Circuit Breaker' }),
  },
  {
    name: 'agros_rank_buyer_hubs',
    title: 'Rank B2B Buyer Hubs Net of Freight & Spoilage',
    description: 'Rank Bangladesh wholesale buyer hubs descending by net Tk/kg after transport and Q10 transit spoilage.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['cropId', 'quantityKg'],
      properties: {
        cropId: { type: 'string', minLength: 2, maxLength: 30 },
        quantityKg: { type: 'number', minimum: 10 },
        grade: { type: 'string', enum: ['A', 'B', 'C'] },
        basePriceTk: { type: 'number', minimum: 1 },
      },
    },
    run: (args) => ({ ranked: rankBuyerHubBids(args), source: 'Agros Hub Bid Matrix' }),
  },
  {
    name: 'agros_underwrite_credit',
    title: 'Warehouse-Receipt Agri-Credit Underwriting (300-850)',
    description: 'Compute a farmer/co-op credit score (300-850), eligible warehouse-receipt loan amount (BDT), and APR.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['collateralValueTk'],
      properties: {
        grade: { type: 'string', enum: ['A', 'B', 'C'] },
        verifiedIdentity: { type: 'boolean' },
        climateRiskOk: { type: 'boolean' },
        collateralValueTk: { type: 'number', minimum: 0 },
        marketLinked: { type: 'boolean' },
      },
    },
    run: (args) => ({ ...underwriteWarehouseCredit(args), source: 'Agros Warehouse-Receipt Underwriting' }),
  },
  {
    name: 'agros_lookup_upazila',
    title: 'Bangladesh Upazila Geo & Crop Metadata',
    description: 'Look up division, district, BBS code, area km2, primary crops, and official portal for any Bangladesh upazila.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['upazila'],
      properties: { upazila: { type: 'string', minLength: 2, maxLength: 60 } },
    },
    run: ({ upazila }) => {
      const info = getUpazilaInfo(upazila);
      return info ? { found: true, ...info, source: 'BBS / committed upazilas_bd.json' } : { found: false, upazila };
    },
  },
  {
    name: 'agros_dae_control',
    title: 'DAE BAMIS Crop Disease & Pest Control',
    description: 'Fetch official Bangladesh Department of Agricultural Extension (BAMIS) control advice and source URL.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['crop', 'name'],
      properties: {
        crop: { type: 'string', minLength: 2, maxLength: 30 },
        name: { type: 'string', minLength: 2, maxLength: 60 },
        season: { type: 'string', enum: ['aus', 'aman', 'boro'] },
      },
    },
    run: ({ crop, name, season }) => {
      const e = controlFor(crop, name, { season });
      return e ? { found: true, ...e, source: 'DAE BAMIS', fetched: BAMIS_FETCHED } : { found: false, crop, name, source: 'DAE BAMIS' };
    },
  },
];

for (const t of OPS_TOOLS) {
  t.annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
}

export const OPS_RESOURCES = [
  {
    uri: 'agros://bd/divisions',
    name: 'Bangladesh Divisions & Districts',
    description: 'All 8 Bangladesh divisions and 64 districts from committed BBS geometry.',
    mimeType: 'application/json',
    read: () => ({
      divisions: getDivisions().map((d) => ({ ...d, districts: getDistricts(d.en) })),
    }),
  },
  {
    uri: 'agros://support/programmes',
    name: 'Bangladesh Farmer Support Programmes',
    description: 'Hand-checked government subsidies, cards, loans, and insurance programmes with source URLs.',
    mimeType: 'application/json',
    read: () => ({ checked: SUPPORT_CHECKED, count: BD_SUPPORT.length, programmes: BD_SUPPORT }),
  },
  {
    uri: 'agros://market/dhaka',
    name: 'DAM Dhaka Weekly Retail Prices',
    description: 'Latest Department of Agricultural Marketing weekly retail prices across four Dhaka city markets.',
    mimeType: 'application/json',
    read: () => MARKET,
  },
];

export const OPS_PROMPTS = [
  {
    name: 'farmer_triage_brief',
    title: 'Farmer Field & Post-Harvest Triage Brief',
    description: 'Generate a bilingual (Bangla + English) field & post-harvest decision brief using Agros tools.',
    arguments: [
      { name: 'upazila', description: 'Upazila name, e.g. Godagari', required: true },
      { name: 'crop', description: 'Crop key, e.g. boro, tomato, potato', required: true },
    ],
    get: ({ upazila = 'Godagari', crop = 'tomato' } = {}) => ({
      description: `Bilingual field & cold-chain triage brief for ${crop} in ${upazila}.`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Use agros_lookup_upazila("${upazila}"), agros_cold_chain_q10(cropId="${crop}"), and agros_dae_control to prepare a concise, Red-Line safe Bangla + English advisory for a smallholder farmer in ${upazila}. Never invent pesticide doses or override SAAO confirmation.`,
          },
        },
      ],
    }),
  },
  {
    name: 'officer_exchange_plan',
    title: 'Upazila Surplus-to-Deficit Exchange Plan',
    description: 'Plan cold-storage allocation and hub routing for an upazila agriculture officer.',
    arguments: [
      { name: 'fromUpazila', description: 'Surplus upazila name', required: true },
      { name: 'crop', description: 'Crop key', required: true },
    ],
    get: ({ fromUpazila = 'Bogura', crop = 'potato' } = {}) => ({
      description: `Exchange and cold-storage plan for ${crop} from ${fromUpazila}.`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Check agros_lookup_upazila("${fromUpazila}"), agros_rank_buyer_hubs for ${crop}, and agros_spot_vs_storage to recommend whether to hold in cold storage or dispatch immediately.`,
          },
        },
      ],
    }),
  },
];

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

function validateRequiredAndProps(schema, args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return 'arguments must be an object';
  for (const req of schema.required || []) {
    if (!(req in args) || args[req] === undefined || args[req] === null) return `missing required argument: ${req}`;
  }
  if (schema.additionalProperties === false) {
    const allowed = new Set(Object.keys(schema.properties || {}));
    for (const k of Object.keys(args)) {
      if (!allowed.has(k)) return `unknown argument: ${k}`;
    }
  }
  return null;
}

export function handleOpsMcp(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return err(msg?.id, -32600, 'Invalid JSON-RPC 2.0 request');
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return null; // notification

  if (method === 'initialize') {
    const asked = params?.protocolVersion;
    const protocolVersion = PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
    return ok(id, {
      protocolVersion,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
        prompts: { listChanged: false },
      },
      serverInfo: SERVER_INFO,
    });
  }

  if (method === 'ping') return ok(id, {});

  if (method === 'tools/list') {
    return ok(id, {
      tools: OPS_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
        name,
        title,
        description,
        inputSchema,
        annotations,
      })),
    });
  }

  if (method === 'tools/call') {
    const tool = OPS_TOOLS.find((t) => t.name === params?.name);
    if (!tool) return err(id, -32602, `Unknown tool: ${params?.name}`);
    const bad = validateRequiredAndProps(tool.inputSchema, params?.arguments ?? {});
    if (bad) {
      return ok(id, { isError: true, content: [{ type: 'text', text: bad }] });
    }
    try {
      const data = tool.run(params.arguments ?? {});
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }] });
    } catch (e) {
      return ok(id, { isError: true, content: [{ type: 'text', text: String(e?.message || e) }] });
    }
  }

  if (method === 'resources/list') {
    return ok(id, {
      resources: OPS_RESOURCES.map(({ uri, name, description, mimeType }) => ({ uri, name, description, mimeType })),
    });
  }

  if (method === 'resources/read') {
    const res = OPS_RESOURCES.find((r) => r.uri === params?.uri);
    if (!res) return err(id, -32602, `Unknown resource URI: ${params?.uri}`);
    return ok(id, {
      contents: [{ uri: res.uri, mimeType: res.mimeType, text: JSON.stringify(res.read()) }],
    });
  }

  if (method === 'prompts/list') {
    return ok(id, {
      prompts: OPS_PROMPTS.map(({ name, title, description, arguments: args }) => ({ name, title, description, arguments: args })),
    });
  }

  if (method === 'prompts/get') {
    const p = OPS_PROMPTS.find((x) => x.name === params?.name);
    if (!p) return err(id, -32602, `Unknown prompt: ${params?.name}`);
    return ok(id, p.get(params?.arguments ?? {}));
  }

  return err(id, -32601, `Method not found: ${method}`);
}
