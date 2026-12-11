// Agros as an MCP server over Streamable HTTP (MCP 2025-06-18): POST one JSON-RPC message, get one JSON reply.
// Stateless, read-only tools only (src/engine/agrosTools.js); no session, no server-sent stream, so GET is 405.
// Rate-limited like the other endpoints (api/rateLimit.js). Connect a client to https://<host>/api/mcp.
import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { agrosMcp } from '../src/engine/agrosMcp.js';

const MAX_BYTES = 32 * 1024;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST a JSON-RPC message; this server has no event stream' });
  }
  const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  if (Buffer.byteLength(raw) > MAX_BYTES) return res.status(413).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'message too large' } });
  const limited = await rateLimitResponse(req, res, { scope: 'mcp', limit: 120, windowSeconds: 60 });
  if (limited) return limited;
  const body = parseBody(req.body);
  if (!body.ok) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
  if (Array.isArray(body.value)) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'batches are not supported' } });
  const out = agrosMcp(body.value);
  if (out === null) return res.status(202).end();
  return res.status(200).json(out);
}
