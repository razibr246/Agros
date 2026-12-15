#!/usr/bin/env node
// Standalone stdio MCP server for Agros SMS, Hub Exchange & Live Docs Governance.
// Usage: node scripts/mcp/agros-escrow-exchange-mcp.mjs (or `npm run mcp:exchange`)
import readline from 'node:readline';
import { handleEscrowExchangeMcp } from '../../src/engine/agrosEscrowExchangeMcp.js';

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
    return;
  }
  const reply = handleEscrowExchangeMcp(msg);
  if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
});
process.stderr.write('agros-escrow-exchange-mcp (stdio) ready\n');
