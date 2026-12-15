import test from 'node:test';
import assert from 'node:assert/strict';
import { handleClimateRagMcp, RAG_MCP_TOOLS, SERVER_INFO } from './agrosClimateRagMcp.js';

test('agros-climate-rag-mcp exposes 6 tools and executes initialize/tools/call', () => {
  assert.equal(SERVER_INFO.name, 'agros-climate-rag-mcp');
  assert.equal(RAG_MCP_TOOLS.length, 6);

  const init = handleClimateRagMcp({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal(init.result.serverInfo.name, 'agros-climate-rag-mcp');

  const list = handleClimateRagMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(list.result.tools.length, 6);

  const ocr = handleClimateRagMcp({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'agros_ocr_soil_card', arguments: { rawText: 'পিএইচ: ৫.৭, জৈব পদার্থ: ২.১%' } },
  });
  const parsed = JSON.parse(ocr.result.content[0].text);
  assert.equal(parsed.ph, 5.7);
  assert.equal(parsed.omPct, 2.1);
});
