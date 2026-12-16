// Mastra (@mastra/core) Agent & Tooling for Agros Seed-to-Sale Operations.
// Registers a typed Mastra Agent and deterministic tools backed by Agros's Q10 cold-chain,
// financial circuit-breaker, buyer hub ranking, and Bangladesh geo engines.

import { Mastra } from '@mastra/core';
import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import {
  q10ShelfLife,
  spotVsStorageCircuitBreaker,
  rankBuyerHubBids,
} from '../src/engine/coldChain.js';
import { getUpazilaInfo } from '../src/engine/bdGeo.js';

export const mastraQ10Tool = createTool({
  id: 'agros-q10-coldchain',
  description: 'Compute Q10 biological decay, remaining shelf life, and transit spoilage risk.',
  inputSchema: z.object({
    cropId: z.string().min(2),
    tempC: z.number().min(-5).max(50),
    tripHours: z.number().min(0).max(2000),
    grade: z.enum(['A', 'B', 'C']).optional(),
  }),
  execute: async (input) => q10ShelfLife(input),
});

export const mastraCircuitBreakerTool = createTool({
  id: 'agros-spot-vs-storage',
  description: 'Evaluate immediate spot sale vs. cold-storage holding arbitrage (deltaPiVsSpotTk).',
  inputSchema: z.object({
    quantityKg: z.number().min(1),
    costFloorTk: z.number().min(0),
    spotOfferTk: z.number().min(0),
    expectedPostStorageTk: z.number().min(0),
  }),
  execute: async (input) => spotVsStorageCircuitBreaker(input),
});

export const mastraBuyerHubsTool = createTool({
  id: 'agros-rank-buyer-hubs',
  description: 'Rank Bangladesh B2B buyer hubs by net Tk/kg after freight and Q10 spoilage.',
  inputSchema: z.object({
    cropId: z.string().min(2),
    quantityKg: z.number().min(10),
    grade: z.enum(['A', 'B', 'C']).optional(),
  }),
  execute: async (input) => ({ ranked: rankBuyerHubBids(input) }),
});

export const mastraUpazilaTool = createTool({
  id: 'agros-lookup-upazila',
  description: 'Look up Bangladesh upazila division, district, BBS code, and primary crops.',
  inputSchema: z.object({
    upazila: z.string().min(2),
  }),
  execute: async ({ upazila }) => getUpazilaInfo(upazila) ?? { found: false, upazila },
});

export const mastraTools = {
  mastraQ10Tool,
  mastraCircuitBreakerTool,
  mastraBuyerHubsTool,
  mastraUpazilaTool,
};

export const agrosPostHarvestAgent = new Agent({
  id: 'agros-postharvest-mastra-agent',
  name: 'Agros Post-Harvest Mastra Agent',
  instructions: [
    'You are the Agros Seed-to-Sale Post-Harvest Operations Agent.',
    'Always ground cold-chain shelf life, spot-vs-storage economics, and buyer hub bids using your registered tools.',
  ].join(' '),
  model: 'google/gemini-4-hydrogen',
  tools: mastraTools,
});

export const agrosMastra = new Mastra({
  agents: { agrosPostHarvestAgent },
});

export async function runMastraToolPlan({
  upazila = 'Godagari',
  cropId = 'tomato',
  quantityKg = 500,
  tempC = 30,
  tripHours = 12,
  costFloorTk = 22,
  spotOfferTk = 18,
  expectedPostStorageTk = 36,
} = {}) {
  const [geo, q10, circuit, hubs] = await Promise.all([
    mastraUpazilaTool.execute({ upazila }),
    mastraQ10Tool.execute({ cropId, tempC, tripHours }),
    mastraCircuitBreakerTool.execute({
      quantityKg,
      costFloorTk,
      spotOfferTk,
      expectedPostStorageTk,
    }),
    mastraBuyerHubsTool.execute({ cropId, quantityKg }),
  ]);
  return {
    framework: 'Mastra (@mastra/core)',
    agentId: agrosPostHarvestAgent.id,
    upazila: geo,
    q10,
    circuit,
    topHub: hubs.ranked?.[0] ?? null,
  };
}
