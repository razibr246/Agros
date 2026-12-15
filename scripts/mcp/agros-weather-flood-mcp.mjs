#!/usr/bin/env node
// Standalone stdio MCP server for Agros Climate, Solar & Bangladesh Geo.
// Usage: node scripts/mcp/agros-weather-flood-mcp.mjs (or `npm run mcp:weather`)
import readline from 'node:readline';
import { handleWeatherFloodMcp } from '../../src/engine/agrosWeatherFloodMcp.js';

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
  const reply = handleWeatherFloodMcp(msg);
  if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
});
process.stderr.write('agros-weather-flood-mcp (stdio) ready\n');
