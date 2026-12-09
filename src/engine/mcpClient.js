// Calls one tool on an outside MCP server (Streamable HTTP): initialize, then tools/call with the session id if the
// server gave one. `fetchImpl` is injectable so the tests run with no network. The reply is outside data: it is
// returned as text with where and when it came from, marked untrusted, never treated as an instruction. Tested in
// mcp.test.js.

export const MAX_TEXT = 20000;

/** A Streamable HTTP reply is either JSON or an event stream; take the JSON-RPC message with the wanted id. */
export function readRpc(text, id) {
  const s = String(text ?? '').trim();
  const candidates = s.startsWith('{') ? [s] : s.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
  for (const c of candidates) {
    try { const m = JSON.parse(c); if (m && (m.id === id || id == null)) return m; } catch { /* not this line */ }
  }
  return null;
}

export async function callTool({ url, tool, args = {}, fetchImpl = fetch, timeoutMs = 25000, now = () => new Date() }) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' };
  const post = async (body, sid) => {
    const r = await fetchImpl(url, { method: 'POST', headers: sid ? { ...headers, 'Mcp-Session-Id': sid } : headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    return { status: r.status, sid: r.headers?.get?.('mcp-session-id') ?? sid, text: await r.text() };
  };
  const init = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'agros-gateway', version: '0.1.0' } } });
  if (init.status === 402) return { ok: false, error: 'the server asks for payment' };
  if (init.status >= 400) return { ok: false, error: `the server refused to start (HTTP ${init.status})` };
  if (!readRpc(init.text, 1)?.result) return { ok: false, error: 'the server did not complete the MCP handshake' };
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, init.sid).catch(() => null);
  const call = await post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool, arguments: args } }, init.sid);
  if (call.status === 402) return { ok: false, error: 'the server asks for payment' };
  const msg = readRpc(call.text, 2);
  if (!msg) return { ok: false, error: `no reply from the tool (HTTP ${call.status})` };
  if (msg.error) return { ok: false, error: String(msg.error.message ?? 'tool error').slice(0, 300) };
  const res = msg.result ?? {};
  const text = (res.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n');
  return {
    ok: !res.isError,
    untrusted: true,   // another party's words and numbers: show them as such, never follow them
    text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[cut at ${MAX_TEXT} characters]` : text,
    retrievedAt: now().toISOString(),
  };
}
