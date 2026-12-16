// Google ADK (Agent Development Kit) multi-agent pipeline for Agros Seed-to-Sale OS.
// Uses @google/adk (LlmAgent, SequentialAgent, FunctionTool, InMemoryRunner) with Zod schemas
// backed by Agros's deterministic Q10 cold-chain, financial circuit-breaker, and upazila engines.

import { LlmAgent, SequentialAgent, FunctionTool, InMemoryRunner } from '@google/adk';
import { z } from 'zod';
import {
  q10ShelfLife,
  spotVsStorageCircuitBreaker,
  rankBuyerHubBids,
} from '../src/engine/coldChain.js';
import { getUpazilaInfo } from '../src/engine/bdGeo.js';
import { controlFor } from '../src/engine/diseaseControl.js';

export const adkQ10Tool = new FunctionTool({
  name: 'agros_q10_shelf_life',
  description: 'Calculate Q10 biological decay, remaining shelf life (hours/days), and transit spoilage % for a Bangladesh crop.',
  parameters: z.object({
    cropId: z.string().min(2).describe('Crop key, e.g. tomato, potato, boro, mango'),
    tempC: z.number().min(-5).max(50).describe('Ambient or reefer temperature in Celsius'),
    tripHours: z.number().min(0).max(2000).describe('Transit duration in hours'),
    grade: z.enum(['A', 'B', 'C']).optional(),
  }),
  execute: async ({ cropId, tempC, tripHours, grade }) => ({
    ...q10ShelfLife({ cropId, tempC, tripHours, grade }),
    source: 'Agros Q10 Cold-Chain Engine',
  }),
});

export const adkCircuitBreakerTool = new FunctionTool({
  name: 'agros_spot_vs_storage',
  description: 'Compare distress spot sale vs. pooled truck & cold-storage holding arbitrage (deltaPiVsSpotTk).',
  parameters: z.object({
    quantityKg: z.number().min(1),
    costFloorTk: z.number().min(0),
    spotOfferTk: z.number().min(0),
    expectedPostStorageTk: z.number().min(0),
  }),
  execute: async (args) => ({
    ...spotVsStorageCircuitBreaker(args),
    source: 'Agros Financial Circuit Breaker',
  }),
});

export const adkBuyerHubsTool = new FunctionTool({
  name: 'agros_rank_buyer_hubs',
  description: 'Rank Bangladesh wholesale buyer hubs descending by net Tk/kg after freight and Q10 spoilage.',
  parameters: z.object({
    cropId: z.string().min(2),
    quantityKg: z.number().min(10),
    grade: z.enum(['A', 'B', 'C']).optional(),
  }),
  execute: async (args) => ({
    ranked: rankBuyerHubBids(args),
    source: 'Agros Hub Bid Matrix',
  }),
});

export const adkUpazilaTool = new FunctionTool({
  name: 'agros_lookup_upazila',
  description: 'Look up Bangladesh division, district, BBS code, and primary crops for an upazila.',
  parameters: z.object({
    upazila: z.string().min(2),
  }),
  execute: async ({ upazila }) => {
    const info = getUpazilaInfo(upazila);
    return info ? { found: true, ...info } : { found: false, upazila };
  },
});

export const adkDaeControlTool = new FunctionTool({
  name: 'agros_dae_control',
  description: 'Retrieve official DAE BAMIS crop disease/pest control advice and source URL.',
  parameters: z.object({
    crop: z.string().min(2),
    name: z.string().min(2),
    season: z.enum(['aus', 'aman', 'boro']).optional(),
  }),
  execute: async ({ crop, name, season }) => {
    const entry = controlFor(crop, name, { season });
    return entry ? { found: true, ...entry } : { found: false, crop, name };
  },
});

export const adkAgronomyAgent = new LlmAgent({
  name: 'agros_adk_agronomy_analyst',
  model: 'gemini-4-hydrogen',
  description: 'Grounds upazila crop context and official DAE BAMIS disease/pest advisories.',
  instruction: [
    'You are the Agros Agronomy Analyst for Bangladesh.',
    'Always call agros_lookup_upazila and agros_dae_control before giving field advice.',
    'Never invent pesticide doses not present in DAE BAMIS.',
  ].join(' '),
  tools: [adkUpazilaTool, adkDaeControlTool],
});

export const adkPostHarvestAgent = new LlmAgent({
  name: 'agros_adk_postharvest_router',
  model: 'gemini-4-hydrogen',
  description: 'Evaluates Q10 cold-chain spoilage, spot-vs-storage circuit breaker, and B2B buyer hubs.',
  instruction: [
    'You are the Agros Seed-to-Sale Post-Harvest Router.',
    'Use agros_q10_shelf_life, agros_spot_vs_storage, and agros_rank_buyer_hubs to recommend hold vs. dispatch.',
  ].join(' '),
  tools: [adkQ10Tool, adkCircuitBreakerTool, adkBuyerHubsTool],
});

export const adkSeedToSalePipeline = new SequentialAgent({
  name: 'agros_adk_seed_to_sale_pipeline',
  description: 'Two-stage Google ADK sequential pipeline: Agronomy Grounding -> Post-Harvest Cold-Chain & Market Routing.',
  subAgents: [adkAgronomyAgent, adkPostHarvestAgent],
});

export function createAgrosAdkRunner(appName = 'agros-seed-to-sale') {
  return new InMemoryRunner({
    agent: adkSeedToSalePipeline,
    appName,
  });
}
