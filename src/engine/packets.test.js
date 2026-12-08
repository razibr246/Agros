import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sha256Hex, buildParametricClaimPacket, buildUnionCarbonReport } from './packets.js';

describe('packets (parametric claim & union carbon dMRV)', () => {
  it('seals a parametric claim packet with a verifiable SHA-256 digest', async () => {
    const pkt = await buildParametricClaimPacket({
      triggerKind: 'SAR_FLOOD',
      sarFloodFrac: 0.72,
      payoutBdt: 360000,
      art14Approved: true,
    });
    assert.equal(pkt.schema, 'agros.parametric.claim.v1');
    assert.equal(pkt.sha256Seal.length, 64);
    const { sha256Seal, ...unsigned } = pkt;
    assert.equal(await sha256Hex(unsigned), sha256Seal);
    assert.equal(pkt.financialSummary.art14HumanOversightApproved, true);
  });

  it('computes 10-year tCO2e and USD revenue split for union AWD + ICBM carbon report', async () => {
    const rep = await buildUnionCarbonReport({
      dmrvHa: 250,
      s1Cycles: 2,
      socDelta: 0.12,
      openBurning: false,
    });
    assert.equal(rep.emissionsAndRevenue.eligible, true);
    assert.ok(rep.emissionsAndRevenue.annualMethaneReductionTco2e > 0);
    assert.ok(rep.emissionsAndRevenue.tenYearTotalTco2e > rep.emissionsAndRevenue.annualTotalTco2e);
    assert.equal(rep.certificationStatus, 'NOT_YET_VERRA_CERTIFIED');
    assert.equal(rep.sha256Seal.length, 64);
  });

  it('zeros carbon issuance when open burning is detected', async () => {
    const rep = await buildUnionCarbonReport({
      dmrvHa: 250,
      s1Cycles: 2,
      openBurning: true,
    });
    assert.equal(rep.emissionsAndRevenue.eligible, false);
    assert.equal(rep.emissionsAndRevenue.annualTotalTco2e, 0);
    assert.equal(rep.emissionsAndRevenue.annualGrossUsd, 0);
  });
});
