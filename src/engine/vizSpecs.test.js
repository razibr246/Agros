import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VEGA_LITE_SCHEMA,
  buildQ10SpoilageVegaSpec,
  buildUpazilaBalanceVegaSpec,
} from './vizSpecs.js';

test('Vega-Lite v5 specs build cleanly for Q10 spoilage and upazila balance', () => {
  const q10Spec = buildQ10SpoilageVegaSpec({
    cropId: 'tomato',
    points: [
      { tempC: 10, remainingHours: 168 },
      { tempC: 30, remainingHours: 42 },
    ],
  });
  assert.equal(q10Spec.$schema, VEGA_LITE_SCHEMA);
  assert.equal(q10Spec.data.values.length, 2);

  const balSpec = buildUpazilaBalanceVegaSpec([
    { upazila: 'Godagari', netTons: 120, status: 'surplus' },
    { upazila: 'Dhamrai', netTons: -45, status: 'deficit' },
  ]);
  assert.equal(balSpec.$schema, VEGA_LITE_SCHEMA);
  assert.equal(balSpec.mark, 'bar');
});
