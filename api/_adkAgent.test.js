import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adkQ10Tool,
  adkCircuitBreakerTool,
  adkBuyerHubsTool,
  adkUpazilaTool,
  adkDaeControlTool,
  adkAgronomyAgent,
  adkPostHarvestAgent,
  adkSeedToSalePipeline,
  createAgrosAdkRunner,
} from './_adkAgent.js';

test('Google ADK sequential pipeline and sub-agents are wired', () => {
  assert.equal(adkSeedToSalePipeline.name, 'agros_adk_seed_to_sale_pipeline');
  assert.equal(adkSeedToSalePipeline.subAgents.length, 2);
  assert.equal(adkAgronomyAgent.name, 'agros_adk_agronomy_analyst');
  assert.equal(adkPostHarvestAgent.name, 'agros_adk_postharvest_router');
  const runner = createAgrosAdkRunner();
  assert.equal(runner.appName, 'agros-seed-to-sale');
});

test('Google ADK FunctionTools execute deterministically against Agros engines', async () => {
  const q10 = await adkQ10Tool.execute({ cropId: 'tomato', tempC: 30, tripHours: 12, grade: 'A' });
  assert.equal(q10.source, 'Agros Q10 Cold-Chain Engine');
  assert.ok(Number.isFinite(q10.remainingHours));

  const cb = await adkCircuitBreakerTool.execute({
    quantityKg: 500,
    costFloorTk: 22,
    spotOfferTk: 18,
    expectedPostStorageTk: 36,
  });
  assert.equal(cb.source, 'Agros Financial Circuit Breaker');
  assert.ok('deltaPiVsSpotTk' in cb);

  const hubs = await adkBuyerHubsTool.execute({ cropId: 'tomato', quantityKg: 500 });
  assert.ok(Array.isArray(hubs.ranked) && hubs.ranked.length > 0);

  const geo = await adkUpazilaTool.execute({ upazila: 'Godagari' });
  assert.equal(geo.found, true);

  const dae = await adkDaeControlTool.execute({ crop: 'rice', name: 'brown_spot' });
  assert.equal(typeof dae.found, 'boolean');
});
