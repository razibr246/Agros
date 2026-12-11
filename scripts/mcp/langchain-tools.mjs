#!/usr/bin/env node
// The Agros MCP tools as LangChain tools (@langchain/mcp-adapters), for any LangChain or LangGraph agent: DAE pest and
// disease control, Dhaka market prices, harvest records, support programmes, post-harvest loss, data connections.
// It starts scripts/mcp/agros-stdio.mjs as a child process; every tool is read-only and answers from the app's own
// committed data (see docs/MCP.md). No key, no network.
//
//   import { agrosLangChainTools } from './scripts/mcp/langchain-tools.mjs';
//   const { tools, close } = await agrosLangChainTools();   // pass `tools` to createAgent / ToolNode; close() at the end
//
//   node scripts/mcp/langchain-tools.mjs        lists the tools and runs one post-harvest calculation
import { fileURLToPath } from 'node:url';
import { MCPAdapter } from '@langchain/mcp-adapters';

const SERVER = fileURLToPath(new URL('./agros-stdio.mjs', import.meta.url));

export async function agrosLangChainTools() {
  const adapter = new MCPAdapter({ servers: { agros: { transport: 'stdio', command: process.execPath, args: [SERVER] } } });
  try {
    const tools = await adapter.listTools();
    return { tools, adapter, close: () => adapter.close() };
  } catch (e) {
    await adapter.close().catch(() => {});
    throw e;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { tools, close } = await agrosLangChainTools();
  try {
    for (const t of tools) console.log(`${t.name}: ${String(t.description).split('.')[0]}`);
    const loss = tools.find((t) => t.name.endsWith('calculate_postharvest_loss'));
    const out = await loss.invoke({ steps: [{ stage: 'drying', kgIn: 970, kgOut: 850, moistureInPct: 22, moistureOutPct: 13 }] });
    console.log('\ncalculate_postharvest_loss, 970 kg at 22% dried to 850 kg at 13%:\n', typeof out === 'string' ? out : JSON.stringify(out));
  } finally {
    await close();
  }
}
