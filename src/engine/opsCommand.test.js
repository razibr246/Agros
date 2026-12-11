import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEightGuards, injectOpsScenario, OPS_SCENARIOS } from './opsCommand.js';

describe('opsCommand', () => {
  it('evaluates all 8 safety guards and blocks when kill switch is on', () => {
    const ok = evaluateEightGuards({ autonomy: 'L2', killSwitch: false });
    assert.equal(ok.allowed, true);
    assert.equal(ok.passedCount, 8);

    const killed = evaluateEightGuards({ autonomy: 'L3', killSwitch: true });
    assert.equal(killed.allowed, false);
    assert.ok(killed.blockedBy.includes('G1_KILL_SWITCH'));
  });

  it('injects scenarios and computes Observe -> Attribute -> Decide status', () => {
    const incL2 = injectOpsScenario(OPS_SCENARIOS[0].id, { autonomy: 'L2', killSwitch: false });
    assert.equal(incL2.status, 'needs_human');
    assert.equal(incL2.guardResult.passedCount, 8);

    const incL3 = injectOpsScenario(OPS_SCENARIOS[1].id, { autonomy: 'L3', killSwitch: false });
    assert.equal(incL3.status, 'mitigated');
  });
});
