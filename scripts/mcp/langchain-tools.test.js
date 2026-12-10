// The Agros MCP tools through @langchain/mcp-adapters: same tools, same answers as the MCP server itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agrosLangChainTools } from './langchain-tools.mjs';
import { TOOLS } from '../../src/engine/agrosTools.js';

test('every Agros MCP tool reaches LangChain, and a call gives the engine\'s own answer', async () => {
  const { tools, close } = await agrosLangChainTools();
  try {
    assert.deepEqual(tools.map((t) => t.name).sort(), TOOLS.map((t) => `agros_${t.name}`).sort());
    const loss = tools.find((t) => t.name === 'agros_calculate_postharvest_loss');
    const raw = await loss.invoke({ steps: [{ stage: 'drying', kgIn: 970, kgOut: 850, moistureInPct: 22, moistureOutPct: 13 }] });
    const out = typeof raw === 'string' ? JSON.parse(raw) : raw;
    assert.equal(out.totalLossKg, 17.1);
    assert.equal(out.steps[0].waterKg, 102.9, 'water dried off is not counted as crop lost');
    // the schema still guards the call: an unknown stage never reaches the engine
    await assert.rejects(() => loss.invoke({ steps: [{ stage: 'eating', kgIn: 1, kgOut: 1 }] }));
  } finally {
    await close();
  }
});
