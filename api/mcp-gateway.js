// Agros's gateway to outside MCP servers. POST { server, tool, arguments, approvedByHuman? }. Only servers switched on
// in src/engine/mcpRegistry.js, and only tools its policy allows, are called; a tool that sends a farmer's photo to a
// third party needs approvedByHuman === true and is refused outright in a hosted build until the server can verify
// who approved (the same rule as the office's messages). Purchases and messages to people are always refused.
// Rate-limited; the reply is marked untrusted with its source and time.
import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { isHostedRuntime } from './_runtime.js';
import { serverOf, toolPolicy } from '../src/engine/mcpRegistry.js';
import { callTool } from '../src/engine/mcpClient.js';

const MAX_ARGS = 4096;

export default async function handler(req, res, { fetchImpl = fetch, env = process.env } = {}) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'POST only' }); }
  const body = parseBody(req.body);
  if (!body.ok || !body.value || typeof body.value !== 'object') return res.status(400).json({ error: 'send JSON' });
  const { server, tool, arguments: args = {}, approvedByHuman } = body.value;
  if (!args || typeof args !== 'object' || Array.isArray(args) || JSON.stringify(args).length > MAX_ARGS) return res.status(400).json({ error: 'arguments must be a small object' });
  const policy = toolPolicy(server, tool, { hosted: isHostedRuntime(env) });
  if (policy.decision === 'deny') return res.status(403).json({ error: 'not allowed', reason: policy.reason });
  if (policy.decision === 'approve' && approvedByHuman !== true) return res.status(409).json({ error: 'needs approval', reason: policy.reason });
  const limited = await rateLimitResponse(req, res, { scope: 'mcpgw', limit: 30, windowSeconds: 60 });
  if (limited) return limited;
  const s = serverOf(server);
  try {
    const out = await callTool({ url: s.url, tool, args, fetchImpl });
    return res.status(out.ok ? 200 : 502).json({ server: s.id, source: s.name, url: s.url, region: s.region, tool, ...out });
  } catch {
    return res.status(504).json({ server: s.id, tool, ok: false, error: 'the outside server did not answer in time' });
  }
}
