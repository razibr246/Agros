import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agrosMastra,
  agrosPostHarvestAgent,
  mastraTools,
  runMastraToolPlan,
} from './_mastraAgent.js';

test('Mastra instance registers agrosPostHarvestAgent and tools', () => {
  const agent = agrosMastra.getAgent('agrosPostHarvestAgent');
  assert.equal(agent.id, agrosPostHarvestAgent.id);
  assert.equal(Object.keys(mastraTools).length, 4);
});

test('Mastra tools and runMastraToolPlan execute deterministically', async () => {
  const plan = await runMastraToolPlan({
    upazila: 'Godagari',
    cropId: 'potato',
    quantityKg: 1000,
    tempC: 28,
    tripHours: 10,
    costFloorTk: 18,
    spotOfferTk: 15,
    expectedPostStorageTk: 30,
  });
  assert.equal(plan.framework, 'Mastra (@mastra/core)');
  assert.equal(plan.agentId, 'agros-postharvest-mastra-agent');
  assert.ok(plan.q10 && Number.isFinite(plan.q10.remainingHours));
  assert.ok(plan.circuit && 'deltaPiVsSpotTk' in plan.circuit);
  assert.ok(plan.topHub && plan.topHub.name && Number.isFinite(plan.topHub.netTkPerKg));
});
