// A small Model Context Protocol server core: JSON-RPC 2.0 messages in, responses out. No transport here; api/mcp.js
// (Streamable HTTP, stateless JSON replies) and scripts/mcp/agros-stdio.mjs (one message per line) wrap it. Supports
// initialize, ping, tools/list and tools/call; arguments are checked against each tool's input schema before it runs.
// Pure and tested (mcp.test.js).

export const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const ERR = { parse: -32700, request: -32600, method: -32601, params: -32602, internal: -32603 };

/** Check `v` against a small JSON-schema subset (type, required, properties, additionalProperties, enum,
 *  minLength/maxLength, pattern, minimum/maximum, items, minItems/maxItems). Returns an error string or null. */
export function checkSchema(v, s, path = 'arguments') {
  if (!s) return null;
  const t = s.type;
  if (t === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return `${path} must be an object`;
    for (const k of s.required ?? []) if (!(k in v)) return `${path}.${k} is required`;
    for (const [k, x] of Object.entries(v)) {
      const sub = s.properties?.[k];
      if (!sub) { if (s.additionalProperties === false) return `${path}.${k} is not allowed`; continue; }
      const e = checkSchema(x, sub, `${path}.${k}`);
      if (e) return e;
    }
    return null;
  }
  if (t === 'array') {
    if (!Array.isArray(v)) return `${path} must be an array`;
    if (s.minItems != null && v.length < s.minItems) return `${path} needs at least ${s.minItems} items`;
    if (s.maxItems != null && v.length > s.maxItems) return `${path} allows at most ${s.maxItems} items`;
    for (const [i, x] of v.entries()) { const e = checkSchema(x, s.items, `${path}[${i}]`); if (e) return e; }
    return null;
  }
  if (t === 'string') {
    if (typeof v !== 'string') return `${path} must be a string`;
    if (s.minLength != null && v.length < s.minLength) return `${path} is too short`;
    if (s.maxLength != null && v.length > s.maxLength) return `${path} is too long`;
    if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) return `${path} has an unexpected form`;
  } else if (t === 'number' || t === 'integer') {
    if (typeof v !== 'number' || !Number.isFinite(v) || (t === 'integer' && !Number.isInteger(v))) return `${path} must be a ${t}`;
    if (s.minimum != null && v < s.minimum) return `${path} must be at least ${s.minimum}`;
    if (s.maximum != null && v > s.maximum) return `${path} must be at most ${s.maximum}`;
  } else if (t === 'boolean' && typeof v !== 'boolean') return `${path} must be true or false`;
  if (s.enum && !s.enum.includes(v)) return `${path} must be one of ${s.enum.join(', ')}`;
  return null;
}

const reply = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/**
 * Handle one JSON-RPC message. Returns the response, or null for a notification (no id) that needs none.
 * opts: { tools, serverInfo, instructions, now }
 */
export function handleMcp(msg, { tools = [], serverInfo, instructions, now } = {}) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return fail(msg?.id, ERR.request, 'not a JSON-RPC 2.0 request');
  }
  const { id, method, params = {} } = msg;
  const isNote = id === undefined;
  if (isNote) return null;   // notifications/initialized, notifications/cancelled ...: nothing to answer
  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      return reply(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo,
        ...(instructions ? { instructions } : {}),
      });
    }
    case 'ping': return reply(id, {});
    case 'tools/list':
      return reply(id, { tools: tools.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })) });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params?.name);
      if (!tool) return fail(id, ERR.params, `unknown tool: ${String(params?.name).slice(0, 60)}`);
      const args = params.arguments ?? {};
      const bad = checkSchema(args, tool.inputSchema);
      // a wrong argument is the caller's to fix, so it comes back as a tool error the model can read
      if (bad) return reply(id, { isError: true, content: [{ type: 'text', text: `Invalid input: ${bad}` }] });
      try {
        const out = tool.run(args, { now: now ?? Date.now() });
        const isError = !!out?.error;
        return reply(id, { isError, content: [{ type: 'text', text: JSON.stringify(out) }], ...(isError ? {} : { structuredContent: out }) });
      } catch {
        return reply(id, { isError: true, content: [{ type: 'text', text: 'The tool failed on this input.' }] });
      }
    }
    default: return fail(id, ERR.method, `method not supported: ${method.slice(0, 60)}`);
  }
}
