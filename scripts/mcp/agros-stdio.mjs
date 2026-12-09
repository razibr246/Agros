#!/usr/bin/env node
// Agros as a local MCP server over stdio: one JSON-RPC message per line in, one reply per line out. Same read-only
// tools as api/mcp.js. For an MCP client config: { "command": "node", "args": ["<repo>/scripts/mcp/agros-stdio.mjs"] }
// Logs go to stderr only; stdout carries protocol messages and nothing else.
import { createInterface } from 'node:readline';
import { agrosMcp } from '../../src/engine/agrosMcp.js';

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }) + '\n'); return; }
  const out = agrosMcp(msg);
  if (out) process.stdout.write(JSON.stringify(out) + '\n');
});
process.stderr.write('agros MCP server (stdio) ready\n');
