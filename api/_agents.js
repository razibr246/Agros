// Unified Google ADK + Mastra Post-Harvest Advisor endpoint (/api/agents via api/platform.js).
// Runs deterministic Google ADK FunctionTools and Mastra Tools against Agros's Q10 cold-chain,
// financial circuit-breaker, buyer hub ranking, and Bangladesh geo engines.

import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { setSecurityHeaders, sendErr } from './_platform.js';
import {
  adkQ10Tool,
  adkCircuitBreakerTool,
  adkBuyerHubsTool,
  adkUpazilaTool,
} from './_adkAgent.js';
import { runMastraToolPlan } from './_mastraAgent.js';

export default async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'HEAD') return res.status(200).end();
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, HEAD');
    return sendErr(res, 405, 'Method not allowed.');
  }
  const blocked = await rateLimitResponse(req, res, { scope: 'agents', limit: 60, windowSeconds: 3600 });
  if (blocked) return blocked;

  let raw = {};
  if (req.method === 'POST') {
    const parsed = parseBody(req.body);
    if (!parsed.ok) return sendErr(res, 400, 'Invalid JSON body.');
    raw = parsed.value && typeof parsed.value === 'object' ? parsed.value : {};
  } else {
    raw = req.query || {};
  }

  const upazila = String(raw.upazila || 'Godagari').slice(0, 60);
  const cropId = String(raw.cropId || raw.crop || 'tomato').slice(0, 30);
  const quantityKg = Math.max(10, Math.min(500000, Number(raw.quantityKg ?? 500) || 500));
  const tempC = Math.max(-5, Math.min(50, Number(raw.tempC ?? 30) || 30));
  const tripHours = Math.max(0, Math.min(2000, Number(raw.tripHours ?? 12) || 12));
  const costFloorTk = Math.max(0, Number(raw.costFloorTk ?? 22) || 22);
  const spotOfferTk = Math.max(0, Number(raw.spotOfferTk ?? 18) || 18);
  const expectedPostStorageTk = Math.max(0, Number(raw.expectedPostStorageTk ?? 36) || 36);

  try {
    const [geo, q10, circuit, hubs, mastraPlan] = await Promise.all([
      adkUpazilaTool.execute({ upazila }),
      adkQ10Tool.execute({ cropId, tempC, tripHours }),
      adkCircuitBreakerTool.execute({ quantityKg, costFloorTk, spotOfferTk, expectedPostStorageTk }),
      adkBuyerHubsTool.execute({ cropId, quantityKg }),
      runMastraToolPlan({
        upazila,
        cropId,
        quantityKg,
        tempC,
        tripHours,
        costFloorTk,
        spotOfferTk,
        expectedPostStorageTk,
      }),
    ]);

    return res.status(200).json({
      ok: true,
      frameworks: ['Google ADK (@google/adk)', 'Mastra (@mastra/core)'],
      adk: {
        pipeline: 'agros_adk_seed_to_sale_pipeline',
        upazila: geo,
        q10,
        circuit,
        topHubs: (hubs.ranked || []).slice(0, 3),
      },
      mastra: mastraPlan,
    });
  } catch (err) {
    return sendErr(res, 500, String(err?.message || err));
  }
}
