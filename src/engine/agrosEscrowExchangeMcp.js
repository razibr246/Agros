// Standalone Agros SMS, Exchange & Live-Docs Governance MCP Server (MCP 2025-06-18 / JSON-RPC 2.0).
// Exposes 3 read-only tools: Bangla Unicode SMS splitting, B2B hub bid ranking, and /docs access-schedule checks.

import { smsParts, smsSplit } from './text.js';
import { rankBuyerHubBids } from './coldChain.js';
import { isDocsAccessible } from './liveDocs.js';

export const SERVER_INFO = {
  name: 'agros-escrow-exchange-mcp',
  title: 'Agros SMS, Hub Exchange & Docs Access MCP Server',
  version: '1.0.0',
};

export const EXCHANGE_MCP_TOOLS = [
  {
    name: 'agros_sms_split_bangla',
    title: 'Bangla UCS-2 / GSM-7 SMS Splitter',
    description: 'Check Unicode/GSM-7 encoding and split an advisory into 70/67-char Bangla SMS parts.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: { text: { type: 'string', minLength: 1 } },
    },
    run: ({ text }) => ({ ...smsParts(text), chunks: smsSplit(text) }),
  },
  {
    name: 'agros_exchange_hub_bids',
    title: 'Rank B2B Exchange Buyer Hubs',
    description: 'Rank Bangladesh buyer hubs descending by net Tk/kg after freight and Q10 spoilage.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['cropId', 'quantityKg'],
      properties: {
        cropId: { type: 'string' },
        quantityKg: { type: 'number', minimum: 10 },
        grade: { type: 'string', enum: ['A', 'B', 'C'] },
      },
    },
    run: (args) => ({ ranked: rankBuyerHubBids(args) }),
  },
  {
    name: 'agros_docs_access_check',
    title: 'Check Live /docs Access & Schedule Window',
    description: 'Evaluate whether /docs is publicly accessible under ON, OFF, or scheduled date/time mode.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['mode'],
      properties: {
        mode: { type: 'string', enum: ['on', 'off', 'scheduled'] },
        startAt: { type: 'string' },
        endAt: { type: 'string' },
      },
    },
    run: (access) => isDocsAccessible(access),
  },
];

for (const t of EXCHANGE_MCP_TOOLS) {
  t.annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
}

const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const err = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export function handleEscrowExchangeMcp(msg) {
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
      tools: EXCHANGE_MCP_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({
        name, title, description, inputSchema, annotations,
      })),
    });
  }
  if (method === 'tools/call') {
    const tool = EXCHANGE_MCP_TOOLS.find((t) => t.name === params?.name);
    if (!tool) return err(id, -32602, `Unknown tool: ${params?.name}`);
    const data = tool.run(params?.arguments ?? {});
    return ok(id, { content: [{ type: 'text', text: JSON.stringify(data) }] });
  }
  return err(id, -32601, `Method not found: ${method}`);
}
