// Post-harvest loss, from quantities a person weighed at each step (threshing, drying, storage, transport, market).
// Pure arithmetic over what they entered: nothing is estimated or assumed. Tested in mcp.test.js.
// Drying is different: grain loses weight because water leaves, and that is not lost crop. A drying step therefore
// needs the moisture before and after; its loss is counted on the dry matter, kg × (1 − moisture%). Without both
// readings its loss is left unknown and the chain's total says it is incomplete, rather than counting water as grain.

export const STAGES = ['harvest', 'threshing', 'drying', 'storage', 'transport', 'market', 'other'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const round = (x) => Math.round(x * 100) / 100;
const pct = (v) => v == null || (v >= 0 && v < 100);

/**
 * stages: [{ stage, kgIn, kgOut, moistureInPct?, moistureOutPct? }] in the order the crop moved.
 * Returns per-step loss and the whole chain's loss, or { error } when the entries cannot be right.
 */
export function postHarvestLoss(stages) {
  if (!Array.isArray(stages) || !stages.length || stages.length > 12) return { error: 'give 1 to 12 steps' };
  const rows = [];
  for (const [i, s] of stages.entries()) {
    const kgIn = num(s?.kgIn), kgOut = num(s?.kgOut);
    const stage = STAGES.includes(s?.stage) ? s.stage : null;
    const mIn = s?.moistureInPct ?? null, mOut = s?.moistureOutPct ?? null;
    if (!stage) return { error: `step ${i + 1}: stage must be one of ${STAGES.join(', ')}` };
    if (!(kgIn > 0) || !(kgOut >= 0)) return { error: `step ${i + 1}: weights must be numbers, kg in above 0` };
    if (kgOut > kgIn) return { error: `step ${i + 1}: more came out (${kgOut} kg) than went in (${kgIn} kg)` };
    if (!pct(mIn) || !pct(mOut)) return { error: `step ${i + 1}: moisture must be a percentage from 0 to below 100` };
    if (i > 0 && kgIn > rows[i - 1].kgOut + 1e-9) return { error: `step ${i + 1} starts with ${kgIn} kg, more than step ${i} ended with (${rows[i - 1].kgOut} kg)` };
    if (stage === 'drying') {
      if (mIn == null || mOut == null) {
        rows.push({ stage, kgIn, kgOut, lossKg: null, lossPct: null, waterKg: null, note: 'weight drop includes water; give moisture before and after to count real loss' });
        continue;
      }
      if (mOut > mIn) return { error: `step ${i + 1}: grain cannot be wetter after drying (${mOut}% > ${mIn}%)` };
      const dmIn = kgIn * (1 - mIn / 100), dmOut = kgOut * (1 - mOut / 100);
      if (dmOut > dmIn + 1e-9) return { error: `step ${i + 1}: these weights and moistures give more dry grain out than in; check the readings` };
      const lossKg = dmIn - dmOut;
      rows.push({ stage, kgIn, kgOut, moistureInPct: mIn, moistureOutPct: mOut, waterKg: round(kgIn - kgOut - lossKg), lossKg: round(lossKg), lossPct: round((100 * lossKg) / dmIn), basis: 'dry matter' });
      continue;
    }
    const lossKg = kgIn - kgOut;
    rows.push({ stage, kgIn, kgOut, lossKg: round(lossKg), lossPct: round((100 * lossKg) / kgIn) });
  }
  const known = rows.filter((r) => r.lossKg != null);
  const incomplete = known.length < rows.length;
  const lossKg = known.reduce((a, r) => a + r.lossKg, 0);
  const worst = known.reduce((a, b) => (!a || b.lossKg > a.lossKg ? b : a), null);
  return {
    steps: rows,
    totalLossKg: round(lossKg),
    // share of what was harvested, counting only the steps whose loss is known
    totalLossPct: round((100 * lossKg) / rows[0].kgIn),
    incomplete,
    worstStep: worst && worst.lossKg > 0 ? worst.stage : null,
    tags: ['RULE'],                // a fixed calculation over the user's own weights; nothing measured by the app
    reportedBy: 'user',
    basis: 'weights the user entered; loss = weight in − weight out, on dry matter for drying',
  };
}
