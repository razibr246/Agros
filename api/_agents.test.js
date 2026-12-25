import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './_agents.js';

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; },
  };
  return res;
}

test('/api/agents runs both Google ADK and Mastra post-harvest plans', async () => {
  const req = {
    method: 'POST',
    headers: {},
    body: {
      upazila: 'Godagari',
      cropId: 'tomato',
      quantityKg: 800,
      tempC: 31,
      tripHours: 10,
    },
  };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.deepEqual(res.body.frameworks, ['Google ADK (@google/adk)', 'Mastra (@mastra/core)']);
  assert.equal(res.body.adk.pipeline, 'agros_adk_seed_to_sale_pipeline');
  assert.ok(res.body.adk.q10 && Number.isFinite(res.body.adk.q10.remainingHours));
  assert.ok(Array.isArray(res.body.adk.topHubs) && res.body.adk.topHubs.length > 0);
  assert.equal(res.body.mastra.framework, 'Mastra (@mastra/core)');
  assert.ok(res.body.mastra.topHub && res.body.mastra.topHub.name);
});
