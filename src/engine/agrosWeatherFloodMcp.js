// Standalone Agros Climate, Solar & Geo-Triage MCP Server (MCP 2025-06-18 / JSON-RPC 2.0).
// Exposes 3 read-only tools: subsolar point (NOAA/Meeus), Bangladesh division/district lookup, and upazila metadata.

import { subsolarPoint } from './sun.js';
import { getDivisions, getDistricts, getUpazilaInfo } from './bdGeo.js';

export const SERVER_INFO = {
  name: 'agros-weather-flood-mcp',
  title: 'Agros Climate, Solar & Bangladesh Geo MCP Server',
  version: '1.0.0',
};

export const WEATHER_MCP_TOOLS = [
  {
    name: 'agros_solar_position',
    title: 'NOAA/Meeus Subsolar Position',
    description: 'Compute subsolar latitude, longitude, and equation of time for an ISO timestamp.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: { isoDate: { type: 'string' } },
    },
    run: ({ isoDate } = {}) => subsolarPoint(isoDate ? new Date(isoDate) : new Date()),
  },
  {
    name: 'agros_list_divisions',
    title: 'List Bangladesh 8 Divisions & Districts',
    description: 'Return all 8 Bangladesh divisions and optionally districts for a division.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: { division: { type: 'string' } },
    },
    run: ({ division } = {}) => (
      division ? { division, districts: getDistricts(division) } : { divisions: getDivisions() }
    ),
  },
  {
    name: 'agros_upazila_profile',
    title: 'Bangladesh Upazila Geo Profile',
    description: 'Fetch division, district, BBS code, area km2, and primary crops for a Bangladesh upazila.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['upazila'],
      properties: { upazila: { type: 'string', minLength: 2 } },
    },
    run: ({ upazila }) => getUpazilaInfo(upazila) ?? { found: false, upazila },
  },
];

for (const t of WEATHER_MCP_TOOLS) {
  t.annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
}

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export function handleWeatherFloodMcp(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return err(msg?.id, -32600, 'Invalid JSON-RPC 2.0 request');
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return null;

  if (method === 'initialize') {
    return ok(id, {
      protocolVersion: '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER_INFO,
    });
  }
  if (method === 'ping') return ok(id, {});
  if (method === 'tools/list') {
    return ok(id, {
      tools: WEATHER_MCP_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
        name, title, description, inputSchema, annotations,
      })),
    });
  }
  if (method === 'tools/call') {
    const tool = WEATHER_MCP_TOOLS.find((t) => t.name === params?.name);
    if (!tool) return err(id, -32602, `Unknown tool: ${params?.name}`);
    const data = tool.run(params?.arguments ?? {});
    return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }] });
  }
  return err(id, -32601, `Method not found: ${method}`);
}
