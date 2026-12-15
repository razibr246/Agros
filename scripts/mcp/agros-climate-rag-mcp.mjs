#!/usr/bin/env node
// Standalone stdio MCP server for Agros RAG, SRDI OCR, Lakehouse & Analytics.
// Usage: node scripts/mcp/agros-climate-rag-mcp.mjs  (or `npm run mcp:rag`)
import readline from 'node:readline';
import { handleClimateRagMcp } from '../../src/engine/agrosClimateRagMcp.js';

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
  const reply = handleClimateRagMcp(msg);
  if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
});
process.stderr.write('agros-climate-rag-mcp (stdio) ready\n');
