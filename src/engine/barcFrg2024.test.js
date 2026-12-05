import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DECIMALS_PER_BIGHA,
  DECIMALS_PER_ACRE,
  DECIMALS_PER_HECTARE,
  convertArea,
  areaToDecimals,
  areaToHectares,
  calculateBarcFrg2024,
  FERTILIZER_GRADES,
} from './barcFrg2024.js';
import { srdiUnionOf, fertilizerPlan } from './soil.js';

test('land unit converter handles bigha (33 dec), decimal, acre, and hectare deterministically', () => {
  assert.equal(DECIMALS_PER_BIGHA, 33);
  assert.equal(DECIMALS_PER_ACRE, 100);
  assert.equal(areaToDecimals(1, 'bigha'), 33);
  assert.equal(areaToDecimals(1, 'acre'), 100);
  assert.ok(Math.abs(areaToDecimals(1, 'hectare') - DECIMALS_PER_HECTARE) < 1e-6);
  assert.equal(convertArea(33, 'decimal', 'bigha'), 1);
  assert.equal(convertArea(100, 'decimal', 'acre'), 1);
  assert.ok(Math.abs(areaToHectares(DECIMALS_PER_HECTARE, 'decimal') - 1) < 1e-6);
  assert.equal(convertArea(-5, 'bigha', 'decimal'), null);
  assert.equal(convertArea(1, 'unknown_unit', 'decimal'), null);
});

test('BARC FRG-2024 credits DAP 18% N against Urea (46% N) deterministically', () => {
  const withCredit = calculateBarcFrg2024({
    cropId: 'boro',
    area: 1,
    unit: 'hectare',
    useDap: true,
    creditDapN: true,
  });
  const withoutCredit = calculateBarcFrg2024({
    cropId: 'boro',
    area: 1,
    unit: 'hectare',
    useDap: true,
    creditDapN: false,
  });
  const withTsp = calculateBarcFrg2024({
    cropId: 'boro',
    area: 1,
    unit: 'hectare',
    useDap: false,
  });

  // For Boro (N=140 kg/ha, P=20 kg/ha):
  // DAP required = 20 / 0.20 = 100 kg/ha -> supplies 100 * 0.18 = 18 kg N/ha
  assert.equal(withCredit.fertilizersKg.dap, 100);
  assert.equal(withCredit.dapCredit.dapNitrogenKg, 18);
  assert.equal(withCredit.dapCredit.creditedNitrogenKg, 18);
  // Urea saved = 18 / 0.46 = 39.13 kg/ha
  assert.ok(Math.abs(withCredit.dapCredit.ureaSavedKg - (18 / FERTILIZER_GRADES.urea.N)) < 0.05);
  assert.ok(Math.abs(withCredit.fertilizersKg.urea - ((140 - 18) / 0.46)) < 0.05);

  // Without credit: full Urea = 140 / 0.46 = 304.35 kg/ha and over-applied N flagged
  assert.equal(withoutCredit.dapCredit.creditedNitrogenKg, 0);
  assert.equal(withoutCredit.dapCredit.overAppliedNitrogenKg, 18);
  assert.ok(withoutCredit.fertilizersKg.urea > withCredit.fertilizersKg.urea);

  // With TSP instead of DAP: TSP = 100 kg/ha, DAP = 0, Urea = 304.35 kg/ha
  assert.equal(withTsp.fertilizersKg.tsp, 100);
  assert.equal(withTsp.fertilizersKg.dap, 0);
  assert.equal(withTsp.fertilizersKg.urea, withoutCredit.fertilizersKg.urea);
});

test('BARC FRG-2024 scales linearly across bigha/decimal/acre/hectare and balances split-N schedule', () => {
  const oneBigha = calculateBarcFrg2024({ cropId: 'boro', area: 1, unit: 'bigha', useDap: true, creditDapN: true });
  const thirtyThreeDec = calculateBarcFrg2024({ cropId: 'boro', area: 33, unit: 'decimal', useDap: true, creditDapN: true });
  assert.equal(oneBigha.fertilizersKg.urea, thirtyThreeDec.fertilizersKg.urea);
  assert.equal(oneBigha.fertilizersKg.dap, thirtyThreeDec.fertilizersKg.dap);
  assert.equal(oneBigha.fertilizersKg.mop, thirtyThreeDec.fertilizersKg.mop);

  const splitSum = oneBigha.nitrogenSplits.reduce((s, x) => s + x.ureaKg, 0);
  assert.ok(Math.abs(splitSum - oneBigha.fertilizersKg.urea) <= 0.05);
  assert.equal(oneBigha.nitrogenSplits[0].ureaKg, 0, 'DAP covers basal N for Boro when credited');

  const wheat = calculateBarcFrg2024({ cropId: 'wheat', area: 1, unit: 'acre', useDap: true, creditDapN: true });
  const wheatSplitSum = wheat.nitrogenSplits.reduce((s, x) => s + x.ureaKg, 0);
  assert.ok(Math.abs(wheatSplitSum - wheat.fertilizersKg.urea) <= 0.05);
  assert.equal(wheat.nitrogenSplits.length, 2);
});

test('soil.js fertilizerPlan preserves existing exports and supports creditDapN + areaUnit', () => {
  const frs = JSON.parse(readFileSync(new URL('../data/soil/srdi_frs.json', import.meta.url), 'utf8'));
  const uId = Object.keys(frs.unions)[0];
  const u = srdiUnionOf(frs, uId);
  const base = fertilizerPlan(u, 'mustard', { land: 'high', areaDec: 33 });
  const credited = fertilizerPlan(u, 'mustard', { land: 'high', areaValue: 1, areaUnit: 'bigha', creditDapN: true });

  assert.equal(base.areaDec, 33);
  assert.equal(credited.areaDec, 33);
  assert.equal(credited.creditDapN, true);
  assert.ok(credited.items[0].kg < base.items[0].kg, 'Crediting DAP 18% N reduces SRDI Urea dose');
});
