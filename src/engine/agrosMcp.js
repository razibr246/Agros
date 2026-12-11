// Agros's MCP server identity and its tools, shared by the HTTP (api/mcp.js) and stdio (scripts/mcp/agros-stdio.mjs)
// transports so both serve exactly the same thing.
import { handleMcp } from './mcpServer.js';
import { TOOLS } from './agrosTools.js';

export const SERVER_INFO = { name: 'agros', title: 'Agros: Bangladesh crop and farm data', version: '0.1.0' };
export const INSTRUCTIONS = 'Read-only tools over Agros data for Bangladesh: DAE disease and pest control (quoted, with URLs), DAM weekly Dhaka retail prices (dated, never live), FAOSTAT national harvest records, government support programmes and a post-harvest loss calculator. Quote doses only as DAE\'s words and tell the farmer to check the label and ask the agriculture officer. Say the date of every price.';

export const agrosMcp = (msg, opts = {}) => handleMcp(msg, { tools: TOOLS, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS, ...opts });
