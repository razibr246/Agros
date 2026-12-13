#!/usr/bin/env node
// Standalone stdio MCP server for Agros Seed-to-Sale Operations (Tools + Resources + Prompts).
// Usage: node scripts/mcp/agros-ops-mcp.mjs  (or `npm run mcp:ops`)
import readline from 'node:readline';
import { handleOpsMcp } from '../../src/engine/agrosFieldOpsMcp.js';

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
  const reply = handleOpsMcp(msg);
  if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
});

process.stderr.write('agros-field-ops-mcp (stdio) ready\n');
