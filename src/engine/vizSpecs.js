// Declarative Vega-Lite v5 chart specification builders for Agros analytics & /docs exports.
// Pure JS, zero external dependencies, deterministic and offline-capable.

export const VEGA_LITE_SCHEMA = 'https://vega.github.io/schema/vega-lite/v5.json';

export function buildQ10SpoilageVegaSpec({ cropId = 'tomato', points = [] } = {}) {
  return {
    $schema: VEGA_LITE_SCHEMA,
    description: `Q10 biological shelf-life curve for ${cropId}`,
    data: { values: points },
    mark: { type: 'line', point: true, strokeWidth: 2.5 },
    encoding: {
      x: { field: 'tempC', type: 'quantitative', title: 'Temperature (°C)' },
      y: { field: 'remainingHours', type: 'quantitative', title: 'Remaining Shelf Life (h)' },
      color: { value: '#047857' },
      tooltip: [
        { field: 'tempC', type: 'quantitative', title: 'Temp °C' },
        { field: 'remainingHours', type: 'quantitative', title: 'Shelf Life (h)' },
      ],
    },
  };
}

export function buildUpazilaBalanceVegaSpec(balances = []) {
  return {
    $schema: VEGA_LITE_SCHEMA,
    description: 'Bangladesh Upazila Surplus vs. Deficit Net Tons',
    data: { values: balances },
    mark: 'bar',
    encoding: {
      x: { field: 'upazila', type: 'nominal', sort: '-y', title: 'Upazila' },
      y: { field: 'netTons', type: 'quantitative', title: 'Net Balance (Tons)' },
      color: {
        field: 'status',
        type: 'nominal',
        scale: { domain: ['surplus', 'balanced', 'deficit'], range: ['#059669', '#d97706', '#dc2626'] },
      },
    },
  };
}
