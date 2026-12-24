import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callUsd, measureAnswers, seasonCost, farmersCovered, PRICES } from './costToServe.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('one call: cached tokens at the cached price, unknown models are not guessed', () => {
  near(callUsd({ model: 'gemini-3.5-flash-lite', input: 1_000_000, cached: 400_000, output: 100_000 }), 0.6 * 0.3 + 0.4 * 0.03 + 0.1 * 2.5);
  assert.equal(callUsd({ model: 'someone-else', input: 10 }), null);
});
test('an answer counts its retries, not its refused calls; unanswered questions are left out', () => {
  const m = 'gemini-3.5-flash-lite', c = (input, output) => ({ model: m, input, cached: 0, output, searches: 0 });
  const r = measureAnswers([
    { status: 200, calls: [{ model: 'gemini-4-hydrogen', input: 0, output: 0 }, c(1000, 100)] },
    { status: 200, calls: [c(1000, 100), c(2000, 100)] },
    { status: 502, calls: [c(9999, 9)] }]);
  assert.deepEqual([r.answers, r.perAnswer.input, r.perAnswer.output, r.perAnswer.billedCalls, r.modelsUsed], [2, 2000, 150, 1.5, [m]]);
  near(r.usdAsRun, (4000 * PRICES[m].input + 300 * PRICES[m].output) / 1e6 / 2);
  assert.equal(measureAnswers([]), null);
});
test('a season and an office fee', () => {
  const s = seasonCost({ usdPerAnswer: 0.01, answers: 10, smsParts: 4, smsTk: 0.5, tkPerUsd: 100 });
  assert.deepEqual([Math.round(s.aiTk), s.smsTk, Math.round(s.totalTk)], [10, 2, 12]);
  assert.equal(farmersCovered({ feeTk: 1200, fixedTk: 0, perFarmerTk: 12 }), 100);
  assert.equal(farmersCovered({ feeTk: 100, fixedTk: 200, perFarmerTk: 12 }), null);
});
