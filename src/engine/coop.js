// A farmer co-op (samity) pools its members' harvest into one lot, sells it, and pays each member back. Pure and tested
// (coop.test.js).
//
// Why pool: a buyer who wants 5 tonnes will not visit fifteen farmers with 300 kg each; a co-op lot reaches buyers and
// trucks a single small farmer cannot. The risk is that members cannot see what happened to their share, so the
// payout is shown member by member, every cost is listed, and the split is by weight after grading (a member's
// graded kilograms times the grade's price), so a better crop is paid as better.
//
// Rounding: payouts are whole taka; the remainder after rounding goes to the members with the largest fractional
// parts (largest remainder method), so the payouts add up exactly to the money to share.

export const GRADES = { A: { bn: 'এ গ্রেড', en: 'Grade A' }, B: { bn: 'বি গ্রেড', en: 'Grade B' }, C: { bn: 'সি গ্রেড', en: 'Grade C' } };

// contributions: [{ memberId, name, kg, grade }]. Returns the pooled lot's quantity by grade.
export function poolLot(contributions = []) {
  const byGrade = {};
  for (const c of contributions) {
    const kg = Number(c.kg);
    if (!(kg > 0)) throw new Error(`member ${c.memberId} gave no weight`);
    if (!GRADES[c.grade]) throw new Error(`member ${c.memberId} has no grade`);
    byGrade[c.grade] = (byGrade[c.grade] ?? 0) + kg;
  }
  const totalKg = Object.values(byGrade).reduce((a, b) => a + b, 0);
  return { totalKg, byGrade, members: new Set(contributions.map((c) => c.memberId)).size };
}

// Split the sale. pricePerKgByGrade: { A: 32, B: 28 }. costs: [{ label, bdt }] (truck, cold store, market toll...)
// shared by weight. coopFeeShare: the share the co-op keeps for its own running costs, agreed by its members.
export function splitPayout(contributions, { pricePerKgByGrade, costs = [], coopFeeShare = 0 } = {}) {
  if (!(coopFeeShare >= 0 && coopFeeShare < 0.2)) throw new Error('the co-op fee is between 0 and 20%');
  const pool = poolLot(contributions);
  for (const g of Object.keys(pool.byGrade)) if (!(Number(pricePerKgByGrade?.[g]) > 0)) throw new Error(`no price for grade ${g}`);
  const gross = contributions.map((c) => Number(c.kg) * Number(pricePerKgByGrade[c.grade]));
  const grossTotal = gross.reduce((a, b) => a + b, 0);
  const costTotal = costs.reduce((a, c) => a + Math.max(0, Number(c.bdt) || 0), 0);
  const fee = (grossTotal - costTotal) * coopFeeShare;
  const toShare = Math.max(0, grossTotal - costTotal - fee);
  // Each member's share of what is left: their gross value less their weight-share of the costs and the fee.
  const raw = contributions.map((c, i) => {
    const w = Number(c.kg) / pool.totalKg;
    return Math.max(0, gross[i] - w * costTotal - (gross[i] / grossTotal) * fee);
  });
  const rawTotal = raw.reduce((a, b) => a + b, 0);
  const scaled = raw.map((r) => (rawTotal > 0 ? (r * toShare) / rawTotal : 0));
  const floor = scaled.map(Math.floor);
  let left = Math.round(toShare) - floor.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => [v - floor[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0 && k < order.length; k++, left--) floor[order[k][1]] += 1;
  return {
    grossBdt: Math.round(grossTotal), costsBdt: Math.round(costTotal), coopFeeBdt: Math.round(fee), paidOutBdt: Math.round(toShare),
    members: contributions.map((c, i) => ({
      memberId: c.memberId, name: c.name, kg: Number(c.kg), grade: c.grade,
      grossBdt: Math.round(gross[i]), payoutBdt: floor[i], perKgBdt: Number(c.kg) ? floor[i] / Number(c.kg) : 0,
    })),
  };
}
