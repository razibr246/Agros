import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AWD_DEFAULTS,
  SOWING_DEFAULTS,
  calculateAwdEconomics,
  calculateSowingEconomics,
  calculateFarmerRoi,
} from './roiCalculator.js';

describe('roiCalculator', () => {
  it('computes transparent Boro AWD savings with default assumptions', () => {
    const awd = calculateAwdEconomics(AWD_DEFAULTS);
    assert.equal(awd.inputs.areaBigha, 3);
    assert.equal(awd.inputs.areaAcres, 0.99);
    assert.ok(awd.conventionalCostBdt > awd.awdCostBdt);
    assert.equal(awd.savingsBdt, awd.conventionalCostBdt - awd.awdCostBdt);
    assert.ok(awd.pctReduction > 20 && awd.pctReduction <= 35);
    assert.ok(awd.dieselLitresSaved > 0);
  });

  it('switches cleanly between diesel and electric pump assumptions', () => {
    const diesel = calculateAwdEconomics({ ...AWD_DEFAULTS, pumpType: 'diesel' });
    const electric = calculateAwdEconomics({ ...AWD_DEFAULTS, pumpType: 'electric' });
    assert.equal(electric.dieselLitresSaved, 0);
    assert.notEqual(diesel.conventionalCostBdt, electric.conventionalCostBdt);
  });

  it('computes zero delay risk when sowing delay is 0 days', () => {
    const onTime = calculateSowingEconomics({ ...SOWING_DEFAULTS, sowingDelayDays: 0 }, 3);
    assert.equal(onTime.exposedRiskPct, 0);
    assert.equal(onTime.estimatedAtRiskRevenueBdt, 0);
    assert.equal(onTime.potentialSavedRevenueBdt, 0);
  });

  it('combines AWD cost savings and sowing risk reduction in calculateFarmerRoi', () => {
    const roi = calculateFarmerRoi({ ...AWD_DEFAULTS, ...SOWING_DEFAULTS });
    assert.equal(
      roi.summary.totalPotentialBenefitBdt,
      roi.awd.savingsBdt + roi.sowing.potentialSavedRevenueBdt,
    );
    assert.ok(roi.summary.disclaimerEn.includes('Modeled estimate'));
    assert.ok(roi.summary.formulaTextEn.includes('AWD Irrigations'));
  });
});
